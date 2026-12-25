// Fetch job: Eurostat price level indices (Statistics API, dataset prc_ppp_ind, no key).
//
// Built and tested against a real response recorded on 2026-12-25
// (../fixtures/eurostat-price-levels.response.json). The countries to read, the indicator
// codes and the parameter each country feeds are set in
// data/sources/eurostat.price-level-indices.yaml under job_config, not here.
//
// The response is JSON-stat 2.0: one flat `value` map indexed by position, where the position
// of a cell is worked out from the order and size of the dimensions listed in `id` and `size`.
//
// A job only reads and proposes. It never writes a file.

export const source = "eurostat.price-level-indices";

export function requestUrl(src) {
  const cfg = src.job_config ?? {};
  const geos = (cfg.geos ?? []).map((g) => `geo=${g.geo}`).join("&");
  return `${src.endpoint}?format=JSON&na_item=${cfg.na_item}&ppp_cat=${cfg.ppp_cat}&${geos}&sinceTimePeriod=${cfg.since_year}`;
}

export function parse(body, src, { url, retrieved }) {
  const cfg = src.job_config ?? {};
  if (!body || body.class !== "dataset" || !Array.isArray(body.id) || !Array.isArray(body.size) || !body.dimension || !body.value) {
    throw new Error("response is not a JSON-stat dataset");
  }
  const dim = (name) => {
    const at = body.id.indexOf(name);
    if (at === -1) throw new Error(`response has no "${name}" dimension`);
    return { at, index: body.dimension[name]?.category?.index ?? {} };
  };
  const geo = dim("geo");
  const time = dim("time");
  // The request pins every other dimension to one code. If the response holds more than one,
  // the question asked is not the question answered: stop.
  for (const [name, expected] of [["na_item", cfg.na_item], ["ppp_cat", cfg.ppp_cat]]) {
    const codes = Object.keys(dim(name).index);
    if (codes.length !== 1 || codes[0] !== expected) throw new Error(`expected ${name}=${expected}, response has ${codes.join(", ") || "none"}`);
  }
  body.id.forEach((name, i) => {
    if (!["geo", "time"].includes(name) && body.size[i] !== 1) throw new Error(`dimension "${name}" has ${body.size[i]} values; expected 1`);
  });
  // Row-major position: each dimension's stride is the product of the sizes after it.
  const stride = body.size.map((_, i) => body.size.slice(i + 1).reduce((a, b) => a * b, 1));

  const proposals = [];
  const missing = [];
  for (const g of cfg.geos ?? []) {
    const gi = geo.index[g.geo];
    if (gi === undefined) { missing.push(g.geo); continue; }
    let any = false;
    for (const [year, ti] of Object.entries(time.index)) {
      const value = body.value[String(gi * stride[geo.at] + ti * stride[time.at])];
      if (value === undefined || value === null) continue; // Eurostat omits cells with no data
      if (typeof value !== "number" || !/^\d{4}$/.test(year)) throw new Error(`unreadable cell for ${g.geo} ${year}: ${JSON.stringify(value)}`);
      any = true;
      proposals.push({
        paramId: g.param,
        effective: `${year}-01-01`,
        value,
        evidence: { url, retrieved, excerpt: `${body.dimension.geo.category.label?.[g.geo] ?? g.geo} ${year}: ${value} (${cfg.na_item}, ${cfg.ppp_cat}; dataset updated ${body.updated})` },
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
  if (!res.ok) throw new Error(`HTTP ${res.status} from ${src.endpoint}`);
  return parse(await res.json(), src, { url, retrieved: today });
}
