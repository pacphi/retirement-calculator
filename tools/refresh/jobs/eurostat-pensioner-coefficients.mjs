// Fetch job: Eurostat correction coefficients for pensioners by country
// (Statistics API, dataset prc_colc_nat, Belgium = 100, no key).
//
// Built and tested against a real response recorded on 2026-12-25
// (../fixtures/eurostat-pensioner-coefficients.response.json). The countries, the two series
// (with and without rent) and the parameters they feed are set in
// data/sources/eurostat.pensioner-correction-coefficients.yaml under job_config, not here.
// Each country's `param` is a prefix: the job adds ".total" or ".excl_rent" from job_config.series.
//
// The response is JSON-stat 2.0: one flat `value` map indexed by position, where the position
// of a cell is worked out from the order and size of the dimensions listed in `id` and `size`.
// Periods are half-years ("2026-S2"). The registry dates S1 as 1 January and S2 as 1 July.
//
// A job only reads and proposes. It never writes a file.

export const source = "eurostat.pensioner-correction-coefficients";

export function requestUrl(src) {
  const cfg = src.job_config ?? {};
  const geos = (cfg.geos ?? []).map((g) => `geo=${g.geo}`).join("&");
  return `${src.endpoint}?format=JSON&${geos}&sinceTimePeriod=${cfg.since_year}`;
}

const effectiveDate = (label) => {
  const m = /^(\d{4})-S([12])$/.exec(label);
  if (!m) throw new Error(`unreadable period "${label}"; expected a half-year like 2026-S2`);
  return `${m[1]}-${m[2] === "1" ? "01" : "07"}-01`;
};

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
  const coicop = dim("coicop");
  body.id.forEach((name, i) => {
    if (!["geo", "time", "coicop"].includes(name) && body.size[i] !== 1) throw new Error(`dimension "${name}" has ${body.size[i]} values; expected 1`);
  });
  // The index must be the one this job was built for: Belgium = 100.
  if (!/Belgium = 100/.test(body.label ?? "")) throw new Error(`expected a "Belgium = 100" dataset, response is "${body.label ?? "unlabelled"}"`);
  for (const code of Object.keys(cfg.series ?? {})) {
    if (coicop.index[code] === undefined) throw new Error(`response has no "${code}" series`);
  }
  // Row-major position: each dimension's stride is the product of the sizes after it.
  const stride = body.size.map((_, i) => body.size.slice(i + 1).reduce((a, b) => a * b, 1));

  const proposals = [];
  const missing = [];
  for (const g of cfg.geos ?? []) {
    const gi = geo.index[g.geo];
    if (gi === undefined) { missing.push(g.geo); continue; }
    let any = false;
    for (const [code, suffix] of Object.entries(cfg.series ?? {})) {
      const ci = coicop.index[code];
      for (const [label, ti] of Object.entries(time.index)) {
        const value = body.value[String(ci * stride[coicop.at] + gi * stride[geo.at] + ti * stride[time.at])];
        if (value === undefined || value === null) continue; // Eurostat omits cells with no data
        if (typeof value !== "number") throw new Error(`unreadable cell for ${g.geo} ${label}: ${JSON.stringify(value)}`);
        any = true;
        proposals.push({
          paramId: `${g.param}.${suffix}`,
          effective: effectiveDate(label),
          value,
          evidence: { url, retrieved, excerpt: `${body.dimension.geo.category.label?.[g.geo] ?? g.geo} ${label}: ${value} (${body.dimension.coicop.category.label?.[code] ?? code}; Belgium = 100; dataset updated ${body.updated})` },
        });
      }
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
