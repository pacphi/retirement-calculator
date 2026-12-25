import { useId, useState } from "react";
import { Info } from "lucide-react";
import { C, FONTS, tint } from "../theme.js";
import {
  BASE_YEAR, DATA_RELEASED, DATA_VERSION, TRUST_HELP, TRUST_WORDS, assumptionsList, hasParam, provenance, sourcesFor, staleSummary,
} from "../../data/registry.js";
import { fmtDate, fmtValue } from "./format.js";
import { currentDateISO } from "./today.js";
import { planParamIds } from "./planParams.js";

export { planParamIds, placeProfileId, placeResidenceTaxId, stateTaxId, pensionParamIds, returnPresetId, ltcIsPlaceholder } from "./planParams.js";
export { fmtDate } from "./format.js";
export { buildPlannerNotes } from "./plannerNotes.js";
export { TAXABLE_ACCOUNT_NOTE, LongTermCareFacts, longTermCareFactsText } from "./facts.jsx";
export { currentDateISO } from "./today.js";

/** One plain sentence: which data the numbers on screen come from. */
export const dataAsOfText = () =>
  `Data version ${DATA_VERSION} · ${BASE_YEAR} rules · released ${fmtDate(DATA_RELEASED)}`;

/**
 * "Data as of" line for the header, footer and printed report.
 * @param {{ tone?: "page"|"header", style?: object }} props
 */
export function DataAsOf({ tone = "page", style }) {
  return (
    <span data-testid="data-as-of" style={{ color: tone === "header" ? "var(--header-mut)" : C.mut, ...style }}>
      {dataAsOfText()}
    </span>
  );
}

const BADGE_COLOR = { estimate: C.brassDeep, assumption: C.brassDeep, placeholder: C.clay };

/**
 * A small label next to a number that is a judgment call: "Estimate", "Our assumption" or
 * "Placeholder". Renders nothing for a number set by law, an official figure or a plan rule.
 * @param {{ id: string, as?: "estimate"|"assumption"|"placeholder", style?: object }} props
 *   id = a parameter id in the registry
 */
export function TrustBadge({ id, as, style }) {
  if (!id || !hasParam(id)) return null;
  const base = provenance(id);
  // `as` marks one figure inside a parameter as weaker than the parameter as a whole, for
  // example a placeholder long-term-care cost inside an estimated cost basket.
  const confidence = as ?? base.confidence;
  const p = as ? { soft: true, trust: TRUST_WORDS[as] ?? as, trustHelp: TRUST_HELP[as] ?? "" } : base;
  if (!p.soft) return null;
  const color = BADGE_COLOR[confidence] ?? C.brassDeep;
  return (
    <span
      title={p.trustHelp}
      aria-label={`${p.trust}. ${p.trustHelp}`}
      style={{
        display: "inline-block", marginLeft: 6, padding: "1px 7px", borderRadius: 999, fontSize: 10.5, fontWeight: 700,
        letterSpacing: 0.2, lineHeight: 1.6, whiteSpace: "nowrap", verticalAlign: "1px", fontFamily: FONTS.body,
        color, background: tint(color, 12), border: `1px solid ${tint(color, 35)}`, ...style,
      }}
    >
      {p.trust}
    </span>
  );
}

function ProvenanceCard({ id }) {
  const p = provenance(id);
  const value = fmtValue(p.value, p.unit);
  const row = { display: "grid", gridTemplateColumns: "minmax(92px, 30%) 1fr", gap: "2px 10px", margin: 0 };
  const dt = { color: C.mut, fontWeight: 600 };
  const dd = { margin: 0, color: C.inkSoft, minWidth: 0, overflowWrap: "anywhere" };
  return (
    <div style={{ padding: "8px 0", borderTop: `1px solid ${C.line}` }}>
      <div style={{ fontWeight: 700, color: C.ink, marginBottom: 4 }}>
        {p.label}{value ? `: ${value}` : ""}
      </div>
      <dl style={row}>
        <dt style={dt}>How sure</dt>
        <dd style={dd}><b style={{ color: C.ink }}>{p.trust}.</b> {p.trustHelp}</dd>
        <dt style={dt}>From</dt>
        <dd style={dd}>
          {p.source
            ? <a href={p.source.url} target="_blank" rel="noreferrer" style={{ color: C.brassDeep, fontWeight: 700 }}>{p.source.publisher}: {p.source.title}</a>
            : "No outside source."}
        </dd>
        {p.rationale && (<>
          <dt style={dt}>Why this value</dt>
          <dd style={dd}>{p.rationale}</dd>
        </>)}
        <dt style={dt}>In effect since</dt>
        <dd style={dd}>{fmtDate(p.effective)}</dd>
        <dt style={dt}>Last checked</dt>
        <dd style={dd}>{p.lastVerified ? fmtDate(p.lastVerified) : "Not yet checked against the source"}</dd>
        <dt style={dt}>Check again by</dt>
        <dd style={dd}>{fmtDate(p.reviewBy)}</dd>
        {p.notes && (<>
          <dt style={dt}>Good to know</dt>
          <dd style={dd}>{p.notes}</dd>
        </>)}
      </dl>
    </div>
  );
}

/**
 * "Where this number comes from": a small button that opens a panel with the label, trust
 * level, publisher link, effective date, last-checked date and review date of one or more
 * registry parameters. Unknown ids are ignored; with no known id it renders nothing.
 *
 * @param {{ ids: string|string[], label?: string, tone?: "page"|"header", style?: object }} props
 */
export function WhereFrom({ ids, label = "Where this number comes from", tone = "page", style }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const known = (Array.isArray(ids) ? ids : [ids]).filter((id) => id && hasParam(id));
  if (known.length === 0) return null;
  const linkColor = tone === "header" ? "var(--header-accent)" : C.brassDeep;
  return (
    <div style={{ fontSize: 11.5, lineHeight: 1.5, ...style }}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((o) => !o)}
        style={{
          display: "inline-flex", alignItems: "center", gap: 5, padding: 0, border: 0, background: "none", cursor: "pointer",
          fontFamily: FONTS.body, fontSize: 11.5, fontWeight: 600, color: linkColor,
          textDecoration: "underline", textDecorationStyle: "dotted", textUnderlineOffset: 3,
        }}
      >
        <Info size={12} strokeWidth={2} aria-hidden="true" />
        {label}
      </button>
      {open && (
        <div
          id={panelId}
          role="region"
          aria-label={label}
          style={{ marginTop: 6, padding: "2px 12px 8px", borderRadius: 10, background: C.panel, border: `1px solid ${C.line}`, color: C.inkSoft, maxWidth: "70ch", textAlign: "left" }}
        >
          {known.map((id) => <ProvenanceCard key={id} id={id} />)}
        </div>
      )}
    </div>
  );
}

/**
 * A calm notice shown when laws or official figures the tool uses are past their review
 * date. It never changes a result; it tells the reader the data may be behind.
 *
 * @param {{ today?: string, onShowSources?: () => void }} props today = YYYY-MM-DD (tests pass it in)
 */
export function StaleBanner({ today = currentDateISO(), onShowSources }) {
  const { count, oldestReviewBy } = staleSummary(today);
  if (count === 0) return null;
  const many = count !== 1;
  return (
    <div
      role="status"
      style={{
        display: "flex", gap: 10, alignItems: "flex-start", flexWrap: "wrap", marginBottom: 16, padding: "10px 14px",
        borderRadius: 12, fontSize: 12.5, lineHeight: 1.55, color: C.inkSoft,
        background: tint(C.brass, 10), border: `1px solid ${tint(C.brass, 40)}`,
      }}
    >
      <span style={{ flex: "1 1 320px", minWidth: 0 }}>
        <b style={{ color: C.ink }}>{count} {many ? "numbers are" : "number is"} due for a check.</b>{" "}
        {many ? "They are" : "It is"} set by law or published by a government office, and {many ? "they were" : "it was"} due to be
        looked at again by {fmtDate(oldestReviewBy)}{many ? " or later" : ""}. Your results still use the last checked
        {many ? " values" : " value"}. Newer rules may be out.
      </span>
      {onShowSources && (
        <button
          type="button"
          onClick={onShowSources}
          style={{ flexShrink: 0, padding: "5px 11px", borderRadius: 8, cursor: "pointer", fontFamily: FONTS.body, fontSize: 12, fontWeight: 700, color: C.ink, background: C.panel, border: `1px solid ${C.line}` }}
        >
          See where the numbers come from
        </button>
      )}
    </div>
  );
}

const panel = { background: C.panel, border: `1px solid ${C.line}`, borderRadius: 14, padding: "14px 18px", marginTop: 16 };
const h3 = { margin: "0 0 8px", fontFamily: FONTS.serif, fontWeight: 500, fontSize: 18, color: C.ink };

/**
 * "Sources and assumptions" for the report: every source this plan touches, the judgment
 * calls in play with the reason for each, any wording a publisher requires, and the data
 * version. Built from the registry, so it cannot drift from the numbers.
 *
 * @param {{ s: object, today?: string }} props s = plan state
 */
export function SourcesAndAssumptions({ s, today = currentDateISO() }) {
  const ids = planParamIds(s);
  const sources = sourcesFor(ids);
  const soft = assumptionsList(ids);
  const attributions = sources.filter((x) => x.attribution);
  const stale = staleSummary(today);
  const staleInPlan = stale.ids.filter((id) => ids.includes(id)).length;
  return (
    <>
      <div style={panel}>
        <h3 style={h3}>Sources</h3>
        <p style={{ margin: "0 0 10px", fontSize: 12.5, color: C.slate, lineHeight: 1.5 }}>
          These are the public sources behind the rules your plan uses. Open any of them to check a number yourself.
          &ldquo;Checked&rdquo; means someone compared the tool&rsquo;s numbers with that page on the date shown.
        </p>
        <ul aria-label="Sources used by this plan" style={{ margin: 0, padding: 0, listStyle: "none", fontSize: 12.5, lineHeight: 1.5 }}>
          {sources.map((src) => (
            <li key={src.id} style={{ padding: "5px 0", borderTop: `1px solid ${C.line}` }}>
              <a href={src.url} target="_blank" rel="noreferrer" style={{ color: C.brassDeep, fontWeight: 700 }}>{src.publisher}: {src.name}</a>
              <span style={{ color: C.mut }}>
                {" · "}{src.status === "verified" && src.checked ? `checked ${fmtDate(src.checked)}` : "link on file, not re-checked yet"}
              </span>
            </li>
          ))}
        </ul>
        {staleInPlan > 0 && (
          <p style={{ margin: "10px 0 0", fontSize: 12, color: C.slate, lineHeight: 1.5 }}>
            {staleInPlan} of the legal or official numbers in this plan {staleInPlan === 1 ? "is" : "are"} past {staleInPlan === 1 ? "its" : "their"} review date.
          </p>
        )}
      </div>

      <div style={panel}>
        <h3 style={h3}>Assumptions and estimates in this plan</h3>
        <p style={{ margin: "0 0 10px", fontSize: 12.5, color: C.slate, lineHeight: 1.5 }}>
          These numbers are not facts. An assumption is a choice this tool makes. An estimate is a rough figure. Each one says why it has
          the value it has.
        </p>
        <ul aria-label="Assumptions and estimates used by this plan" style={{ margin: 0, padding: 0, listStyle: "none", fontSize: 12.5, lineHeight: 1.5 }}>
          {soft.map((a) => (
            <li key={a.id} style={{ padding: "6px 0", borderTop: `1px solid ${C.line}` }}>
              <b style={{ color: C.ink }}>{a.label}</b><TrustBadge id={a.id} />
              <div style={{ color: C.inkSoft }}>{a.rationale}</div>
              {a.notes && <div style={{ color: C.mut }}>{a.notes}</div>}
            </li>
          ))}
        </ul>
      </div>

      {attributions.length > 0 && (
        <div style={panel}>
          <h3 style={h3}>Required notices</h3>
          <ul aria-label="Notices required by data publishers" style={{ margin: 0, paddingLeft: 18, fontSize: 12.5, lineHeight: 1.5, color: C.inkSoft }}>
            {attributions.map((x) => <li key={x.id}><b style={{ color: C.ink }}>{x.publisher}:</b> {x.attribution}</li>)}
          </ul>
        </div>
      )}

      <p style={{ fontSize: 11.5, color: C.mut, lineHeight: 1.5, marginTop: 12 }}>
        <DataAsOf />. A saved or printed copy of this report was made with this data version. Newer data can change the results.
      </p>
    </>
  );
}
