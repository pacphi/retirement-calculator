// Helpers shared by the fetch jobs. Not a job itself (it has no `source`).
//
// The rule they serve: a reply that is not exactly what the job was built for must stop the
// job with a message a maintainer can act on. A failed job changes nothing.

/** A short, one-line piece of a reply, for an error message. */
export const excerpt = (text, max = 200) => String(text ?? "").replace(/\s+/g, " ").trim().slice(0, max);

/**
 * The reply's text. An HTTP error stops here, with the start of the body when there is one:
 * most services say what was wrong in it.
 */
export async function readBody(res, where) {
  // A reply whose body cannot be read is treated as an empty body; the status still decides.
  const text = typeof res.text === "function" ? await res.text().catch(() => "") : "";
  if (!res.ok) throw new Error(`HTTP ${res.status} from ${where}${text ? `: ${excerpt(text)}` : ""}`);
  return text;
}

/** The reply as JSON. A page of HTML or an empty body with HTTP 200 is an error, said plainly. */
export async function readJson(res, where) {
  const text = await readBody(res, where);
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`${where} answered HTTP ${res.status} but the body is not JSON (it starts: ${excerpt(text, 120) || "nothing, the body is empty"})`);
  }
}

/**
 * Eurostat's Statistics API answers some requests with a message instead of data.
 * - An error: {"error":[{"status":400,"id":150,"label":"..."}]}. That list form is what the
 *   service sent on 2026-12-25 (../fixtures/eurostat-error.response.json); Eurostat's guide
 *   shows the same fields as one object, so both are read.
 * - A notice that the answer is being prepared: {"warning":{"status":413,"label":
 *   "ASYNCHRONOUS_RESPONSE. ... Please try again later."}} (from Eurostat's guide; not recorded).
 * Returns the sentence to stop with, or null when the body is neither.
 */
export function eurostatMessage(body) {
  const first = (x) => (Array.isArray(x) ? x[0] : x);
  const error = first(body?.error);
  if (error && typeof error === "object") {
    return `Eurostat answered with an error${error.id != null ? ` (id ${error.id})` : ""}: ${excerpt(error.label) || "no text given"}`;
  }
  const warning = first(body?.warning);
  if (warning && typeof warning === "object") {
    return `Eurostat answered with a notice instead of data: ${excerpt(warning.label) || "no text given"}. Nothing was read; the next run asks again`;
  }
  return null;
}

/**
 * Checks shared by the two Eurostat jobs: the body is a JSON-stat dataset, and it is the
 * dataset the source record's endpoint names (the last part of the address).
 */
export function assertEurostatDataset(body, src) {
  const message = eurostatMessage(body);
  if (message) throw new Error(message);
  if (!body || body.class !== "dataset" || !Array.isArray(body.id) || !Array.isArray(body.size) || !body.dimension || !body.value || typeof body.value !== "object") {
    throw new Error(`response is not a JSON-stat dataset (it starts: ${excerpt(JSON.stringify(body), 120)})`);
  }
  if (body.id.length !== body.size.length) throw new Error(`response lists ${body.id.length} dimensions but ${body.size.length} sizes`);
  const expected = String(src.endpoint ?? "").split("/").pop().toUpperCase();
  const got = body.extension?.id;
  if (got !== undefined && String(got).toUpperCase() !== expected) {
    throw new Error(`asked for dataset ${expected}, response says it is ${got}`);
  }
}

/** A cell's flag from the JSON-stat `status` map (for example "p", provisional), or "". */
export function cellFlag(body, position) {
  const flag = body.status && typeof body.status === "object" ? body.status[String(position)] : undefined;
  return typeof flag === "string" && flag ? flag : "";
}
