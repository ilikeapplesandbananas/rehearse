export const MAX_CV_BYTES = 10 * 1024 * 1024;
export const MAX_PDF_PAGES = 15;
export const MAX_CV_CHARS = 60000;

const SESSION_GEMINI_KEY = "rehearse_session_gemini_key";
const CONTROL_CHARS_RE = /[\u0000-\u001f\u007f]/g;

export function sanitizeFilename(name: string | undefined): string {
  const raw = (name || "Resume.pdf").replace(/\\/g, "/");
  const base = (raw.split("/").pop() || "Resume.pdf")
    .replace(CONTROL_CHARS_RE, "")
    .replace(/[^A-Za-z0-9._ \-]/g, "_")
    .replace(/^\.+/, "")
    .trim();
  return (base || "Resume.pdf").slice(0, 120);
}

export function sanitizeExternalUrl(
  url: string | undefined | null,
  fallbackQuery: string
): string {
  const query = (fallbackQuery || "technical interview preparation").trim().slice(0, 200);
  const safeFallback = `https://www.google.com/search?q=${encodeURIComponent(query)}`;
  if (!url) return safeFallback;

  const cleaned = url.trim();
  if (!cleaned || CONTROL_CHARS_RE.test(cleaned)) return safeFallback;

  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
  } catch {
    return safeFallback;
  }
  return safeFallback;
}

function decodeBase64UrlPayload(token: string): Record<string, unknown> | null {
  const parts = token.split(".");
  if (parts.length !== 3 || !parts[1]) return null;
  try {
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
    const jsonStr = atob(padded);
    const parsed = JSON.parse(jsonStr);
    return parsed && typeof parsed === "object"
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

export function validateSupabaseConfig(
  url: string,
  anonKey: string
): { url: string; anonKey: string } {
  const trimmedUrl = url.trim().replace(/\/+$/, "");
  const trimmedKey = anonKey.trim();

  if (!trimmedUrl || !trimmedKey) {
    throw new Error("Both Supabase Project URL and Anon Key are required.");
  }
  if (CONTROL_CHARS_RE.test(trimmedUrl) || CONTROL_CHARS_RE.test(trimmedKey)) {
    throw new Error("Invalid control characters detected in Supabase configuration.");
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmedUrl);
  } catch {
    throw new Error("Enter a valid Supabase Project URL (for example https://your-project.supabase.co).");
  }

  const isLocal = parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";
  if (parsed.protocol !== "https:" && !(isLocal && parsed.protocol === "http:")) {
    throw new Error("Supabase Project URL must use HTTPS (HTTP is only allowed on localhost).");
  }

  if (trimmedKey.startsWith("sb_secret_")) {
    throw new Error("Never enter a Supabase secret/service key in the browser. Use the public anon key only.");
  }

  const jwtPayload = decodeBase64UrlPayload(trimmedKey);
  if (jwtPayload && jwtPayload.role === "service_role") {
    throw new Error("Refusing service_role key in the browser. Use your public Supabase anon key only.");
  }

  return { url: parsed.origin, anonKey: trimmedKey };
}

export function getSessionGeminiKey(): string {
  if (typeof window === "undefined") return "";
  try {
    return (window.sessionStorage.getItem(SESSION_GEMINI_KEY) || "").trim();
  } catch {
    return "";
  }
}

export function setSessionGeminiKey(key: string): void {
  if (typeof window === "undefined") return;
  try {
    const cleaned = key.replace(CONTROL_CHARS_RE, "").trim();
    if (!cleaned) {
      window.sessionStorage.removeItem(SESSION_GEMINI_KEY);
      return;
    }
    window.sessionStorage.setItem(SESSION_GEMINI_KEY, cleaned);
  } catch {
    // ignore storage errors
  }
}

export function clearSessionGeminiKey(): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(SESSION_GEMINI_KEY);
  } catch {
    // ignore
  }
}
