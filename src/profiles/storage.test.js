import { describe, expect, it } from "vitest";
import { STORAGE_KEY, createBrowserStorage, createMemoryStorage, defaultProfileStorage } from "./storage.js";

// A stand-in for the browser's Storage object. Passed in; the real one is never touched.
const fakeStore = (over = {}) => {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
    _map: map,
    ...over,
  };
};

describe("memory storage", () => {
  it("starts empty and gives back what was saved", () => {
    const st = createMemoryStorage();
    expect(st.available).toBe(true);
    expect(st.load()).toEqual({ profiles: [] });
    expect(st.save({ profiles: [{ id: "user-1" }] })).toBe(true);
    expect(st.load()).toEqual({ profiles: [{ id: "user-1" }] });
  });
  it("hands out copies, so a caller cannot change what is stored", () => {
    const st = createMemoryStorage({ profiles: [{ id: "user-1", name: "A" }] });
    st.load().profiles[0].name = "changed";
    expect(st.load().profiles[0].name).toBe("A");
  });
});

describe("browser storage", () => {
  it("keeps everything under one key", () => {
    const store = fakeStore();
    const st = createBrowserStorage(store);
    expect(st.available).toBe(true);
    st.save({ profiles: [{ id: "user-1" }] });
    expect([...store._map.keys()]).toEqual([STORAGE_KEY]);
    expect(st.load()).toEqual({ profiles: [{ id: "user-1" }] });
  });

  it("falls back to memory when the browser refuses to store anything", () => {
    const st = createBrowserStorage(fakeStore({ setItem: () => { throw new Error("denied"); } }));
    expect(st.available).toBe(false);
    expect(st.load()).toEqual({ profiles: [] });
    expect(st.save({ profiles: [{ id: "user-1" }] })).toBe(true); // kept in memory for this visit
    expect(st.load()).toEqual({ profiles: [{ id: "user-1" }] });
  });

  it("reports a failed write (for example a full store) without throwing", () => {
    let calls = 0;
    const store = fakeStore();
    const real = store.setItem;
    store.setItem = (k, v) => { calls += 1; if (calls > 1) throw new Error("QuotaExceededError"); real(k, v); };
    const st = createBrowserStorage(store);
    expect(st.available).toBe(true);
    expect(st.save({ profiles: [] })).toBe(false);
  });

  it("treats unreadable stored text as empty", () => {
    const store = fakeStore();
    const st = createBrowserStorage(store);
    store._map.set(STORAGE_KEY, "{not json");
    expect(st.load()).toEqual({ profiles: [] });
    store._map.set(STORAGE_KEY, JSON.stringify({ profiles: "nope" }));
    expect(st.load()).toEqual({ profiles: [] });
  });
});

describe("default storage under test", () => {
  it("is a fresh in-memory store, never the real browser store", () => {
    const a = defaultProfileStorage();
    const b = defaultProfileStorage();
    a.save({ profiles: [{ id: "user-1" }] });
    expect(b.load()).toEqual({ profiles: [] });
  });
});
