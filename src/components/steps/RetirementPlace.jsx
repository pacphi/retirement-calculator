import { C } from "../theme.js";
import { Field, NumberInput, Section } from "../atoms/index.jsx";
import { US_STATE_TAX, US_STATES_WITHOUT_PROFILE, TAX_YEAR } from "../../retirementData.js";
import { TrustBadge, WhereFrom, stateTaxId } from "../provenance/index.jsx";
import { modelCreditLine, retireStateLines } from "../stateTaxText.js";

/**
 * Step six — Where you'll retire & local taxes.
 *
 * Retirement-state jurisdiction + manual stateRate override for power users.
 *
 * Sets `relocationYear` (the year the household moves to the retirement
 * jurisdiction), `stateCode` (US_STATE_TAX key or "" for the retirement
 * state), and optionally `stateRate` (explicit override that bypasses both
 * location addlTaxRate and the typed profile).
 *
 * Accessible labels: "Retirement state", "Relocation year", "State rate override"
 *
 * @param {{ s: object, set: function }} props
 */
export function RetirementPlace({ s, set }) {
  const profile = s.stateCode ? US_STATE_TAX[s.stateCode] : null;

  // Plain-language summary of the selected state's income tax (see stateTaxText.js). For a
  // state filled from the tax model the lines quote the model's example households.
  const noteLines = retireStateLines(profile);
  const credit = modelCreditLine(profile);
  const missing = Object.values(US_STATES_WITHOUT_PROFILE).map((m) => m.name);
  // Manual override is active when stateRate is not null/empty.
  const overrideActive = s.stateRate != null && s.stateRate !== "";

  const selectStyle = {
    width: "100%", boxSizing: "border-box", padding: "9px 11px",
    border: `1px solid ${C.line}`, borderRadius: 8, fontSize: 15,
    fontFamily: "'Inter', sans-serif", fontWeight: 600, color: C.ink,
    background: C.panel, outline: "none", cursor: "pointer",
  };

  return (
    <Section eyebrow="Step six" title="Where you'll retire & local taxes">
      <Field
        label="Relocation year"
        hint="The calendar year you move to your retirement jurisdiction. Work-state tax applies before this year; retirement-state tax applies from this year on."
      >
        <NumberInput
          aria-label="Relocation year"
          value={s.relocationYear ?? 2046}
          onChange={set("relocationYear")}
          min={TAX_YEAR}
          max={2070}
          step={1}
        />
      </Field>

      <div
        role="note"
        style={{
          fontSize: 11.5, color: C.mut, lineHeight: 1.5, marginBottom: 14,
          padding: "7px 10px", background: "var(--track)", borderRadius: 8,
        }}
      >
        This is when the tax and cost basis switches to your retirement jurisdiction.
        The transition year is simplified — see disclaimer. Real residency turns on the
        183-day rule and is professional territory; once you have moved, the federal{" "}
        <a
          href="https://www.law.cornell.edu/uscode/text/4/114"
          target="_blank"
          rel="noreferrer"
          style={{ color: C.brassDeep, fontWeight: 700 }}
        >
          Pension Source Tax Act
        </a>{" "}
        bars your former work state from taxing your retirement income.
      </div>

      <Field
        label="Retirement state"
        hint={`Pick the US state you will retire in. Leave blank to use the rate for a place outside the US.${missing.length ? ` Not offered yet, because their figures have not been confirmed: ${missing.join(", ")}.` : ""}`}
      >
        <select
          aria-label="Retirement state"
          value={s.stateCode ?? ""}
          onChange={(e) => set("stateCode")(e.target.value || null)}
          style={selectStyle}
        >
          <option value="">— International / use location rate —</option>
          {Object.entries(US_STATE_TAX)
            .sort((a, b) => a[1].name.localeCompare(b[1].name))
            .map(([code, p]) => (
              <option key={code} value={code}>{p.name}</option>
            ))}
        </select>
      </Field>

      {noteLines.length > 0 && (
        <div
          role="note"
          aria-label="State income tax for the state you picked"
          style={{
            fontSize: 12.5, color: C.inkSoft, lineHeight: 1.5, marginBottom: 14,
            padding: "8px 10px", background: "var(--surface-2)", borderRadius: 8,
          }}
        >
          {noteLines.map((line, k) => (
            <div key={k} style={{ marginTop: k ? 4 : 0 }}>
              {line}{k === 0 && <TrustBadge id={stateTaxId(s.stateCode)} />}
            </div>
          ))}
          {credit && <div style={{ marginTop: 4, color: C.mut }}>{credit}</div>}
          <WhereFrom ids={[stateTaxId(s.stateCode), "us.state.tax_model"]} label="Where the state tax figures come from" style={{ marginTop: 4 }} />
        </div>
      )}

      <Field
        label="State rate override"
        hint="Overrides both the state picker and location rate. Enter 0 to remove the override. Leave blank to use the state picker or location default."
      >
        <NumberInput
          aria-label="State rate override"
          value={s.stateRate ?? ""}
          onChange={(v) => set("stateRate")(v === "" ? null : v)}
          suffix="%"
          min={0}
          max={25}
          step={0.5}
        />
      </Field>

      {overrideActive && (
        <div
          role="note"
          style={{
            fontSize: 11.5, color: C.mut, lineHeight: 1.5, marginBottom: 10,
            padding: "7px 10px", background: "var(--track)", borderRadius: 8,
          }}
        >
          Rate override active — applied as a flat percentage on federal taxable income,
          bypassing the typed state rules. Clear to use the state picker or location default.
        </div>
      )}

      <p style={{ fontSize: 11.5, color: C.mut, lineHeight: 1.5, margin: "0 0 4px" }}>
        Rates are planning-grade effective approximations — state tax varies by county
        and income level. Roth withdrawals are always state-tax-free. Source:{" "}
        <a
          href="https://www.kiplinger.com/retirement/601819/states-that-wont-tax-your-pension"
          target="_blank"
          rel="noreferrer"
          style={{ color: C.brassDeep, fontWeight: 700 }}
        >
          Kiplinger state tax guide
        </a>
        .
      </p>
    </Section>
  );
}
