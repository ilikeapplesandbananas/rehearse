import type {
  CVDocument,
  InterviewSession,
  StudyPlanRecord,
} from "@/types/rehearse";

const DB_NAME = "rehearse_user_db";
const DB_VERSION = 1;

const STORE_CVS = "cv_documents";
const STORE_SESSIONS = "sessions";
const STORE_STUDY = "study_items";
const STORE_SETTINGS = "settings";

const LS_PREFIX = "rehearse_idb_fallback_";

function lsGet<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(`${LS_PREFIX}${key}`);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function lsSet<T>(key: string, value: T): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(`${LS_PREFIX}${key}`, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}

function openDatabase(): Promise<IDBDatabase | null> {
  if (typeof window === "undefined" || !("indexedDB" in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_CVS)) {
          const s = db.createObjectStore(STORE_CVS, { keyPath: "id" });
          s.createIndex("created_at", "created_at", { unique: false });
        }
        if (!db.objectStoreNames.contains(STORE_SESSIONS)) {
          const s = db.createObjectStore(STORE_SESSIONS, { keyPath: "id" });
          s.createIndex("updated_at", "updated_at", { unique: false });
        }
        if (!db.objectStoreNames.contains(STORE_STUDY)) {
          const s = db.createObjectStore(STORE_STUDY, { keyPath: "id" });
          s.createIndex("created_at", "created_at", { unique: false });
        }
        if (!db.objectStoreNames.contains(STORE_SETTINGS)) {
          db.createObjectStore(STORE_SETTINGS, { keyPath: "key" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbGetAll<T>(storeName: string, lsKey: string): Promise<T[]> {
  const db = await openDatabase();
  if (!db) return lsGet<T[]>(lsKey, []);
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, "readonly");
      const store = tx.objectStore(storeName);
      const req = store.getAll();
      req.onsuccess = () => resolve((req.result as T[]) || []);
      req.onerror = () => resolve(lsGet<T[]>(lsKey, []));
    } catch {
      resolve(lsGet<T[]>(lsKey, []));
    }
  });
}

async function idbPut<T extends Record<string, unknown>>(
  storeName: string,
  item: T,
  lsKey?: string
): Promise<void> {
  const db = await openDatabase();
  if (!db) {
    if (lsKey) {
      const existing = lsGet<T[]>(lsKey, []);
      const idx = existing.findIndex((x) => x.id === item.id);
      if (idx >= 0) existing[idx] = item;
      else existing.unshift(item);
      lsSet(lsKey, existing);
    }
    return;
  }
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(storeName, "readwrite");
      tx.objectStore(storeName).put(item);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

async function idbDelete(storeName: string, key: string, lsKey?: string): Promise<void> {
  const db = await openDatabase();
  if (!db) {
    if (lsKey) {
      const existing = lsGet<{ id?: string }[]>(lsKey, []);
      lsSet(
        lsKey,
        existing.filter((x) => x.id !== key)
      );
    }
    return;
  }
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(storeName, "readwrite");
      tx.objectStore(storeName).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function dbSaveCV(doc: CVDocument): Promise<CVDocument> {
  await idbPut(STORE_CVS, doc as unknown as Record<string, unknown>, STORE_CVS);
  return doc;
}

export async function dbListCVs(): Promise<CVDocument[]> {
  const list = await idbGetAll<CVDocument>(STORE_CVS, STORE_CVS);
  return list.sort((a, b) => (b.created_at || "").localeCompare(a.created_at || ""));
}

export async function dbGetLatestCV(): Promise<CVDocument | null> {
  const list = await dbListCVs();
  return list[0] || null;
}

export async function dbDeleteCV(docId: string): Promise<void> {
  await idbDelete(STORE_CVS, docId, STORE_CVS);
}

export async function dbSaveSession(session: InterviewSession): Promise<InterviewSession> {
  await idbPut(STORE_SESSIONS, session as unknown as Record<string, unknown>, STORE_SESSIONS);
  return session;
}

export async function dbListSessions(): Promise<InterviewSession[]> {
  const list = await idbGetAll<InterviewSession>(STORE_SESSIONS, STORE_SESSIONS);
  return list.sort((a, b) => (b.updated_at || "").localeCompare(a.updated_at || ""));
}

export async function dbGetSession(sessionId: string): Promise<InterviewSession | null> {
  const list = await dbListSessions();
  return list.find((s) => s.id === sessionId) || null;
}

export async function dbDeleteSession(sessionId: string): Promise<void> {
  await idbDelete(STORE_SESSIONS, sessionId, STORE_SESSIONS);
}

export async function dbSaveStudyItem(item: StudyPlanRecord): Promise<StudyPlanRecord> {
  await idbPut(STORE_STUDY, item as unknown as Record<string, unknown>, STORE_STUDY);
  return item;
}

export async function dbListStudyItems(): Promise<StudyPlanRecord[]> {
  const list = await idbGetAll<StudyPlanRecord>(STORE_STUDY, STORE_STUDY);
  return list.sort((a, b) => (b.created_at || "").localeCompare(a.created_at || ""));
}

export async function dbToggleStudyItem(
  itemId: string,
  completed: boolean
): Promise<StudyPlanRecord | null> {
  const list = await dbListStudyItems();
  const target = list.find((i) => i.id === itemId);
  if (!target) return null;
  const updated = { ...target, completed };
  await dbSaveStudyItem(updated);
  return updated;
}

export async function dbGetSetting(key: string): Promise<string> {
  const db = await openDatabase();
  if (!db) {
    return lsGet<Record<string, string>>(STORE_SETTINGS, {})[key] || "";
  }
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_SETTINGS, "readonly");
      const req = tx.objectStore(STORE_SETTINGS).get(key);
      req.onsuccess = () => resolve((req.result as { value?: string } | undefined)?.value || "");
      req.onerror = () => resolve("");
    } catch {
      resolve("");
    }
  });
}

export async function dbSetSetting(key: string, value: string): Promise<void> {
  const db = await openDatabase();
  if (!db) {
    const map = lsGet<Record<string, string>>(STORE_SETTINGS, {});
    map[key] = value;
    lsSet(STORE_SETTINGS, map);
    return;
  }
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_SETTINGS, "readwrite");
      tx.objectStore(STORE_SETTINGS).put({ key, value });
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function dbDeleteSetting(key: string): Promise<void> {
  const db = await openDatabase();
  if (!db) {
    const map = lsGet<Record<string, string>>(STORE_SETTINGS, {});
    delete map[key];
    lsSet(STORE_SETTINGS, map);
    return;
  }
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_SETTINGS, "readwrite");
      tx.objectStore(STORE_SETTINGS).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function dbClearAllWorkspace(): Promise<void> {
  const db = await openDatabase();
  if (db) {
    await Promise.all(
      [STORE_CVS, STORE_SESSIONS, STORE_STUDY].map(
        (store) =>
          new Promise<void>((resolve) => {
            try {
              const tx = db.transaction(store, "readwrite");
              tx.objectStore(store).clear();
              tx.oncomplete = () => resolve();
              tx.onerror = () => resolve();
            } catch {
              resolve();
            }
          })
      )
    );
    await dbDeleteSetting("gemini_api_key");
  }
  if (typeof window !== "undefined") {
    try {
      window.localStorage.removeItem(`${LS_PREFIX}${STORE_CVS}`);
      window.localStorage.removeItem(`${LS_PREFIX}${STORE_SESSIONS}`);
      window.localStorage.removeItem(`${LS_PREFIX}${STORE_STUDY}`);
      window.localStorage.removeItem("rehearse_static_sessions_v1");
      window.localStorage.removeItem("rehearse_static_study_v1");
    } catch {
      // ignore
    }
  }
}
