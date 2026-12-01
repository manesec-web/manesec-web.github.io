import { describe, expect, it } from "vitest";
import {
  DB_NAME,
  DB_VERSION,
  STORE_NAME,
  deletePreference,
  readPreferences,
  writePreference,
} from "./preferences";

type StoredRecord = Record<string, unknown>;

function createMockRequest<T>(executor: () => T): IDBRequest<T> {
  const req = {
    result: undefined as unknown as T,
    error: null as DOMException | null,
    onsuccess: null as ((ev: Event) => void) | null,
    onerror: null as ((ev: Event) => void) | null,
  };
  queueMicrotask(() => {
    try {
      req.result = executor();
      req.onsuccess?.({} as Event);
    } catch (err) {
      req.error = err as DOMException;
      req.onerror?.({} as Event);
    }
  });
  return req as unknown as IDBRequest<T>;
}

function createMockIndexedDb(initialRecords?: StoredRecord[]) {
  const stores = new Map<string, Map<string, StoredRecord>>();
  let openCount = 0;
  let closedCount = 0;

  if (initialRecords) {
    const store = new Map<string, StoredRecord>();
    for (const rec of initialRecords) {
      store.set(String(rec.key), rec);
    }
    stores.set(STORE_NAME, store);
  }

  const factory = {
    open(name: string, version?: number): IDBOpenDBRequest {
      expect(name).toBe(DB_NAME);
      expect(version).toBe(DB_VERSION);
      openCount += 1;

      const req = {
        result: null as unknown as IDBDatabase,
        error: null,
        onsuccess: null as ((ev: Event) => void) | null,
        onerror: null as ((ev: Event) => void) | null,
        onupgradeneeded: null as ((ev: IDBVersionChangeEvent) => void) | null,
        onblocked: null as ((ev: Event) => void) | null,
      };

      const db = {
        get objectStoreNames() {
          const names = Array.from(stores.keys());
          return {
            contains: (storeName: string) => stores.has(storeName),
            item: (i: number) => names[i] ?? null,
            length: names.length,
          } as unknown as DOMStringList;
        },
        createObjectStore(storeName: string) {
          if (!stores.has(storeName)) {
            stores.set(storeName, new Map());
          }
          return {} as IDBObjectStore;
        },
        transaction(storeName: string, _mode?: IDBTransactionMode) {
          const storeMap = stores.get(storeName);
          if (!storeMap) {
            throw new Error(`Missing store: ${storeName}`);
          }
          let pending = 0;
          let scheduledComplete = false;

          const tx = {
            oncomplete: null as ((ev: Event) => void) | null,
            onerror: null as ((ev: Event) => void) | null,
            onabort: null as ((ev: Event) => void) | null,
            objectStore() {
              const maybeComplete = () => {
                if (pending === 0 && !scheduledComplete) {
                  scheduledComplete = true;
                  queueMicrotask(() => {
                    tx.oncomplete?.({} as Event);
                  });
                }
              };

              const wrap = <T>(fn: () => T) => {
                pending += 1;
                return createMockRequest(() => {
                  try {
                    return fn();
                  } finally {
                    pending -= 1;
                    maybeComplete();
                  }
                });
              };

              return {
                get(key: string) {
                  return wrap(() => storeMap.get(key));
                },
                put(record: StoredRecord) {
                  return wrap(() => {
                    storeMap.set(String(record.key), { ...record });
                    return record.key;
                  });
                },
                delete(key: string) {
                  return wrap(() => {
                    storeMap.delete(key);
                    return undefined;
                  });
                },
              } as unknown as IDBObjectStore;
            },
          };

          queueMicrotask(() => {
            if (pending === 0 && !scheduledComplete) {
              scheduledComplete = true;
              tx.oncomplete?.({} as Event);
            }
          });

          return tx as unknown as IDBTransaction;
        },
        close() {
          closedCount += 1;
        },
      } as unknown as IDBDatabase;

      req.result = db;

      queueMicrotask(() => {
        if (!stores.has(STORE_NAME)) {
          req.onupgradeneeded?.({} as IDBVersionChangeEvent);
        }
        req.onsuccess?.({} as Event);
      });

      return req as unknown as IDBOpenDBRequest;
    },
  } as unknown as IDBFactory;

  return {
    factory,
    stores,
    getStats: () => ({ openCount, closedCount }),
  };
}

describe("IndexedDB preferences", () => {
  it("空数据库返回 null 并关闭连接", async () => {
    const mock = createMockIndexedDb();
    const prefs = await readPreferences(mock.factory);
    expect(prefs).toEqual({ theme: null, view: null });
    expect(mock.getStats()).toEqual({ openCount: 1, closedCount: 1 });
  });

  it("写入并读取 view 与 theme，包含 key/value/updatedAt", async () => {
    const mock = createMockIndexedDb();
    const okView = await writePreference("view", "icon", mock.factory);
    const okTheme = await writePreference("theme", "dark", mock.factory);
    expect(okView).toBe(true);
    expect(okTheme).toBe(true);

    const store = mock.stores.get(STORE_NAME)!;
    const viewRec = store.get("view")!;
    const themeRec = store.get("theme")!;
    expect(viewRec.key).toBe("view");
    expect(viewRec.value).toBe("icon");
    expect(typeof viewRec.updatedAt).toBe("number");
    expect(themeRec.key).toBe("theme");
    expect(themeRec.value).toBe("dark");
    expect(typeof themeRec.updatedAt).toBe("number");

    const prefs = await readPreferences(mock.factory);
    expect(prefs).toEqual({ theme: "dark", view: "icon" });
    expect(mock.getStats().closedCount).toBe(mock.getStats().openCount);
  });

  it("非法存储值会被严格校验过滤为 null", async () => {
    const mock = createMockIndexedDb([
      { key: "theme", value: "blue", updatedAt: 1 },
      { key: "view", value: "grid", updatedAt: 1 },
    ]);
    const prefs = await readPreferences(mock.factory);
    expect(prefs).toEqual({ theme: null, view: null });
  });

  it("deletePreference 仅删除指定键并保留其余偏好", async () => {
    const mock = createMockIndexedDb();
    await writePreference("view", "list", mock.factory);
    await writePreference("theme", "dark", mock.factory);

    const deleted = await deletePreference("theme", mock.factory);
    expect(deleted).toBe(true);

    const prefs = await readPreferences(mock.factory);
    expect(prefs).toEqual({ theme: null, view: "list" });
  });

  it("并发写入按顺序串行执行且每次都关闭数据库连接", async () => {
    const mock = createMockIndexedDb();
    const results = await Promise.all([
      writePreference("theme", "dark", mock.factory),
      writePreference("theme", "light", mock.factory),
      writePreference("view", "icon", mock.factory),
      writePreference("view", "list", mock.factory),
    ]);
    expect(results).toEqual([true, true, true, true]);

    const prefs = await readPreferences(mock.factory);
    expect(prefs).toEqual({ theme: "light", view: "list" });
    expect(mock.getStats().closedCount).toBe(mock.getStats().openCount);
  });

  it("indexedDB 不可用或抛错时优雅降级不抛异常", async () => {
    const prev = globalThis.indexedDB;
    Object.defineProperty(globalThis, "indexedDB", {
      value: undefined,
      configurable: true,
    });
    try {
      await expect(readPreferences()).resolves.toEqual({
        theme: null,
        view: null,
      });
      await expect(writePreference("theme", "dark")).resolves.toBe(false);
      await expect(deletePreference("theme")).resolves.toBe(false);
    } finally {
      Object.defineProperty(globalThis, "indexedDB", {
        value: prev,
        configurable: true,
      });
    }

    const failingFactory = {
      open() {
        throw new Error("blocked");
      },
    } as unknown as IDBFactory;

    await expect(readPreferences(failingFactory)).resolves.toEqual({
      theme: null,
      view: null,
    });
    await expect(writePreference("view", "list", failingFactory)).resolves.toBe(
      false,
    );
    await expect(deletePreference("view", failingFactory)).resolves.toBe(false);

    const errorEventFactory = {
      open() {
        const req = {
          onerror: null as ((ev: Event) => void) | null,
          onsuccess: null as ((ev: Event) => void) | null,
          onupgradeneeded: null as ((ev: IDBVersionChangeEvent) => void) | null,
          onblocked: null as ((ev: Event) => void) | null,
        };
        queueMicrotask(() => req.onerror?.({} as Event));
        return req as unknown as IDBOpenDBRequest;
      },
    } as unknown as IDBFactory;

    await expect(readPreferences(errorEventFactory)).resolves.toEqual({
      theme: null,
      view: null,
    });
    await expect(
      writePreference("theme", "dark", errorEventFactory),
    ).resolves.toBe(false);
  });
});
