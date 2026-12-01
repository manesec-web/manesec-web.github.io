import type { ViewMode } from "./model/types";

export const DB_NAME = "nav-preferences";
export const DB_VERSION = 1;
export const STORE_NAME = "preferences";

export type ResolvedTheme = "light" | "dark";

export type PreferenceValueMap = {
  theme: ResolvedTheme;
  view: ViewMode;
};

export type PreferenceKey = keyof PreferenceValueMap;

export type PreferenceRecord<K extends PreferenceKey = PreferenceKey> = {
  key: K;
  value: PreferenceValueMap[K];
  updatedAt: number;
};

export type UserPreferences = {
  theme: ResolvedTheme | null;
  view: ViewMode | null;
};

export function parseTheme(value: unknown): ResolvedTheme | null {
  return value === "light" || value === "dark" ? value : null;
}

export function parseView(value: unknown): ViewMode | null {
  return value === "icon" || value === "list" ? value : null;
}

let writeQueue: Promise<unknown> = Promise.resolve();

function openPreferencesDb(idbFactory?: IDBFactory): Promise<IDBDatabase | null> {
  const factory =
    idbFactory ??
    (typeof globalThis !== "undefined" ? globalThis.indexedDB : undefined);
  if (!factory) {
    return Promise.resolve(null);
  }

  return new Promise((resolve) => {
    try {
      const req = factory.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: "key" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function readRecordValue(
  store: IDBObjectStore,
  key: PreferenceKey,
): Promise<unknown> {
  return new Promise((resolve) => {
    try {
      const req = store.get(key);
      req.onsuccess = () => {
        const result = req.result as { value?: unknown } | undefined;
        resolve(result?.value);
      };
      req.onerror = () => resolve(undefined);
    } catch {
      resolve(undefined);
    }
  });
}

export async function readPreferences(
  idbFactory?: IDBFactory,
): Promise<UserPreferences> {
  const db = await openPreferencesDb(idbFactory);
  if (!db) {
    return { theme: null, view: null };
  }

  try {
    if (!db.objectStoreNames.contains(STORE_NAME)) {
      db.close();
      return { theme: null, view: null };
    }

    const tx = db.transaction(STORE_NAME, "readonly");
    const store = tx.objectStore(STORE_NAME);
    const done = new Promise<void>((resolve) => {
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
      tx.onabort = () => {
        db.close();
        resolve();
      };
    });

    const [rawTheme, rawView] = await Promise.all([
      readRecordValue(store, "theme"),
      readRecordValue(store, "view"),
    ]);
    await done;

    return {
      theme: parseTheme(rawTheme),
      view: parseView(rawView),
    };
  } catch {
    try {
      db.close();
    } catch {
      // Ignore close failures on invalid DB state.
    }
    return { theme: null, view: null };
  }
}

function enqueueMutation(task: () => Promise<boolean>): Promise<boolean> {
  const next = writeQueue.catch(() => undefined).then(task);
  writeQueue = next.catch(() => undefined);
  return next;
}

async function runWriteTransaction(
  idbFactory: IDBFactory | undefined,
  operation: (store: IDBObjectStore) => void,
): Promise<boolean> {
  const db = await openPreferencesDb(idbFactory);
  if (!db) {
    return false;
  }

  try {
    if (!db.objectStoreNames.contains(STORE_NAME)) {
      db.close();
      return false;
    }

    return await new Promise<boolean>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, "readwrite");
        tx.oncomplete = () => {
          db.close();
          resolve(true);
        };
        tx.onerror = () => {
          db.close();
          resolve(false);
        };
        tx.onabort = () => {
          db.close();
          resolve(false);
        };
        const store = tx.objectStore(STORE_NAME);
        operation(store);
      } catch {
        try {
          db.close();
        } catch {
          // Ignore close failures on invalid DB state.
        }
        resolve(false);
      }
    });
  } catch {
    try {
      db.close();
    } catch {
      // Ignore close failures on invalid DB state.
    }
    return false;
  }
}

export function writePreference<K extends PreferenceKey>(
  key: K,
  value: PreferenceValueMap[K],
  idbFactory?: IDBFactory,
): Promise<boolean> {
  return enqueueMutation(() =>
    runWriteTransaction(idbFactory, (store) => {
      const record: PreferenceRecord<K> = {
        key,
        value,
        updatedAt: Date.now(),
      };
      store.put(record);
    }),
  );
}

export function deletePreference(
  key: PreferenceKey,
  idbFactory?: IDBFactory,
): Promise<boolean> {
  return enqueueMutation(() =>
    runWriteTransaction(idbFactory, (store) => {
      store.delete(key);
    }),
  );
}
