import { hasParam, param, paramMeta } from "../../data/registry.js";
import { C } from "../theme.js";

/**
 * The one place that says how the model treats the regular (taxable) investment account.
 * Shown in the report and repeated in the README (src/data/readme.test.js keeps them in step).
 */
export const TAXABLE_ACCOUNT_NOTE =
  "Money taken from a regular (taxable) investment account: the growth part is taxed as a long-term capital gain at the federal 0%, 15% and 20% rates. Not counted: yearly tax on its dividends and interest, the 3.8% investment-income surtax, and state or foreign tax on the gain.";

const usd = (x) => `$${Math.round(x).toLocaleString("en-US")}`;

/**
 * Long-term care facts in plain words, built from the registry (HHS ASPE figures).
 * Returns null when the data is missing, so no figure is ever typed in by hand.
 */
export function longTermCareFactsText() {
  const ids = ["us.health.ltc.share_needing_care", "us.health.ltc.share_using_paid_care", "us.health.ltc.avg_years_of_need", "us.health.ltc.avg_lifetime_cost", "us.health.ltc.family_paid_share"];
  if (!ids.every(hasParam)) return null;
  const [need, paid, years, cost, family] = ids.map((id) => param(id));
  return `About ${Math.round(need * 100)} in 100 people turning 65 will need serious help with daily living at some point, and about ${Math.round(paid * 100)} in 100 will use paid care. The need lasts about ${Math.round(years)} years on average. The average lifetime cost is about ${usd(cost)} in 2020 dollars, and families pay about ${Math.round(family * 100)}% of it themselves.`;
}

/** The long-term care facts with a link to the source. Renders nothing when the data is missing. */
export function LongTermCareFacts({ style }) {
  const text = longTermCareFactsText();
  if (!text) return null;
  const src = paramMeta("us.health.ltc.share_needing_care").source;
  return (
    <span style={style}>
      {text}{" "}
      <a href={src.url} target="_blank" rel="noreferrer" style={{ color: C.brassDeep, fontWeight: 600 }}>Source: {src.publisher}</a>
    </span>
  );
}
