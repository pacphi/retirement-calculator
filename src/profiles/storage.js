// Where saved profiles are kept: this browser, on this device, and nowhere else.
//
// An adapter has three members:
//   available   false when the browser will not let the app store anything
//   load()      -> { profiles: [...] }   (always an object; never throws)
//   save(state) -> true when the write succeeded, false when it did not
//
// The app works without storage: profiles then live in memory until the page closes, and the
// screen says so. Tests pass an in-memory adapter, so they never touch a real browser store.

export const STORAGE_KEY = "nest-and-next:profiles:v1";

const empty = () => ({ profiles: [] });

/** Keep only what looks like a list of profile records; the caller validates each one. */
const shape = (obj) => ({
  profiles: obj && typeof obj === "object" && Array.isArray(obj.profiles) ? obj.profiles : [],
});

/** Profiles kept in memory only. Used by tests and when the browser store is unavailable. */
export function createMemoryStorage(initial, { available = true } = {}) {
  let text = initial ? JSON.stringify(initial) : null;
  return {
    available,
    load: () => (text ? shape(JSON.parse(text)) : empty()),
    save: (state) => {
      text = JSON.stringify(state);
      return true;
    },
  };
}

/**
 * Profiles kept in the browser's local storage under one key. Every call is guarded: private
 * browsing, a full store or storage switched off all leave the app running in memory.
 * @param {Storage} [store] defaults to window.localStorage
 */
export function createBrowserStorage(store) {
  let ls = null;
  try {
    ls = store ?? (typeof window !== "undefined" ? window.localStorage : null);
    if (ls) {
      // Some browsers hand out a store that throws on first use.
      const probe = `${STORAGE_KEY}:probe`;
      ls.setItem(probe, "1");
      ls.removeItem(probe);
    }
  } catch {
    ls = null;
  }
  if (!ls) return createMemoryStorage(null, { available: false });
  return {
    available: true,
    load: () => {
      try {
        const text = ls.getItem(STORAGE_KEY);
        return text ? shape(JSON.parse(text)) : empty();
      } catch {
        return empty();
      }
    },
    save: (state) => {
      try {
        ls.setItem(STORAGE_KEY, JSON.stringify(state));
        return true;
      } catch {
        return false;
      }
    },
  };
}

/**
 * The adapter the app uses when none is passed in. Under test this is always a fresh in-memory
 * store, so a test run never depends on, or leaves anything in, a real browser store.
 */
export function defaultProfileStorage() {
  if (import.meta.env?.MODE === "test") return createMemoryStorage();
  return createBrowserStorage();
}
