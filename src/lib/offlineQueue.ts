// Lightweight IndexedDB + localStorage fallback outbox for Offline Walk-In Tokens
// Survives tab refreshes & laptop restarts; syncs idempotently via client_uuid.

export interface OfflineWalkInItem {
  client_uuid: string;
  offline_code: string;
  branch: 'DHA Phase 5' | 'Model Town';
  name: string;
  phone: string;
  doctor_id: number | null;
  service_id: number | null;
  notes: string;
  token_date: string;
  created_at: number;
}

const DB_NAME = 'dwa_offline_db';
const STORE_NAME = 'walkin_outbox';
const LS_KEY = 'dwa_offline_walkin_outbox_v1';

function openDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'client_uuid' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function readLs(): OfflineWalkInItem[] {
  try {
    const raw = window.localStorage.getItem(LS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function writeLs(items: OfflineWalkInItem[]) {
  try {
    window.localStorage.setItem(LS_KEY, JSON.stringify(items));
  } catch {}
}

export async function getOfflineOutbox(): Promise<OfflineWalkInItem[]> {
  const db = await openDb();
  if (!db) return readLs();
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
      req.onerror = () => resolve(readLs());
    } catch {
      resolve(readLs());
    }
  });
}

export async function saveOfflineWalkIn(item: OfflineWalkInItem): Promise<void> {
  const db = await openDb();
  if (!db) {
    const list = readLs().filter((x) => x.client_uuid !== item.client_uuid);
    writeLs([...list, item]);
    return;
  }
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(item);
      tx.oncomplete = () => resolve();
      tx.onerror = () => {
        const list = readLs().filter((x) => x.client_uuid !== item.client_uuid);
        writeLs([...list, item]);
        resolve();
      };
    } catch {
      resolve();
    }
  });
}

export async function removeOfflineWalkIn(clientUuid: string): Promise<void> {
  const db = await openDb();
  if (!db) {
    writeLs(readLs().filter((x) => x.client_uuid !== clientUuid));
    return;
  }
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(clientUuid);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}
