// Fetch job: Eurostat price level indices (Statistics API, dataset prc_ppp_ind_1, no key).
//
// Built and tested against a real response recorded on 2026-12-25
// (../fixtures/eurostat-price-levels.response.json). The countries to read, the dimensions the
// request pins to one code, and the parameter each country feeds are set in
// data/sources/eurostat.price-level-indices.yaml under job_config, not here.
//
// Until 2026-12-25 this job read the earlier dataset, prc_ppp_ind (household spending on the
// COICOP 1999 classification, last updated 2025-07-10). Its recording is kept as
// ../fixtures/eurostat-price-levels.prc_ppp_ind.response.json and still parses with the
// earlier job_config, which the test shows.
//
// The response is JSON-stat 2.0: one flat `value` map indexed by position, where the position
// of a cell is worked out from the order and size of the dimensions listed in `id` and `size`.
//
// A job only reads and proposes. It never writes a file.

import { assertEurostatDataset, cellFlag, readJson } from "./shared.mjs";

export const source = "eurostat.price-level-indices";

/** The dimensions the request pins to one code each: { indic_ppp: "PLI_EU27_2020", ... }. */
const filtersOf = (cfg) => {
  const filters = cfg.filters;
  if (!filters || typeof filters !== "object" || !Object.keys(filters).length) {
    throw new Error("job_config.filters is missing: it must name each dimension to pin and its code");
  }
  return Object.entries(filters);
};

export function requestUrl(src) {
  const cfg = src.job_config ?? {};
  const pinned = filtersOf(cfg).map(([name, code]) => `${name}=${code}`).join("&");
  const geos = (cfg.geos ?? []).map((g) => `geo=${g.geo}`).join("&");
  return `${src.endpoint}?format=JSON&${pinned}&${geos}&sinceTimePeriod=${cfg.since_year}`;
}

export function parse(body, src, { url, retrieved }) {
  const cfg = src.job_config ?? {};
  assertEurostatDataset(body, src);
  const dim = (name) => {
    const at = body.id.indexOf(name);
    if (at === -1) throw new Error(`response has no "${name}" dimension (it has: ${body.id.join(", ")})`);
    return { at, index: body.dimension[name]?.category?.index ?? {} };
  };
  const geo = dim("geo");
  const time = dim("time");
  // The request pins every other dimension to one code. If the response holds another code,
  // or more than one, the question asked is not the question answered: stop.
  const filters = filtersOf(cfg);
  for (const [name, expected] of filters) {
    const codes = Object.keys(dim(name).index);
    if (codes.length !== 1 || codes[0] !== expected) throw new Error(`expected ${name}=${expected}, response has ${codes.join(", ") || "none"}`);
  }
  body.id.forEach((name, i) => {
    if (!["geo", "time"].includes(name) && body.size[i] !== 1) throw new Error(`dimension "${name}" has ${body.size[i]} values; expected 1`);
  });
  // Row-major position: each dimension's stride is the product of the sizes after it.
  const stride = body.size.map((_, i) => body.size.slice(i + 1).reduce((a, b) => a * b, 1));
  const what = filters.map(([, code]) => code).join(", ");

  const proposals = [];
  const missing = [];
  for (const g of cfg.geos ?? []) {
    const gi = geo.index[g.geo];
    if (gi === undefined) { missing.push(g.geo); continue; }
    let any = false;
    for (const [year, ti] of Object.entries(time.index)) {
      const position = gi * stride[geo.at] + ti * stride[time.at];
      const value = body.value[String(position)];
      if (value === undefined || value === null) continue; // Eurostat omits cells with no data
      if (typeof value !== "number" || !/^\d{4}$/.test(year)) throw new Error(`unreadable cell for ${g.geo} ${year}: ${JSON.stringify(value)}`);
      any = true;
      const flag = cellFlag(body, position);
      proposals.push({
        paramId: g.param,
        effective: `${year}-01-01`,
        value,
        evidence: { url, retrieved, excerpt: `${body.dimension.geo.category.label?.[g.geo] ?? g.geo} ${year}: ${value} (${what}; dataset ${body.extension?.id ?? "unnamed"} updated ${body.updated}${flag ? `; Eurostat flag "${flag}"` : ""})` },
      });
    }
    if (!any) missing.push(g.geo);
  }
  if (missing.length) throw new Error(`no values returned for: ${missing.join(", ")}`);
  return proposals;
}

export async function fetchLatest({ fetch, source: src, today }) {
  const url = requestUrl(src);
  const res = await fetch(url, { headers: { accept: "application/json" } });
  return parse(await readJson(res, src.endpoint), src, { url, retrieved: today });
}
