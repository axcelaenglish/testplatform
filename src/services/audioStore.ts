import { SpeakingAudioSample } from '../types';

const DB_NAME = 'cefr_speaking_audio_store_v1';
const STORE_NAME = 'clips';
const DB_VERSION = 1;

interface StoredAudioRecord {
  key: string; // `${submissionId}::${taskId}`
  submissionId: string;
  taskId: string;
  partLabel: string;
  mimeType: string;
  base64: string;
  createdAt: number;
}

function openAudioDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: 'key' });
          store.createIndex('by_submission', 'submissionId', { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveLocalSpeakingAudioClips(
  submissionId: string,
  clips: SpeakingAudioSample[]
): Promise<void> {
  if (!submissionId || clips.length === 0) return;
  const db = await openAudioDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const now = Date.now();
      for (const clip of clips) {
        if (!clip.base64) continue;
        const rec: StoredAudioRecord = {
          key: `${submissionId}::${clip.taskId}`,
          submissionId,
          taskId: clip.taskId,
          partLabel: clip.partLabel,
          mimeType: clip.mimeType,
          base64: clip.base64,
          createdAt: now,
        };
        store.put(rec);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function loadLocalSpeakingAudioClips(
  submissionId: string
): Promise<Record<string, SpeakingAudioSample>> {
  const result: Record<string, SpeakingAudioSample> = {};
  if (!submissionId) return result;
  const db = await openAudioDb();
  if (!db) return result;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const index = store.index('by_submission');
      const req = index.getAll(IDBKeyRange.only(submissionId));
      req.onsuccess = () => {
        const rows = Array.isArray(req.result) ? (req.result as StoredAudioRecord[]) : [];
        for (const row of rows) {
          result[row.taskId] = {
            taskId: row.taskId,
            partLabel: row.partLabel,
            mimeType: row.mimeType,
            base64: row.base64,
          };
        }
        resolve(result);
      };
      req.onerror = () => resolve(result);
    } catch {
      resolve(result);
    }
  });
}

export async function deleteLocalSpeakingAudioClips(submissionId: string): Promise<void> {
  if (!submissionId) return;
  const db = await openAudioDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const index = store.index('by_submission');
      const req = index.getAllKeys(IDBKeyRange.only(submissionId));
      req.onsuccess = () => {
        const keys = Array.isArray(req.result) ? req.result : [];
        for (const key of keys) {
          store.delete(key);
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

/**
 * Converts a stored base64 audio string into a playable Blob URL for HTML5 <audio>.
 */
export function base64AudioToBlobUrl(base64: string, mimeType: string): string | null {
  try {
    const cleanMime = mimeType.split(';')[0] || 'audio/webm';
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const blob = new Blob([bytes], { type: cleanMime });
    return URL.createObjectURL(blob);
  } catch {
    return null;
  }
}
