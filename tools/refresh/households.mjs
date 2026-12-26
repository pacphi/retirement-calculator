// The sample households of the impact report (data/sample-households.yaml): how one entry
// becomes a plan, and what makes the file valid. Pure: no file access, so it is tested directly.

export const HOUSEHOLD_FIELDS = ["id", "label", "profile", "changes", "shows"];

/**
 * The plan for one sample household: its built-in profile, with the listed changes applied.
 * A change written "=field" copies that field from the profile's own plan.
 * @param {{ id: string, profile: string, changes?: Record<string, unknown> }} household
 * @param {(id: string) => ({ make: () => object } | null)} builtinProfile
 */
export function planFor(household, builtinProfile) {
  const profile = builtinProfile(household.profile);
  if (!profile) throw new Error(`"${household.profile}" is not a built-in profile`);
  const base = profile.make();
  const plan = { ...base };
  for (const [field, value] of Object.entries(household.changes ?? {})) {
    if (!(field in base)) throw new Error(`"${field}" is not a field of the plan`);
    if (typeof value === "string" && value.startsWith("=")) {
      const from = value.slice(1);
      if (!(from in base)) throw new Error(`"${value}": "${from}" is not a field of the plan`);
      plan[field] = base[from];
    } else plan[field] = value;
  }
  return plan;
}

/** Problems with the parsed file, in plain words. Empty when it is usable. */
export function validateHouseholds(list, builtinProfile) {
  if (!Array.isArray(list) || !list.length) return ["the file must be a list of households"];
  const e = [];
  const seen = new Set();
  list.forEach((h, i) => {
    const at = `household ${i + 1}${h?.id ? ` (${h.id})` : ""}`;
    if (!h || typeof h !== "object") return e.push(`${at}: must be a map`);
    for (const k of Object.keys(h)) if (!HOUSEHOLD_FIELDS.includes(k)) e.push(`${at}: "${k}" is not a known field`);
    if (typeof h.id !== "string" || !/^[a-z0-9][a-z0-9-]*$/.test(h.id)) e.push(`${at}: id must be lower-case words joined by hyphens`);
    else if (seen.has(h.id)) e.push(`${at}: id is used twice`);
    else seen.add(h.id);
    if (typeof h.label !== "string" || h.label.trim().length < 10) e.push(`${at}: label must say who this is`);
    if (typeof h.shows !== "string" || h.shows.trim().length < 10) e.push(`${at}: shows must say what kind of data moves it`);
    if (h.changes != null && (typeof h.changes !== "object" || Array.isArray(h.changes))) e.push(`${at}: changes must be a map of plan fields`);
    else {
      try {
        planFor(h, builtinProfile);
      } catch (err) {
        e.push(`${at}: ${err.message}`);
      }
    }
    return undefined;
  });
  return e;
}
