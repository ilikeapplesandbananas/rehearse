import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";
import { validateSupabaseConfig } from "@/lib/security";
import { dbGetSetting, dbSetSetting } from "@/lib/user-db";
import type {
  CVDocument,
  InterviewSession,
  StudyPlanRecord,
} from "@/types/rehearse";

const KEY_URL = "supabase_url";
const KEY_ANON = "supabase_anon_key";

let cachedClient: SupabaseClient | null = null;
let cachedCredKey = "";

async function resolveCreds(): Promise<{ url: string; anonKey: string }> {
  const envUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || "";
  const envKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() || "";
  if (envUrl && envKey) {
    try {
      return validateSupabaseConfig(envUrl, envKey);
    } catch {
      return { url: "", anonKey: "" };
    }
  }
  const [savedUrl, savedKey] = await Promise.all([
    dbGetSetting(KEY_URL),
    dbGetSetting(KEY_ANON),
  ]);
  if (!savedUrl.trim() || !savedKey.trim()) {
    return { url: "", anonKey: "" };
  }
  try {
    return validateSupabaseConfig(savedUrl, savedKey);
  } catch {
    return { url: "", anonKey: "" };
  }
}

export async function getSupabaseClient(): Promise<SupabaseClient | null> {
  const { url, anonKey } = await resolveCreds();
  if (!url || !anonKey) return null;
  const sig = `${url}::${anonKey}`;
  if (!cachedClient || cachedCredKey !== sig) {
    cachedClient = createClient(url, anonKey);
    cachedCredKey = sig;
  }
  return cachedClient;
}

export async function saveSupabaseCreds(url: string, anonKey: string): Promise<void> {
  const validated = validateSupabaseConfig(url, anonKey);
  await Promise.all([
    dbSetSetting(KEY_URL, validated.url),
    dbSetSetting(KEY_ANON, validated.anonKey),
  ]);
  cachedClient = null;
  cachedCredKey = "";
}

export async function getSupabaseAuthStatus(): Promise<{
  configured: boolean;
  user: User | null;
}> {
  const client = await getSupabaseClient();
  if (!client) return { configured: false, user: null };
  try {
    const { data } = await client.auth.getUser();
    return { configured: true, user: data.user || null };
  } catch {
    return { configured: true, user: null };
  }
}

export async function supabaseSignUp(
  email: string,
  password: string,
  fullName = ""
): Promise<{ user: User | null; message: string }> {
  const client = await getSupabaseClient();
  if (!client) throw new Error("Add your Supabase Project URL and Anon Key first.");
  const { data, error } = await client.auth.signUp({
    email: email.trim(),
    password,
    options: { data: { full_name: fullName.trim() || "Candidate" } },
  });
  if (error) throw new Error(error.message);
  if (data.user) {
    await client.from("profiles").upsert({
      id: data.user.id,
      full_name: fullName.trim() || email.split("@")[0] || "Candidate",
    });
  }
  return {
    user: data.user,
    message: data.session
      ? "Signed up and cloud database sync active."
      : "Account created. Check your email if confirmation is enabled.",
  };
}

export async function supabaseSignIn(
  email: string,
  password: string
): Promise<{ user: User | null; message: string }> {
  const client = await getSupabaseClient();
  if (!client) throw new Error("Add your Supabase Project URL and Anon Key first.");
  const { data, error } = await client.auth.signInWithPassword({
    email: email.trim(),
    password,
  });
  if (error) throw new Error(error.message);
  return { user: data.user, message: "Signed in. Syncing with Supabase database." };
}

export async function supabaseSignOut(): Promise<void> {
  const client = await getSupabaseClient();
  if (!client) return;
  await client.auth.signOut();
}

export async function syncCvToSupabase(doc: CVDocument): Promise<void> {
  const { user } = await getSupabaseAuthStatus();
  const client = await getSupabaseClient();
  if (!client || !user) return;
  try {
    await client.from("cv_documents").upsert({
      id: doc.id,
      user_id: user.id,
      filename: doc.filename,
      file_type: ["PDF", "DOCX", "TXT", "MD", "IMG"].includes(doc.file_type)
        ? doc.file_type
        : "TXT",
      file_size_bytes: doc.file_size_bytes,
      page_count: doc.page_count,
      raw_text: doc.raw_text,
      candidate_profile: doc.candidate_profile,
      created_at: doc.created_at,
    });
  } catch {
    // keep IndexedDB authoritative on network interruption
  }
}

export async function fetchLatestCvFromSupabase(): Promise<CVDocument | null> {
  const { user } = await getSupabaseAuthStatus();
  const client = await getSupabaseClient();
  if (!client || !user) return null;
  try {
    const { data, error } = await client
      .from("cv_documents")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(1);
    if (error || !data || data.length === 0) return null;
    const row = data[0];
    return {
      id: row.id,
      filename: row.filename,
      file_type: row.file_type,
      file_size_bytes: row.file_size_bytes,
      page_count: row.page_count,
      raw_text: row.raw_text,
      candidate_profile: row.candidate_profile,
      created_at: row.created_at,
    };
  } catch {
    return null;
  }
}

export async function deleteCvFromSupabase(docId: string): Promise<void> {
  const { user } = await getSupabaseAuthStatus();
  const client = await getSupabaseClient();
  if (!client || !user) return;
  try {
    await client.from("cv_documents").delete().eq("id", docId).eq("user_id", user.id);
  } catch {
    // ignore
  }
}

export async function syncSessionToSupabase(session: InterviewSession): Promise<void> {
  const { user } = await getSupabaseAuthStatus();
  const client = await getSupabaseClient();
  if (!client || !user) return;
  try {
    await client.from("interview_sessions").upsert({
      id: session.id,
      user_id: user.id,
      cv_document_id: session.cv_document_id,
      company_name: session.company_name,
      target_role: session.target_role,
      round_focus: session.round_focus,
      job_description: session.job_description,
      jd_signals: session.jd_signals,
      company_research: session.company_research,
      candidate_profile: session.candidate_profile,
      explore_pillars: session.explore_pillars,
      status: session.status,
      current_question_index: session.current_question_index,
      overall_score: session.overall_score,
      created_at: session.created_at,
      updated_at: session.updated_at,
    });
    for (const q of session.questions) {
      await client.from("session_questions").upsert({
        id: q.id,
        session_id: session.id,
        order_index: q.order_index,
        short_title: q.short_title,
        category: q.category,
        question_text: q.question_text,
        source_attribution: q.source_attribution,
        guidance_cues: q.guidance_cues,
        evaluation_focus: q.evaluation_focus,
        status: q.status,
      });
      if (q.latest_attempt) {
        const att = q.latest_attempt;
        await client.from("question_attempts").upsert({
          id: att.id,
          session_id: session.id,
          question_id: q.id,
          attempt_number: att.attempt_number,
          duration_seconds: att.duration_seconds,
          stt_provider: att.stt_provider,
          transcript_verbatim: att.transcript_verbatim,
          transcript_clean: att.transcript_clean,
          word_timestamps: att.word_timestamps,
          delivery_metrics: att.delivery_metrics,
          evaluation: att.evaluation,
          llm_provider: att.evaluation.llm_provider || "browser_coach",
          created_at: att.created_at,
        });
      }
    }
  } catch {
    // ignore transient cloud sync failure
  }
}

export async function deleteSessionFromSupabase(sessionId: string): Promise<void> {
  const { user } = await getSupabaseAuthStatus();
  const client = await getSupabaseClient();
  if (!client || !user) return;
  try {
    await client.from("interview_sessions").delete().eq("id", sessionId).eq("user_id", user.id);
  } catch {
    // ignore
  }
}

export async function syncStudyItemToSupabase(item: StudyPlanRecord): Promise<void> {
  const { user } = await getSupabaseAuthStatus();
  const client = await getSupabaseClient();
  if (!client || !user) return;
  try {
    await client.from("study_items").upsert({
      id: item.id,
      user_id: user.id,
      session_id: item.session_id,
      company_name: item.company_name,
      target_role: item.target_role,
      topic: item.topic,
      subtitle: item.subtitle,
      why: item.why,
      search_query_or_resource: item.search_query_or_resource,
      resource_url: item.resource_url,
      completed: item.completed,
      created_at: item.created_at,
    });
  } catch {
    // ignore
  }
}

export async function fetchSessionsFromSupabase(): Promise<InterviewSession[] | null> {
  const { user } = await getSupabaseAuthStatus();
  const client = await getSupabaseClient();
  if (!client || !user) return null;
  try {
    const { data: rows, error } = await client
      .from("interview_sessions")
      .select("*")
      .eq("user_id", user.id)
      .order("updated_at", { ascending: false })
      .limit(20);
    if (error || !rows) return null;

    const results: InterviewSession[] = [];
    for (const s of rows) {
      const { data: qRows } = await client
        .from("session_questions")
        .select("*")
        .eq("session_id", s.id)
        .order("order_index", { ascending: true });
      const { data: aRows } = await client
        .from("question_attempts")
        .select("*")
        .eq("session_id", s.id)
        .order("created_at", { ascending: false });

      const latestByQ = new Map<string, Record<string, unknown>>();
      for (const a of aRows || []) {
        if (!latestByQ.has(a.question_id)) latestByQ.set(a.question_id, a);
      }

      const questions = (qRows || []).map((q) => {
        const a = latestByQ.get(q.id);
        return {
          id: q.id,
          order_index: q.order_index,
          short_title: q.short_title,
          category: q.category,
          question_text: q.question_text,
          source_attribution: q.source_attribution,
          guidance_cues: q.guidance_cues || [],
          evaluation_focus: q.evaluation_focus || [],
          status: q.status,
          latest_attempt: a
            ? {
                id: String(a.id),
                attempt_number: Number(a.attempt_number || 1),
                duration_seconds: Number(a.duration_seconds || 0),
                stt_provider: String(a.stt_provider || "browser_live"),
                transcript_verbatim: String(a.transcript_verbatim || ""),
                transcript_clean: String(a.transcript_clean || ""),
                word_timestamps: (a.word_timestamps as never[]) || [],
                delivery_metrics: a.delivery_metrics as never,
                evaluation: a.evaluation as never,
                created_at: String(a.created_at),
              }
            : null,
        };
      });

      results.push({
        id: s.id,
        cv_document_id: s.cv_document_id,
        company_name: s.company_name,
        target_role: s.target_role,
        round_focus: s.round_focus,
        job_description: s.job_description,
        jd_signals: s.jd_signals || [],
        company_research: s.company_research,
        candidate_profile: s.candidate_profile,
        explore_pillars: s.explore_pillars || [],
        status: s.status,
        current_question_index: s.current_question_index,
        overall_score: s.overall_score,
        questions,
        created_at: s.created_at,
        updated_at: s.updated_at,
      });
    }
    return results;
  } catch {
    return null;
  }
}

export async function fetchStudyItemsFromSupabase(): Promise<StudyPlanRecord[] | null> {
  const { user } = await getSupabaseAuthStatus();
  const client = await getSupabaseClient();
  if (!client || !user) return null;
  try {
    const { data, error } = await client
      .from("study_items")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(50);
    if (error || !data) return null;
    return data.map((row) => ({
      id: row.id,
      session_id: row.session_id,
      company_name: row.company_name || "",
      target_role: row.target_role || "",
      topic: row.topic,
      subtitle: row.subtitle || "",
      why: row.why,
      search_query_or_resource: row.search_query_or_resource,
      resource_url: row.resource_url,
      completed: Boolean(row.completed),
      created_at: row.created_at,
    }));
  } catch {
    return null;
  }
}
