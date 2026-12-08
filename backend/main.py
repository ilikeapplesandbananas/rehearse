from __future__ import annotations

import logging
from typing import Any

from fastapi import FastAPI, File, Form, HTTPException, Request, Response, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from config import settings
from models.schemas import (
    CVDocumentResponse,
    CandidateProfile,
    CompanyResearchResult,
    CreateSessionRequest,
    InterviewSessionResponse,
    OverviewStatsResponse,
    QuestionAttemptResponse,
    RuntimeSettingsUpdate,
    StudyPlanRecord,
    WordTimestamp,
)
from services.company_research import (
    list_all_archetypes,
    list_known_companies,
    research_company_and_role,
)
from services.cv_parser import (
    extract_jd_signals,
    extract_profile_heuristic,
    extract_profile_with_computer_vision,
    extract_text_and_images_from_upload,
)
from services.database import (
    create_session_record,
    delete_cv_document,
    delete_session_record,
    get_cv_document,
    get_latest_cv_document,
    get_overview_stats,
    get_session_record,
    init_db,
    list_session_records,
    list_study_items,
    save_cv_document,
    save_question_attempt,
    toggle_study_item,
)
from services.delivery_metrics import analyze_delivery_signals
from services.llm_engine import (
    enrich_candidate_profile_with_llm,
    evaluate_interview_answer,
    generate_tailored_interview,
)
from services.security import (
    MAX_AUDIO_BYTES,
    MAX_CV_BYTES,
    InMemoryRateLimiter,
    sanitize_filename,
    validate_and_read_upload,
    validate_audio_file,
    validate_cv_file,
    validate_id_param,
    verify_admin_access,
)
from services.transcriber import synthesize_speech_bytes, transcribe_audio_bytes

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("rehearse")

_is_prod = settings.rehearse_env == "production"
app = FastAPI(
    title="Rehearse API",
    description="AI Mock Interview Coach: Company Research, Verbatim STT, Delivery Telemetry & Rubric Grading",
    version="1.2.0",
    docs_url=None if _is_prod else "/docs",
    redoc_url=None if _is_prod else "/redoc",
    openapi_url=None if _is_prod else "/openapi.json",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization", "X-Admin-Token"],
)

_rate_limiter = InMemoryRateLimiter()


@app.middleware("http")
async def security_and_rate_limit_middleware(request: Request, call_next: Any) -> Response:
    path = request.url.path
    if request.method != "OPTIONS" and path.startswith("/api/"):
        client_ip = request.client.host if request.client else "unknown"
        if path.startswith("/api/settings/keys"):
            allowed, retry_after = _rate_limiter.is_allowed("settings_keys", client_ip, 10, 60.0)
        elif path in {"/api/cv/upload", "/api/cv/text", "/api/sessions", "/api/transcribe", "/api/tts"} or path.endswith("/evaluate"):
            allowed, retry_after = _rate_limiter.is_allowed("heavy_api", client_ip, 20, 60.0)
        else:
            allowed, retry_after = _rate_limiter.is_allowed("general_api", client_ip, 120, 60.0)

        if not allowed:
            return JSONResponse(
                status_code=429,
                content={"detail": "Too many requests. Please wait a moment and try again."},
                headers={"Retry-After": str(retry_after)},
            )

    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "camera=(), geolocation=(), payment=(), usb=()"
    response.headers["Content-Security-Policy"] = "default-src 'none'; frame-ancestors 'none'"
    if path.startswith("/api/settings"):
        response.headers["Cache-Control"] = "no-store"
    return response


@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    logger.exception("Unhandled error on %s %s", request.method, request.url.path)
    return JSONResponse(
        status_code=500,
        content={"detail": "Internal server error."},
    )


@app.on_event("startup")
def on_startup() -> None:
    init_db()
    llm_p, llm_m = settings.active_llm_info()
    stt_p, stt_m = settings.active_stt_info()
    logger.info("Rehearse API ready | LLM=%s:%s | STT=%s:%s", llm_p, llm_m, stt_p, stt_m)


@app.get("/api/health")
def health() -> dict[str, Any]:
    llm_p, llm_m = settings.active_llm_info()
    stt_p, stt_m = settings.active_stt_info()
    tts_p, tts_m = settings.active_tts_info()
    return {
        "status": "ok",
        "app": "rehearse",
        "llm": {"provider": llm_p, "model": llm_m, "frontier_enabled": llm_p != "local_coach"},
        "stt": {"provider": stt_p, "model": stt_m, "cloud_verbatim_enabled": stt_p != "browser_live"},
        "tts": {"provider": tts_p, "model": tts_m},
    }


@app.get("/api/settings/status")
def get_settings_status() -> dict[str, Any]:
    llm_p, llm_m = settings.active_llm_info()
    stt_p, stt_m = settings.active_stt_info()
    tts_p, tts_m = settings.active_tts_info()
    return {
        "llm": {"provider": llm_p, "model": llm_m, "frontier_enabled": llm_p != "local_coach"},
        "stt": {"provider": stt_p, "model": stt_m, "cloud_verbatim_enabled": stt_p != "browser_live"},
        "tts": {"provider": tts_p, "model": tts_m},
        "keys_configured": {
            "GEMINI_API_KEY": bool(settings.gemini_api_key),
            "ANTHROPIC_API_KEY": bool(settings.anthropic_api_key),
            "OPENAI_API_KEY": bool(settings.openai_api_key),
            "DEEPGRAM_API_KEY": bool(settings.deepgram_api_key),
            "GROQ_API_KEY": bool(settings.groq_api_key),
            "ELEVENLABS_API_KEY": bool(settings.elevenlabs_api_key),
            "TAVILY_API_KEY": bool(settings.tavily_api_key),
        },
        "models": {
            "GEMINI_MODEL": settings.gemini_model,
            "ANTHROPIC_MODEL": settings.anthropic_model,
            "OPENAI_MODEL": settings.openai_model,
            "DEEPGRAM_MODEL": settings.deepgram_model,
            "LLM_PROVIDER": settings.llm_provider,
        },
    }


@app.post("/api/settings/keys")
def update_settings_keys(payload: RuntimeSettingsUpdate, request: Request) -> dict[str, Any]:
    verify_admin_access(request, settings)
    updates = {k: v for k, v in payload.model_dump().items() if v is not None and v != ""}
    try:
        settings.update_runtime_keys(updates)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return get_settings_status()


# ---------------------------------------------------------------------------
# Stage 1: Context Ingestion (CV PDF/DOCX + Company & Role Research)
# ---------------------------------------------------------------------------
@app.post("/api/cv/upload", response_model=CVDocumentResponse)
async def upload_cv(file: UploadFile = File(...)) -> CVDocumentResponse:
    safe_filename = sanitize_filename(file.filename or "Resume.pdf")
    content = await validate_and_read_upload(file, MAX_CV_BYTES, "CV file")
    validate_cv_file(safe_filename, content)

    raw_text, file_type, page_count, page_images = extract_text_and_images_from_upload(safe_filename, content)
    if len(raw_text.strip()) < 20 and not page_images:
        raise HTTPException(
            status_code=422,
            detail="Could not extract readable text or page images from this file. Please upload a PDF, DOCX, or PNG/JPG CV.",
        )

    heuristic = extract_profile_heuristic(raw_text)
    profile = await extract_profile_with_computer_vision(raw_text, page_images, heuristic)
    saved = save_cv_document(
        filename=safe_filename,
        file_type=file_type,
        file_size_bytes=len(content),
        page_count=page_count,
        raw_text=raw_text[:60000],
        candidate_profile=profile.model_dump(),
    )
    return CVDocumentResponse(**saved)


class PastedCVRequest(BaseModel):
    raw_text: str = Field(default="", max_length=60000)


@app.post("/api/cv/text", response_model=CVDocumentResponse)
async def upload_pasted_cv(req: PastedCVRequest) -> CVDocumentResponse:
    raw_text = req.raw_text.strip()
    if len(raw_text) < 25:
        raise HTTPException(
            status_code=422,
            detail="Please paste at least a short summary or experience section from your CV.",
        )
    heuristic = extract_profile_heuristic(raw_text)
    profile = await extract_profile_with_computer_vision(raw_text, [], heuristic)
    saved = save_cv_document(
        filename="Pasted_CV.txt",
        file_type="TXT",
        file_size_bytes=len(raw_text.encode("utf-8")),
        page_count=max(1, len(raw_text) // 2600 + 1),
        raw_text=raw_text,
        candidate_profile=profile.model_dump(),
    )
    return CVDocumentResponse(**saved)


@app.get("/api/cv/latest")
def fetch_latest_cv() -> dict[str, Any] | None:
    doc = get_latest_cv_document()
    if not doc:
        raise HTTPException(status_code=404, detail="No CV uploaded yet.")
    return doc


@app.delete("/api/cv/{doc_id}")
def remove_cv(doc_id: str) -> dict[str, bool]:
    validate_id_param(doc_id, "CV document")
    return {"deleted": delete_cv_document(doc_id)}


@app.get("/api/research/archetypes")
def get_archetypes() -> dict[str, Any]:
    return {
        "archetypes": list_all_archetypes(),
        "companies": list_known_companies(),
    }


class CompanyResearchRequest(BaseModel):
    company_name: str = Field(min_length=1, max_length=120)
    target_role: str = Field(default="Backend Engineer", max_length=120)
    job_description: str = Field(default="", max_length=15000)
    experience_level: str = Field(default="", max_length=80)
    force_live: bool = False


@app.post("/api/research/company", response_model=CompanyResearchResult)
async def research_company(req: CompanyResearchRequest) -> CompanyResearchResult:
    return await research_company_and_role(
        company_name=req.company_name,
        target_role=req.target_role,
        job_description=req.job_description,
        force_live=req.force_live,
        experience_level=req.experience_level,
    )


# ---------------------------------------------------------------------------
# Stage 2: Tailored Interview Session Generation
# ---------------------------------------------------------------------------
@app.post("/api/sessions", response_model=InterviewSessionResponse)
async def create_interview_session(req: CreateSessionRequest) -> InterviewSessionResponse:
    cv_raw_text = req.cv_raw_text or ""
    candidate_profile = req.candidate_profile

    if req.cv_document_id:
        validate_id_param(req.cv_document_id, "CV document")
        doc = get_cv_document(req.cv_document_id)
        if doc:
            cv_raw_text = doc["raw_text"]
            candidate_profile = CandidateProfile(**doc["candidate_profile"])

    if not candidate_profile:
        if cv_raw_text.strip():
            candidate_profile = extract_profile_heuristic(cv_raw_text)
        else:
            candidate_profile = CandidateProfile(
                candidate_name="Candidate",
                experience_level="Tech Applicant",
                years_experience="",
                primary_skills=[],
                projects=[],
                projects_summary_line="Session created from target company and role.",
            )

    company_research = await research_company_and_role(
        company_name=req.company_name,
        target_role=req.target_role,
        job_description=req.job_description,
        experience_level=candidate_profile.experience_level,
    )
    jd_signals = extract_jd_signals(req.job_description, req.target_role)

    pillars, questions = await generate_tailored_interview(
        candidate_profile=candidate_profile,
        cv_raw_text=cv_raw_text,
        company_research=company_research,
        job_description=req.job_description,
        round_focus=req.round_focus,
        question_count=req.question_count,
    )

    session = create_session_record(
        cv_document_id=req.cv_document_id,
        company_name=company_research.company_name,
        target_role=req.target_role.strip(),
        round_focus=req.round_focus,
        job_description=req.job_description.strip(),
        jd_signals=jd_signals,
        company_research=company_research.model_dump(),
        candidate_profile=candidate_profile.model_dump(),
        explore_pillars=[p.model_dump() for p in pillars],
        questions=questions,
    )
    return InterviewSessionResponse(**session)


@app.get("/api/sessions", response_model=list[InterviewSessionResponse])
def list_sessions() -> list[InterviewSessionResponse]:
    return [InterviewSessionResponse(**s) for s in list_session_records()]


@app.get("/api/sessions/{session_id}", response_model=InterviewSessionResponse)
def get_session(session_id: str) -> InterviewSessionResponse:
    validate_id_param(session_id, "session")
    s = get_session_record(session_id)
    if not s:
        raise HTTPException(status_code=404, detail="Interview session not found.")
    return InterviewSessionResponse(**s)


@app.delete("/api/sessions/{session_id}")
def delete_session(session_id: str) -> dict[str, bool]:
    validate_id_param(session_id, "session")
    return {"deleted": delete_session_record(session_id)}


# ---------------------------------------------------------------------------
# Stage 3 & 4: Pristine Voice Transcription, Delivery Telemetry & LLM Grading
# ---------------------------------------------------------------------------
@app.post("/api/transcribe")
async def transcribe_only(
    audio: UploadFile | None = File(default=None),
    fallback_transcript: str = Form(default=""),
    duration_seconds: float = Form(default=0.0),
) -> dict[str, Any]:
    audio_bytes = b""
    content_type = "audio/webm"
    safe_audio_name = "answer.webm"
    if audio:
        audio_bytes = await validate_and_read_upload(audio, MAX_AUDIO_BYTES, "Audio recording")
        content_type = validate_audio_file(audio_bytes, audio.content_type)
        safe_audio_name = sanitize_filename(audio.filename or "answer.webm")

    clamped_transcript = fallback_transcript[:25000]
    clamped_duration = max(0.0, min(3600.0, float(duration_seconds or 0.0)))
    stt = await transcribe_audio_bytes(
        audio_bytes=audio_bytes,
        content_type=content_type,
        filename=safe_audio_name,
        fallback_transcript=clamped_transcript,
        duration_seconds=clamped_duration,
    )
    eff_duration = stt["duration_seconds"] if stt["duration_seconds"] > 0.5 else clamped_duration
    metrics = analyze_delivery_signals(
        transcript_verbatim=stt["transcript_verbatim"],
        duration_seconds=eff_duration,
        word_timestamps=stt["word_timestamps"],
        stt_provider=stt["stt_provider"],
    )
    return {
        "stt_provider": stt["stt_provider"],
        "transcript_verbatim": stt["transcript_verbatim"],
        "transcript_clean": stt["transcript_clean"],
        "word_timestamps": [w.model_dump() for w in stt["word_timestamps"]],
        "delivery_metrics": metrics.model_dump(),
    }


@app.post(
    "/api/sessions/{session_id}/questions/{question_id}/evaluate",
    response_model=QuestionAttemptResponse,
)
async def submit_and_evaluate_answer(
    session_id: str,
    question_id: str,
    audio: UploadFile | None = File(default=None),
    fallback_transcript: str = Form(default=""),
    duration_seconds: float = Form(default=0.0),
) -> QuestionAttemptResponse:
    validate_id_param(session_id, "session")
    validate_id_param(question_id, "question")
    session = get_session_record(session_id)
    if not session:
        raise HTTPException(status_code=404, detail="Session not found.")

    question = next((q for q in session["questions"] if q["id"] == question_id), None)
    if not question:
        raise HTTPException(status_code=404, detail="Question not found in session.")

    audio_bytes = b""
    content_type = "audio/webm"
    safe_audio_name = "answer.webm"
    if audio:
        audio_bytes = await validate_and_read_upload(audio, MAX_AUDIO_BYTES, "Audio recording")
        content_type = validate_audio_file(audio_bytes, audio.content_type)
        safe_audio_name = sanitize_filename(audio.filename or "answer.webm")

    clamped_transcript = fallback_transcript[:25000]
    clamped_duration = max(0.0, min(3600.0, float(duration_seconds or 0.0)))
    stt = await transcribe_audio_bytes(
        audio_bytes=audio_bytes,
        content_type=content_type,
        filename=safe_audio_name,
        fallback_transcript=clamped_transcript,
        duration_seconds=clamped_duration,
    )

    verbatim = stt["transcript_verbatim"].strip()
    if not verbatim:
        raise HTTPException(
            status_code=422,
            detail="No spoken words were detected. Check your microphone or speak a bit longer before finishing.",
        )

    eff_duration = stt["duration_seconds"] if stt["duration_seconds"] > 0.5 else clamped_duration
    timestamps: list[WordTimestamp] = stt["word_timestamps"]
    delivery_metrics = analyze_delivery_signals(
        transcript_verbatim=verbatim,
        duration_seconds=eff_duration,
        word_timestamps=timestamps,
        stt_provider=stt["stt_provider"],
    )

    candidate_profile = CandidateProfile(**session["candidate_profile"])
    company_research = CompanyResearchResult(**session["company_research"])
    if not company_research.company_grading_rubric:
        company_research = await research_company_and_role(
            company_name=session["company_name"],
            target_role=session["target_role"],
            job_description=session["job_description"],
            experience_level=candidate_profile.experience_level,
        )

    evaluation = await evaluate_interview_answer(
        question_text=question["question_text"],
        question_category=question["category"],
        evaluation_focus=question.get("evaluation_focus", []),
        transcript_verbatim=verbatim,
        delivery_metrics=delivery_metrics,
        candidate_profile=candidate_profile,
        company_research=company_research,
        job_description=session["job_description"],
    )

    saved_attempt = save_question_attempt(
        session_id=session_id,
        question_id=question_id,
        duration_seconds=delivery_metrics.duration_seconds,
        stt_provider=stt["stt_provider"],
        transcript_verbatim=verbatim,
        transcript_clean=stt["transcript_clean"],
        word_timestamps=[w.model_dump() for w in timestamps],
        delivery_metrics=delivery_metrics.model_dump(),
        evaluation=evaluation.model_dump(),
        company_name=session["company_name"],
        target_role=session["target_role"],
    )
    return QuestionAttemptResponse(**saved_attempt)


class TTSRequest(BaseModel):
    text: str = Field(min_length=1, max_length=1500)


@app.post("/api/tts")
async def text_to_speech(req: TTSRequest) -> Response:
    audio_bytes, mime = await synthesize_speech_bytes(req.text)
    if not audio_bytes:
        raise HTTPException(status_code=404, detail="Neural TTS not configured; use browser Web Speech API.")
    return Response(content=audio_bytes, media_type=mime)


# ---------------------------------------------------------------------------
# Stage 5: Study Plan & Workspace Overview
# ---------------------------------------------------------------------------
@app.get("/api/study-plan", response_model=list[StudyPlanRecord])
def get_study_plan() -> list[StudyPlanRecord]:
    return [StudyPlanRecord(**item) for item in list_study_items()]


class StudyToggleRequest(BaseModel):
    completed: bool


@app.patch("/api/study-plan/{item_id}", response_model=StudyPlanRecord)
def update_study_item(item_id: str, req: StudyToggleRequest) -> StudyPlanRecord:
    validate_id_param(item_id, "study item")
    updated = toggle_study_item(item_id, req.completed)
    if not updated:
        raise HTTPException(status_code=404, detail="Study item not found.")
    return StudyPlanRecord(**updated)


@app.get("/api/overview", response_model=OverviewStatsResponse)
def get_overview() -> OverviewStatsResponse:
    stats = get_overview_stats()
    llm_p, llm_m = settings.active_llm_info()
    stt_p, stt_m = settings.active_stt_info()
    tts_p, tts_m = settings.active_tts_info()
    return OverviewStatsResponse(
        **stats,
        active_llm={"provider": llm_p, "model": llm_m},
        active_stt={"provider": stt_p, "model": stt_m},
        active_tts={"provider": tts_p, "model": tts_m},
    )
