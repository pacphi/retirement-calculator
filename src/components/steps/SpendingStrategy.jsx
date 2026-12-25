import { C } from "../theme.js";
import { Field, NumberInput, Segmented, Section } from "../atoms/index.jsx";
import { SOURCES, GUARDRAIL_DEFAULTS, TAX_YEAR, SMILE_DEFAULTS } from "../../retirementData.js";
import { TrustBadge } from "../provenance/index.jsx";

/**
 * Step eight — Retirement spending strategy — smile curve shape selector + lifestyle steps
 * + opt-in simple guardrails (Wave 3 Task 6): one band and one step size, loosely after
 * Guyton and Klinger. It is NOT the published Guyton-Klinger method, so the UI does not call it that.
 *
 * Exposes three modes via a Segmented control:
 *   "flat"   — constant real spending (default; smile multiplier = 1)
 *   "smile"  — spending that eases with age (default parameters). A straight-line stand-in for
 *              the research on the "retirement spending smile", not the published equation.
 *   "custom" — user-set earlyDecline rate and upturnAge
 *
 * Spending strategy (opt-in):
 *   "fixed"      — deterministic fixed need (default; no guardrail multiplier)
 *   "guardrails" — simple bands; multiplier trims/raises discretionary only
 *
 * Also renders the C2 lifestyle step-change rows (permanent real-dollar deltas).
 *
 * @param {{ s: object, set: function, setProp: function,
 *            addLifestyleStep: function, removeLifestyleStep: function,
 *            setLifestyleStep: function }} props
 */
export function SpendingStrategy({ s, set, setProp, addLifestyleStep, removeLifestyleStep, setLifestyleStep }) {
  const shape = s.spendingShape ?? { mode: "flat" };
  const strategy = s.spendingStrategy ?? "fixed";
  const guardrails = s.guardrails ?? GUARDRAIL_DEFAULTS;

  return (
    <Section eyebrow="Step eight" title="Retirement spending">
      {/* Task 6: simple guardrail strategy toggle */}
      <Field label="Spending strategy" hint="Simple guardrails cut everyday spending a little when savings run low, and raise it when savings run ahead.">
        <Segmented
          aria-label="Spending strategy"
          value={strategy}
          onChange={(v) => set((prev) => ({ ...prev, spendingStrategy: v }))}
          options={[
            { value: "fixed",      label: "Fixed need" },
            { value: "guardrails", label: "Simple guardrails" },
          ]}
        />
      </Field>

      {strategy === "guardrails" && (
        <>
          <div className="rc-inputs">
            <Field label="Upper guardrail %" hint="Cut spending when withdrawal rate exceeds SWR × (1 + upper%)">
              <NumberInput
                value={guardrails.upperPct ?? GUARDRAIL_DEFAULTS.upperPct}
                onChange={(v) => set((prev) => ({ ...prev, guardrails: { ...(prev.guardrails ?? GUARDRAIL_DEFAULTS), upperPct: Number(v) || 0 } }))}
                step={1} min={1} max={50} suffix="%"
              />
            </Field>
            <Field label="Lower guardrail %" hint="Raise spending when withdrawal rate falls below SWR × (1 − lower%)">
              <NumberInput
                value={guardrails.lowerPct ?? GUARDRAIL_DEFAULTS.lowerPct}
                onChange={(v) => set((prev) => ({ ...prev, guardrails: { ...(prev.guardrails ?? GUARDRAIL_DEFAULTS), lowerPct: Number(v) || 0 } }))}
                step={1} min={1} max={50} suffix="%"
              />
            </Field>
            <Field label="Spending cut %" hint="Reduce discretionary spending by this % when the upper band is breached">
              <NumberInput
                value={guardrails.cutPct ?? GUARDRAIL_DEFAULTS.cutPct}
                onChange={(v) => set((prev) => ({ ...prev, guardrails: { ...(prev.guardrails ?? GUARDRAIL_DEFAULTS), cutPct: Number(v) || 0 } }))}
                step={1} min={1} max={30} suffix="%"
              />
            </Field>
            <Field label="Spending raise %" hint="Increase discretionary spending by this % when the lower band is breached">
              <NumberInput
                value={guardrails.raisePct ?? GUARDRAIL_DEFAULTS.raisePct}
                onChange={(v) => set((prev) => ({ ...prev, guardrails: { ...(prev.guardrails ?? GUARDRAIL_DEFAULTS), raisePct: Number(v) || 0 } }))}
                step={1} min={1} max={30} suffix="%"
              />
            </Field>
          </div>
          <p style={{ fontSize: 11.5, color: C.slate, lineHeight: 1.5, margin: "0 0 10px" }}>
            These are simple guardrails: one band and one step size.<TrustBadge id="model.guardrails" /> They are a
            simpler rule than the published Guyton-Klinger method, which has more steps. Only everyday
            spending moves; housing and health care are never trimmed. Background reading:{" "}
            <a href={SOURCES.kitcesGuardrails} target="_blank" rel="noreferrer" style={{ color: C.brassDeep }}>
              Kitces
            </a>
            {" / "}
            <a href={SOURCES.morningstarGuardrails} target="_blank" rel="noreferrer" style={{ color: C.brassDeep }}>
              Morningstar
            </a>
            .
          </p>
        </>
      )}

      <Field label="Spending shape">
        <Segmented
          value={shape.mode}
          onChange={setProp("spendingShape", "mode")}
          options={[
            { value: "flat",   label: "Flat" },
            { value: "smile",  label: "Eases with age" },
            { value: "custom", label: "Custom" },
          ]}
        />
      </Field>

      {shape.mode === "smile" && (
        <p style={{ fontSize: 11.5, color: C.slate, lineHeight: 1.5, margin: "0 0 10px" }}>
          Spending that eases with age: everyday spending (not housing or health care) drops
          about {+(SMILE_DEFAULTS.earlyDecline * 100).toFixed(1)}% a year, never below {Math.round(SMILE_DEFAULTS.floor * 100)}% of where it started,
          then creeps back up from age {SMILE_DEFAULTS.upturnAge}.<TrustBadge id="model.spending.smile" /> This is a simple
          stand-in for research on how retirees spend. It is not the published formula. Background reading:{" "}
          <a href={SOURCES.smileRR} target="_blank" rel="noreferrer" style={{ color: C.brassDeep }}>
            Retirement Researcher
          </a>
          .
        </p>
      )}

      {shape.mode === "custom" && (
        <>
          <div className="rc-inputs">
            <Field label="Early real decline (%/yr)" hint="Real spending drop per year in retirement (e.g. 1 = 1%/yr)">
              <NumberInput
                value={shape.earlyDecline != null ? Math.round(shape.earlyDecline * 1000) / 10 : 1}
                onChange={(v) => setProp("spendingShape", "earlyDecline")((Number(v) || 0) / 100)}
                step={0.1}
                min={0}
                max={5}
                suffix="%"
              />
            </Field>
            <Field label="Late-life upturn age" hint="Age at which spending begins to drift back up">
              <NumberInput
                value={shape.upturnAge ?? 85}
                onChange={(v) => setProp("spendingShape", "upturnAge")(Number(v) || 85)}
                step={1}
                min={65}
                max={100}
              />
            </Field>
          </div>
          <p style={{ fontSize: 11.5, color: C.slate, lineHeight: 1.5, margin: "0 0 10px" }}>
            Real spending scales the non-housing base only; healthcare is added on top.{" "}
            Background reading:{" "}
            <a href={SOURCES.smileRR} target="_blank" rel="noreferrer" style={{ color: C.brassDeep }}>
              Retirement Researcher
            </a>
            .
          </p>
        </>
      )}

      {/* C2 lifestyle step-change rows */}
      {(s.lifestyleSteps || []).map((st, idx) => (
        <div key={st.id} style={{ border: `1px solid ${C.line}`, borderRadius: 9, padding: "10px 12px 12px", marginBottom: 10, background: C.panel }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
            <span style={{ fontSize: 12.5, fontWeight: 600, color: C.ink }}>Lifestyle change {idx + 1}</span>
            <button type="button" aria-label={`Remove lifestyle change ${idx + 1}`} onClick={() => removeLifestyleStep(idx)}
              style={{ border: "none", background: "none", color: C.clay, fontSize: 22, cursor: "pointer", lineHeight: 1, padding: "0 2px" }}>×</button>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, alignItems: "end" }}>
            <div>
              <div style={{ fontSize: 10.5, letterSpacing: .5, textTransform: "uppercase", color: C.slate, fontWeight: 700, marginBottom: 4 }}>From year</div>
              <NumberInput
                value={st.fromYear}
                aria-label="lifestyle change year"
                onChange={setLifestyleStep(idx, "fromYear")}
                step={1}
                min={TAX_YEAR}
              />
            </div>
            <div>
              <div style={{ fontSize: 10.5, letterSpacing: .5, textTransform: "uppercase", color: C.slate, fontWeight: 700, marginBottom: 4 }}>Annual delta</div>
              <NumberInput
                value={st.deltaAnnual}
                aria-label="lifestyle change amount"
                onChange={setLifestyleStep(idx, "deltaAnnual")}
                prefix="$"
                step={1000}
              />
            </div>
          </div>
        </div>
      ))}
      <button type="button" aria-label="Add a lifestyle change" onClick={addLifestyleStep}
        style={{ marginTop: 4, padding: "6px 12px", fontSize: 12.5, fontWeight: 600, cursor: "pointer", background: "none", color: C.viridian, border: `1px solid ${C.viridian}`, borderRadius: 6 }}>
        + Add a lifestyle change
      </button>
    </Section>
  );
}
