// The state behind the profile control: which profile is open, whether it has unsaved changes,
// the profiles saved on this device, and the actions on them. All reading and writing of the
// device store goes through the adapter passed in (see storage.js); the clock and the file
// download are passed in too, so this hook has no hidden inputs.
import { useCallback, useMemo, useState } from "react";
import { DATA_VERSION } from "../data/registry.js";
import { BUILTIN_PROFILES, EXAMPLE_PROFILE_ID, builtinProfile } from "./builtin.js";
import {
  cleanProfileName, dataVersionNotice, makeProfileRecord, parseProfileFile, plansEqual, profileFileName,
  readProfileRecord, serializeProfile,
} from "./profileFile.js";

const clone = (plan) => JSON.parse(JSON.stringify(plan));

/** Read and check everything the device store holds. Unreadable entries are left out. */
export function loadStoredProfiles(storage) {
  let raw;
  try {
    raw = storage.load();
  } catch {
    raw = { profiles: [] };
  }
  const out = [];
  const seen = new Set();
  for (const item of raw.profiles ?? []) {
    const res = readProfileRecord(item);
    if (!res.ok) continue;
    let id = typeof item.id === "string" && /^user-\d+$/.test(item.id) ? item.id : null;
    if (!id || seen.has(id)) id = nextUserId([...seen]);
    seen.add(id);
    out.push({ ...res.profile, id });
  }
  return out;
}

function nextUserId(ids) {
  const max = ids.reduce((m, id) => Math.max(m, Number(/^user-(\d+)$/.exec(id)?.[1] ?? 0)), 0);
  return `user-${max + 1}`;
}

/** Why a name cannot be used, in plain words, or null when it can. */
export function nameProblem(name, stored, exceptId = null) {
  const clean = cleanProfileName(name);
  if (!clean) return "Give the profile a name.";
  const lower = clean.toLowerCase();
  if (BUILTIN_PROFILES.some((p) => p.name.toLowerCase() === lower)) return "That name belongs to a built-in profile. Pick another.";
  if (stored.some((p) => p.id !== exceptId && p.name.toLowerCase() === lower)) return "You already have a profile with that name.";
  return null;
}

const uniqueName = (name, stored) => {
  const base = cleanProfileName(name) || "Imported profile";
  if (!nameProblem(base, stored)) return base;
  for (let n = 2; n < 1000; n += 1) {
    const candidate = cleanProfileName(`${base.slice(0, 54)} (${n})`);
    if (!nameProblem(candidate, stored)) return candidate;
  }
  return base;
};

/**
 * @param {object} args
 * @param {object} args.plan            the plan on screen (React state)
 * @param {(plan: object) => void} args.onLoadPlan  replace the plan on screen
 * @param {string} args.initialProfileId built-in profile to open on
 * @param {object} args.storage          adapter from storage.js
 * @param {() => string} args.now        returns the save time as an ISO string
 * @param {(fileName: string, text: string) => void} args.download  hands a file to the user
 * @param {string} args.appVersion
 */
export function useProfiles({ plan, onLoadPlan, initialProfileId = EXAMPLE_PROFILE_ID, storage, now, download, appVersion }) {
  const [stored, setStored] = useState(() => loadStoredProfiles(storage));
  const first = builtinProfile(initialProfileId) ?? builtinProfile(EXAMPLE_PROFILE_ID);
  // `baseline` is the plan as it was opened or last saved; any difference from it is "unsaved".
  const [baseline, setBaselineState] = useState(() => first.make());
  const [current, setCurrent] = useState({ id: first.id, kind: "builtin", name: first.name, savedDataVersion: null });
  const [message, setMessage] = useState(null); // { kind: "info" | "error", text }
  const [savedOnDevice, setSavedOnDevice] = useState(storage.available);

  const dirty = useMemo(() => !plansEqual(plan, baseline), [plan, baseline]);

  const setBaseline = useCallback((p) => setBaselineState(clone(p)), []);

  const persist = useCallback((list) => {
    let ok;
    try {
      ok = storage.save({ profiles: list }) && storage.available;
    } catch {
      ok = false;
    }
    setSavedOnDevice(ok);
    return ok;
  }, [storage]);

  const notSavedText = "This browser would not store the profile, so it will be gone when you close the page. Use \"Export file\" to keep it.";

  /** Open a built-in or saved profile, replacing what is on screen. */
  const open = useCallback((id) => {
    const builtin = builtinProfile(id);
    if (builtin) {
      const p = builtin.make();
      setBaseline(p);
      setCurrent({ id: builtin.id, kind: "builtin", name: builtin.name, savedDataVersion: null });
      onLoadPlan(clone(p));
      setMessage(null);
      return true;
    }
    const rec = stored.find((p) => p.id === id);
    if (!rec) return false;
    setBaseline(rec.plan);
    setCurrent({ id: rec.id, kind: "user", name: rec.name, savedDataVersion: rec.dataVersion });
    onLoadPlan(clone(rec.plan));
    const notice = dataVersionNotice(rec.dataVersion, DATA_VERSION);
    setMessage(notice ? { kind: "info", text: notice } : null);
    return true;
  }, [stored, onLoadPlan, setBaseline]);

  /** Save the plan on screen as a new profile on this device. Returns an error sentence or null. */
  const saveAs = useCallback((name) => {
    const problem = nameProblem(name, stored);
    if (problem) return problem;
    const rec = { ...makeProfileRecord({ name, plan, savedAt: now(), appVersion }), id: nextUserId(stored.map((p) => p.id)) };
    const list = [...stored, rec];
    setStored(list);
    const ok = persist(list);
    setBaseline(rec.plan);
    setCurrent({ id: rec.id, kind: "user", name: rec.name, savedDataVersion: rec.dataVersion });
    setMessage(ok ? { kind: "info", text: `Saved "${rec.name}" in this browser.` } : { kind: "error", text: notSavedText });
    return null;
  }, [stored, plan, now, appVersion, persist, setBaseline]);

  /** Save changes to the open profile. Only for a profile the user owns. */
  const save = useCallback(() => {
    if (current.kind !== "user") return false;
    const rec = { ...makeProfileRecord({ name: current.name, plan, savedAt: now(), appVersion }), id: current.id };
    const list = stored.map((p) => (p.id === current.id ? rec : p));
    setStored(list);
    const ok = persist(list);
    setBaseline(rec.plan);
    setCurrent({ id: rec.id, kind: "user", name: rec.name, savedDataVersion: rec.dataVersion });
    setMessage(ok ? { kind: "info", text: `Saved "${rec.name}" in this browser.` } : { kind: "error", text: notSavedText });
    return true;
  }, [current, stored, plan, now, appVersion, persist, setBaseline]);

  const rename = useCallback((name) => {
    if (current.kind !== "user") return "Built-in profiles cannot be renamed. Use \"Save as\" to make your own copy.";
    const problem = nameProblem(name, stored, current.id);
    if (problem) return problem;
    const clean = cleanProfileName(name);
    const list = stored.map((p) => (p.id === current.id ? { ...p, name: clean } : p));
    setStored(list);
    const ok = persist(list);
    setCurrent((c) => ({ ...c, name: clean }));
    setMessage(ok ? { kind: "info", text: `Renamed to "${clean}".` } : { kind: "error", text: notSavedText });
    return null;
  }, [current, stored, persist]);

  /** Delete the open saved profile and go back to the example. */
  const remove = useCallback(() => {
    if (current.kind !== "user") return false;
    const gone = current.name;
    const list = stored.filter((p) => p.id !== current.id);
    setStored(list);
    persist(list);
    const ex = builtinProfile(EXAMPLE_PROFILE_ID);
    const p = ex.make();
    setBaseline(p);
    setCurrent({ id: ex.id, kind: "builtin", name: ex.name, savedDataVersion: null });
    onLoadPlan(clone(p));
    setMessage({ kind: "info", text: `Deleted "${gone}". You are back on the example household.` });
    return true;
  }, [current, stored, persist, onLoadPlan, setBaseline]);

  /** Hand the plan on screen to the user as a file. Nothing is sent anywhere. */
  const exportFile = useCallback(() => {
    const rec = makeProfileRecord({ name: current.name, plan, savedAt: now(), appVersion });
    const fileName = profileFileName(current.name);
    download(fileName, serializeProfile(rec));
    setMessage({ kind: "info", text: `Made the file "${fileName}". Keep it somewhere safe; it holds the numbers you typed in.` });
    return fileName;
  }, [current, plan, now, appVersion, download]);

  /** Read a profile file's text. On success the profile is saved on this device and opened. */
  const importText = useCallback((text) => {
    const res = parseProfileFile(text);
    if (!res.ok) {
      setMessage({ kind: "error", text: res.error });
      return false;
    }
    const name = uniqueName(res.profile.name, stored);
    const rec = { ...res.profile, name, id: nextUserId(stored.map((p) => p.id)) };
    const list = [...stored, rec];
    setStored(list);
    const ok = persist(list);
    setBaseline(rec.plan);
    setCurrent({ id: rec.id, kind: "user", name: rec.name, savedDataVersion: rec.dataVersion });
    onLoadPlan(clone(rec.plan));
    const parts = [`Opened "${rec.name}" from the file.`];
    const notice = dataVersionNotice(rec.dataVersion, DATA_VERSION);
    if (notice) parts.push(notice);
    if (res.warnings.length) parts.push(`${res.warnings.length} value${res.warnings.length === 1 ? "" : "s"} in the file could not be used and took the example's value instead.`);
    if (!ok) parts.push(notSavedText);
    setMessage({ kind: ok ? "info" : "error", text: parts.join(" "), details: res.warnings });
    return true;
  }, [stored, persist, onLoadPlan, setBaseline]);

  return {
    builtins: BUILTIN_PROFILES,
    stored,
    current,
    dirty,
    message,
    clearMessage: () => setMessage(null),
    storageAvailable: storage.available,
    savedOnDevice,
    open, save, saveAs, rename, remove, exportFile, importText,
  };
}
