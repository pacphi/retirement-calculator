import { DEFAULT_TRAVEL, DEFAULT_LIFE_EVENTS, DEFAULT_LIFE, RETURN_MODEL_DEFAULTS, GUARDRAIL_DEFAULTS, SS_PAYABLE_SHARE, SS_SHORTFALL_YEAR, TAX_YEAR } from "./retirementData.js";
import { GENERIC_COLA_DEFAULT } from "./pensionData.js";

// The built-in SAMPLE household: a couple with two homes who retire abroad. It is the plan the
// app used to open on. The app now opens on the "Example household" (src/profiles/builtin.js);
// this one is kept, unchanged, as the second built-in profile ("Sample: couple retiring abroad")
// and as the baseline every engine golden test is pinned to. Do not change a value here without
// re-baselining those tests (src/defaultPlan.test.js lists each past cause).
//
// Names: DEFAULT_PLAN / makeDefaultPlan are the long-standing names the tests import, so they
// stay. SAMPLE_ABROAD_PLAN / makeSampleAbroadPlan (bottom of this file) are the same thing under
// the name the profile code uses. Every plan field must have a starting value here: the profile
// code treats this object as the list of fields a saved plan may hold.
export const DEFAULT_PLAN = {
  ageA:57, ageB:48, stopA:65, stopB:56, claimA:65, claimB:65, pensionAge:65,
  // targetPct is the NON-housing replacement share; the slider DISPLAYS the total (non-housing
  // + retirement housing). At the default income ($170k) and rent ($3,800/mo = $45.6k/yr), 0.3318
  // makes the displayed total-replacement default 60%.
  incomeA:0, incomeB:170000, savings:670000, contrib:18000, targetPct:0.3318, status:"married",
  ssModeA:"statement", ssModeB:"statement", ssFraA:50424, ssFraB:31592,
  // pensionOn defaults to false — most US households have no employer defined-benefit pension
  // (BLS: only ~16% of private-sector workers do; see docs/research/pension-systems-data.md §1)
  // so a WA-DRS-shaped pension pre-filled and requiring an opt-out misrepresented who this tool
  // is for. pensionType selects the formula when a user opts in: "drs" | "fers" | "calstrs" |
  // "calpers" | "txtrs" | "nystrs" | "ohiostrs" | "military" | "generic". calstrsTier/calpersTier
  // are SEPARATE fields (not shared) since their tier values don't overlap; militaryPlan selects
  // Legacy High-3 vs. BRS.
  pensionOn:false, pensionType:"drs", system:"TRS", plan:3, pYears:22, afc:170000,
  calstrsTier:"2at60", calpersTier:"classic2at55", militaryPlan:"highThree",
  genericPensionMonthly:0, genericCola:GENERIC_COLA_DEFAULT,
  // CalSTRS only: count the 85% purchasing-power payments, which CalSTRS does not guarantee.
  calstrsFloorOn:true,
  // "Does this job pay into Social Security?" per person. null = not answered: the engine
  // starts from the pension plan's flag in the registry (see ssJobCovered).
  ssCoveredA:null, ssCoveredB:null,
  // realReturn is used only when returnPreset is "custom"; swr only when swrMode is "custom".
  // swrMode "auto" takes the research estimate for the plan's length from the registry.
  realReturn:0.05, swr:0.04, swrMode:"auto", tradFrac:0.9, inflation:0.025,
  // null = "not entered": the engine uses the labeled default from the registry
  // (model.fees.yearly_default, model.health.extra_cost_growth, model.tax.taxable_basis_share,
  // model.rmd.pretax_split). See plan.js buildPlanInputs and rmd.js pretaxShareOfA.
  annualFee:null, healthCostGrowth:null, taxableBasisShare:null, pretaxShareA:null,
  // Whether yearly savings keep pace with prices ("prices") or stay the same dollar amount ("flat").
  contribGrowth:"prices",
  ssMode:"trustees", ssHaircut:Math.round(SS_PAYABLE_SHARE * 100), ssCutYear:SS_SHORTFALL_YEAR,
  retireLoc:"Austria", spendBasis:"income", lifestyle:100,
  // Inherited/owned real estate — an editable list of properties in any location. Economics
  // (sale-net, rent yield, carrying cost, local rent) derive from each property's `place` via
  // inheritanceRulesForPlace(). Default: the inherited Klagenfurt (Austria) home is lived in;
  // the Texas home is present but inactive (Skip) so it contributes nothing until included.
  // Dates in this household are counted from the base year (TAX_YEAR + n), like its ages,
  // which are ages today. Written as fixed years they would arrive a year earlier in these
  // people's lives each time the base year rolls, and move every pinned result for a reason
  // that has nothing to do with the rules. Our choice, made at the 2027 roll.
  properties: [
    { id:"prop-klagenfurt", label:"Klagenfurt home", place:"Austria", value:324000, year:TAX_YEAR + 14, strategy:"live", on:true },
    { id:"prop-texas", label:"Texas home", place:"US -- Texas / Florida", value:790000, year:TAX_YEAR + 12, strategy:"rent", on:false },
  ],
  travel: { ...DEFAULT_TRAVEL },
  events: DEFAULT_LIFE_EVENTS.map((e) => ({ ...e })),
  life: { ...DEFAULT_LIFE },
  survivor: { on:false, year:TAX_YEAR + 29, pensionPct:0 },
  ltc: { on:false, startAge:80, years:3, annual:null },
  horizonAge: 95,
  stateRate: null,
  // volatility null = follow the return preset's measured swing.
  returnPreset: "balanced", volatility: null, showStress: false,
  spendingShape: { mode: "flat", earlyDecline: 0.01, upturnAge: 85, lateUpturn: 0.01 },
  lifestyleSteps: [],
  workLoc: "WA", relocationYear: TAX_YEAR + 9, stateCode: null,
  housing: { tenure: "rent", rent: 3800, mortgage: { principal: 0, ratePct: 0, termYears: 0, startYear: TAX_YEAR }, homeValue: 0, insuranceAnnual: 0, maintenancePct: 0.01, relocation: { action: "sell", saleValue: 0 } },
  retireHousing: null,
  contribMode: "simple",
  contribStreams: [],
  employerMatch: { pct: 0, capPct: 0 },
  realRaise: 0,
  // Wave 3 D1: tax-smart withdrawal order (taxable→deferred→roth defers ordinary income).
  withdrawalOrder: ["taxable", "deferred", "roth"],
  // Wave 3 Task 5: return model (opt-in; "blended" default keeps all results unchanged).
  returnModel: { ...RETURN_MODEL_DEFAULTS },
  // bucketSplit is intentionally absent from the default — plan.js derives it from
  // tradFrac when not explicitly set. Once a user adjusts the bucket controls in
  // Saving.jsx, bucketSplit is stored in state and takes precedence over tradFrac.
  // Wave 3 Task 6: spending strategy (opt-in; "fixed" default keeps all results unchanged).
  spendingStrategy: "fixed",
  guardrails: { ...GUARDRAIL_DEFAULTS },
  // Investment recommendations feature: risk tolerance drives which curated
  // funds are shown; accreditedInvestor is a self-attestation that unlocks
  // accreditedOnly funds; investmentAccounts is the editable account list
  // used for the per-account allocation breakdown.
  riskTolerance: "moderate",
  accreditedInvestor: false,
  investmentAccounts: [],
  // Off by default: the report shows only your actual phase (derived from ages). On:
  // show accumulation + decumulation side-by-side regardless of your actual phase, so
  // you can preview the other phase's recommendations without changing your ages.
  previewBothPhases: false,
};

// A fresh deep-ish clone for React state init (so state edits never mutate the constant).
export const makeDefaultPlan = () => ({
  ...DEFAULT_PLAN,
  properties: DEFAULT_PLAN.properties.map((p) => ({ ...p })),
  travel: { ...DEFAULT_PLAN.travel },
  events: DEFAULT_PLAN.events.map((e) => ({ ...e })),
  life: { ...DEFAULT_PLAN.life }, survivor: { ...DEFAULT_PLAN.survivor },
  ltc: { ...DEFAULT_PLAN.ltc }, spendingShape: { ...DEFAULT_PLAN.spendingShape },
  lifestyleSteps: DEFAULT_PLAN.lifestyleSteps.map((x) => ({ ...x })),
  housing: { ...DEFAULT_PLAN.housing, mortgage: { ...DEFAULT_PLAN.housing.mortgage }, relocation: { ...DEFAULT_PLAN.housing.relocation } },
  contribStreams: [],
  employerMatch: { ...DEFAULT_PLAN.employerMatch },
  withdrawalOrder: [...DEFAULT_PLAN.withdrawalOrder],
  returnModel: { ...DEFAULT_PLAN.returnModel },
  guardrails: { ...DEFAULT_PLAN.guardrails },
  investmentAccounts: DEFAULT_PLAN.investmentAccounts.map((a) => ({ ...a })),
});

// The same sample under the name the profile code uses (see the comment at the top).
export const SAMPLE_ABROAD_PLAN = DEFAULT_PLAN;
export const makeSampleAbroadPlan = makeDefaultPlan;
