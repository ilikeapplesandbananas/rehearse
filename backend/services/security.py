from __future__ import annotations

import hmac
import io
import re
import time
import zipfile
from collections import defaultdict, deque
from pathlib import Path
from typing import TYPE_CHECKING
from urllib.parse import quote_plus, urlparse

from fastapi import HTTPException, Request, UploadFile

if TYPE_CHECKING:
    from config import Settings

MAX_CV_BYTES = 10 * 1024 * 1024  # 10 MB
MAX_AUDIO_BYTES = 15 * 1024 * 1024  # 15 MB
MAX_DOCX_UNCOMPRESSED_BYTES = 25 * 1024 * 1024  # 25 MB
MAX_DOCX_ENTRIES = 500
MAX_PDF_PAGES = 20

ALLOWED_CV_EXTENSIONS = {
    ".pdf",
    ".docx",
    ".txt",
    ".md",
    ".png",
    ".jpg",
    ".jpeg",
    ".webp",
}

ALLOWED_AUDIO_MIMES = {
    "audio/webm",
    "audio/ogg",
    "audio/mp4",
    "audio/m4a",
    "audio/x-m4a",
    "audio/wav",
    "audio/x-wav",
    "audio/mpeg",
    "audio/mp3",
    "audio/aac",
    "video/webm",
    "application/octet-stream",
}

_SAFE_ID_RE = re.compile(r"^[A-Za-z0-9_-]{1,80}$")
_CONTROL_CHARS_RE = re.compile(r"[\x00-\x1f\x7f]")


def sanitize_filename(filename: str | None) -> str:
    """Strips directory traversal segments and unsafe control characters from uploaded filenames."""
    raw = (filename or "Resume.pdf").replace("\\", "/")
    base = Path(raw).name
    base = _CONTROL_CHARS_RE.sub("", base).strip()
    base = re.sub(r"[^A-Za-z0-9._ \-]", "_", base)
    base = base.lstrip(".")
    if not base:
        return "Resume.pdf"
    return base[:120]


async def validate_and_read_upload(
    upload: UploadFile,
    max_bytes: int,
    label: str = "File",
) -> bytes:
    """Reads an UploadFile in chunks and aborts immediately if it exceeds max_bytes."""
    chunks: list[bytes] = []
    total = 0
    chunk_size = 65536
    while True:
        chunk = await upload.read(chunk_size)
        if not chunk:
            break
        total += len(chunk)
        if total > max_bytes:
            mb = max(1, max_bytes // (1024 * 1024))
            raise HTTPException(
                status_code=413,
                detail=f"{label} exceeds the {mb} MB upload limit.",
            )
        chunks.append(chunk)
    return b"".join(chunks)


def validate_cv_file(filename: str, content: bytes) -> str:
    """Enforces allowlisted extensions, magic bytes, and zip-bomb bounds on uploaded CVs."""
    if not content:
        raise HTTPException(status_code=400, detail="Uploaded CV file is empty.")

    safe_name = sanitize_filename(filename)
    ext = Path(safe_name).suffix.lower()
    if ext not in ALLOWED_CV_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail="Unsupported CV file format. Upload a PDF, DOCX, TXT, MD, or PNG/JPG/WEBP file.",
        )

    if ext == ".pdf":
        if b"%PDF-" not in content[:1024]:
            raise HTTPException(status_code=400, detail="Invalid PDF file signature.")
    elif ext == ".docx":
        if not content.startswith(b"PK\x03\x04"):
            raise HTTPException(status_code=400, detail="Invalid DOCX archive signature.")
        try:
            with zipfile.ZipFile(io.BytesIO(content)) as zf:
                infos = zf.infolist()
                if len(infos) > MAX_DOCX_ENTRIES:
                    raise HTTPException(status_code=400, detail="DOCX archive has too many entries.")
                total_uncompressed = sum(max(0, info.file_size) for info in infos)
                if total_uncompressed > MAX_DOCX_UNCOMPRESSED_BYTES:
                    raise HTTPException(
                        status_code=400,
                        detail="DOCX uncompressed content exceeds safety limits.",
                    )
                if "word/document.xml" not in zf.namelist():
                    raise HTTPException(status_code=400, detail="Invalid DOCX document structure.")
        except HTTPException:
            raise
        except Exception as exc:
            raise HTTPException(status_code=400, detail="Corrupted or invalid DOCX archive.") from exc
    elif ext == ".png":
        if not content.startswith(b"\x89PNG\r\n\x1a\n"):
            raise HTTPException(status_code=400, detail="Invalid PNG image signature.")
    elif ext in {".jpg", ".jpeg"}:
        if not content.startswith(b"\xff\xd8\xff"):
            raise HTTPException(status_code=400, detail="Invalid JPEG image signature.")
    elif ext == ".webp":
        if len(content) < 12 or content[:4] != b"RIFF" or content[8:12] != b"WEBP":
            raise HTTPException(status_code=400, detail="Invalid WEBP image signature.")
    elif ext in {".txt", ".md"}:
        if b"\x00" in content:
            raise HTTPException(status_code=400, detail="Binary content is not allowed in text CV files.")
        try:
            content.decode("utf-8")
        except UnicodeDecodeError as exc:
            raise HTTPException(status_code=400, detail="Text CV must be valid UTF-8 text.") from exc

    return ext


def validate_audio_file(content: bytes, content_type: str | None) -> str:
    """Validates uploaded voice recording MIME type and rejects disguised HTML/script payloads."""
    if len(content) > MAX_AUDIO_BYTES:
        mb = MAX_AUDIO_BYTES // (1024 * 1024)
        raise HTTPException(status_code=413, detail=f"Audio recording exceeds the {mb} MB limit.")

    base_mime = (content_type or "audio/webm").split(";")[0].strip().lower()
    if base_mime not in ALLOWED_AUDIO_MIMES:
        raise HTTPException(status_code=400, detail="Unsupported audio MIME type.")

    head = content[:512].lstrip().lower()
    if head.startswith((b"<html", b"<!doctype", b"<script", b"<svg", b"<?php")):
        raise HTTPException(status_code=400, detail="Invalid audio payload.")

    return base_mime


def sanitize_external_url(url: str | None, fallback_query: str) -> str:
    """Allows only safe http/https URLs; falls back to a safe Google search URL otherwise."""
    query = (fallback_query or "technical interview preparation").strip()[:200]
    safe_fallback = f"https://www.google.com/search?q={quote_plus(query)}"
    if not url:
        return safe_fallback

    cleaned = url.strip()
    if not cleaned or _CONTROL_CHARS_RE.search(cleaned):
        return safe_fallback

    try:
        parsed = urlparse(cleaned)
    except Exception:
        return safe_fallback

    if parsed.scheme.lower() not in {"http", "https"} or not parsed.netloc:
        return safe_fallback
    return cleaned


def validate_id_param(value: str, label: str = "id") -> str:
    """Validates UUID/slug path parameters before database lookups."""
    if not _SAFE_ID_RE.fullmatch(value or ""):
        raise HTTPException(status_code=400, detail=f"Invalid {label} identifier.")
    return value


class InMemoryRateLimiter:
    """Sliding-window per-IP rate limiter for API routes."""

    def __init__(self) -> None:
        self._hits: dict[tuple[str, str], deque[float]] = defaultdict(deque)

    def is_allowed(
        self,
        bucket: str,
        client_ip: str,
        limit: int,
        window_sec: float = 60.0,
    ) -> tuple[bool, int]:
        now = time.monotonic()
        key = (bucket, client_ip or "unknown")
        q = self._hits[key]
        cutoff = now - window_sec
        while q and q[0] <= cutoff:
            q.popleft()
        if len(q) >= limit:
            retry_after = max(1, int(round(window_sec - (now - q[0]))))
            return False, retry_after
        q.append(now)
        return True, 0


def verify_admin_access(request: Request, settings: Settings) -> None:
    """
    Guards server-side API key mutation.
    Requires X-Admin-Token when ADMIN_API_TOKEN is configured; otherwise permits localhost
    requests only in non-production environments when ALLOW_RUNTIME_KEY_UPDATES is enabled.
    """
    if settings.admin_api_token:
        provided = (request.headers.get("x-admin-token") or "").strip()
        if not provided or not hmac.compare_digest(provided, settings.admin_api_token):
            raise HTTPException(status_code=403, detail="Admin token required for settings mutation.")
        return

    if settings.rehearse_env == "production" or not settings.allow_runtime_key_updates:
        raise HTTPException(
            status_code=403,
            detail="Runtime server key updates are disabled in this environment.",
        )

    client_host = request.client.host if request.client else ""
    if client_host not in {"127.0.0.1", "::1", "localhost", "testclient"}:
        raise HTTPException(
            status_code=403,
            detail="Runtime server key updates are restricted to localhost.",
        )
