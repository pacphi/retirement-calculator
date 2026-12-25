// The hand-written mutants: small, realistic mistakes in the federal tax and Social Security
// code. Each one is the kind of slip the December 2026 audit found. A good test suite fails
// when any of them is applied.
//
// To add one: give it an id, the file, the exact text to find (it must occur exactly once, or
// say which occurrence with `nth`), what to put in its place, and what mistake it stands for.
// Do not add a change that cannot alter any result (an "equivalent" mutant); list those in
// docs/mutation-check.md instead, with the reason.

const TAX = "src/finance/tax.js";
const SS = "src/finance/socialSecurity.js";

// The test files run against each mutant. Keep these to the files that test the module.
export const TESTS = {
  [TAX]: ["test/oracles/federal-tax.test.js", "src/finance/audit-regressions.test.js", "src/calculatorCore.test.js", "src/finance/mutation-guards.test.js"],
  [SS]: ["test/oracles/social-security.test.js", "src/finance/audit-regressions.test.js", "src/calculatorCore.test.js", "src/profiles/builtin.test.js", "src/finance/mutation-guards.test.js"],
};

export const MUTANTS = [
  // ---- federal income tax
  { id: "tax-next-bracket-rate", file: TAX, mistake: "each slice of income is taxed at the next bracket's rate",
    find: "tax += (Math.min(taxableIncome, hi) - lo) * brackets[i][1];",
    replace: "tax += (Math.min(taxableIncome, hi) - lo) * brackets[Math.min(i + 1, brackets.length - 1)][1];" },
  { id: "tax-withdrawals-all-taxed", file: TAX, mistake: "the whole withdrawal is taxed, not only the pre-tax share",
    find: "grossWithdrawal * tradFrac;", replace: "grossWithdrawal;" },
  // ---- capital gains
  { id: "gains-not-stacked", file: TAX, mistake: "gains get the whole 0% band even when ordinary income has used it",
    find: "Math.min(gains, Math.max(0, zeroMax - base));", replace: "Math.min(gains, zeroMax);" },
  { id: "gains-15-band-start", file: TAX, mistake: "the 15% band is measured from ordinary income even when that is under the 0% line",
    find: "Math.max(0, fifteenMax - Math.max(base, zeroMax))", replace: "Math.max(0, fifteenMax - base)" },
  { id: "gains-20-forgets-0-band", file: TAX, mistake: "gains taxed at 0% are taxed again at 20%",
    find: "const at20 = gains - at0 - at15;", replace: "const at20 = gains - at15;" },
  { id: "gains-swapped-status", file: TAX, mistake: "a single filer gets the married capital-gains lines and the reverse",
    find: "CAPITAL_GAINS.thresholds[status].map", replace: 'CAPITAL_GAINS.thresholds[status === "single" ? "married" : "single"].map' },
  { id: "gains-caller-no-stacking", file: TAX, mistake: "the yearly tax passes no ordinary income to the gains tax",
    find: "capitalGainsTax(taxableGains, taxableIncome, status, real)", replace: "capitalGainsTax(taxableGains, 0, status, real)" },
  { id: "gains-unused-deduction-lost", file: TAX, mistake: "a deduction larger than ordinary income does not shelter gains",
    find: "Math.max(0, gains - Math.max(0, deduction - ordinaryAgi));", replace: "gains;" },
  // ---- taxable Social Security
  { id: "ss-tax-full-benefit-in-test", file: TAX, mistake: "the income test counts all of the benefit, not half",
    find: "const provisional = otherIncome + 0.5 * socialSecurity;", replace: "const provisional = otherIncome + socialSecurity;" },
  { id: "ss-tax-second-tier-rate", file: TAX, mistake: "income over the second line brings in 50% of benefits, not 85%",
    find: "0.85 * (provisional - t2) +", replace: "0.5 * (provisional - t2) +" },
  { id: "ss-tax-no-85-cap", file: TAX, mistake: "more than 85% of the benefit can be taxed",
    find: "0.85 * socialSecurity,", replace: "Infinity," },
  { id: "ss-tax-first-tier-uncapped", file: TAX, mistake: "the first-tier amount is not limited to half the benefit",
    find: "Math.min(0.5 * socialSecurity, 0.5 * (t2 - t1)),", replace: "0.5 * (t2 - t1)," },
  { id: "ss-tax-swapped-status", file: TAX, mistake: "a single filer gets the married first line and the reverse",
    find: "const t1 = PROV[status][0] * f;", replace: 'const t1 = PROV[status === "single" ? "married" : "single"][0] * f;' },
  { id: "ss-tax-gains-left-out", file: TAX, mistake: "capital gains are left out of the Social Security income test",
    find: "taxableSS(ordinary + gains, socialSecurity, status, real)", replace: "taxableSS(ordinary, socialSecurity, status, real)" },
  // ---- standard deduction and the senior deduction
  { id: "std-65-off-by-one", file: TAX, mistake: "a single filer counts as 65 only from 66",
    find: 'if (status === "single") return ageA >= 65 ? 1 : 0;', replace: 'if (status === "single") return ageA > 65 ? 1 : 0;' },
  { id: "std-second-spouse-age", file: TAX, mistake: "the second spouse is counted by the first spouse's age",
    find: "return (ageA >= 65 ? 1 : 0) + (ageB >= 65 ? 1 : 0);", replace: "return (ageA >= 65 ? 1 : 0) + (ageA >= 65 ? 1 : 0);" },
  { id: "std-addon-once-per-couple", file: TAX, mistake: "a couple who are both 65 get one age add-on, not two",
    find: ": eligible * SENIOR_ADDON_MARRIED_PER_PERSON)", replace: ": (eligible ? 1 : 0) * SENIOR_ADDON_MARRIED_PER_PERSON)" },
  { id: "senior-sunset-off-by-one", file: TAX, mistake: "the temporary senior deduction ends a year early",
    find: "year <= SENIOR_BONUS_SUNSET;", replace: "year < SENIOR_BONUS_SUNSET;" },
  { id: "senior-phaseout-once-per-couple", file: TAX, mistake: "the senior deduction phases out once on the couple's total (the error the audit found)",
    find: "const seniorBonus = bonusActive ? eligible * perPerson : 0;",
    replace: "const seniorBonus = bonusActive ? Math.max(0, eligible * perPersonFull - Math.max(0, agi - phaseStart) * SENIOR_BONUS_PHASEOUT_RATE) : 0;" },
  { id: "senior-phaseout-dropped", file: TAX, mistake: "the senior deduction never phases out",
    find: "perPersonFull - Math.max(0, agi - phaseStart) * SENIOR_BONUS_PHASEOUT_RATE);", replace: "perPersonFull);" },
  { id: "agi-without-gains", file: TAX, mistake: "capital gains are left out of the income that phases out the senior deduction",
    find: "const agi = ordinaryAgi + gains;", replace: "const agi = ordinaryAgi;" },
  // ---- fixed-dollar lines shrinking with inflation
  { id: "erosion-off-by-one-year", file: TAX, mistake: "fixed-dollar lines shrink one year too many",
    find: 'realIndexFactor("none", real.year - TAX_YEAR, { inflation: real.inflation });',
    replace: 'realIndexFactor("none", real.year - TAX_YEAR + 1, { inflation: real.inflation });' },
  { id: "erosion-wrong-lines", file: TAX, mistake: "the lines the law indexes shrink, and the fixed ones do not",
    find: 'if (indexation === "none") {', replace: 'if (indexation === "cpi") {' },

  // ---- Social Security benefit formula
  { id: "pia-no-wage-cap", file: SS, mistake: "pay over the Social Security wage base counts toward the benefit",
    find: "Math.min(Math.max(0, Number(income) || 0), SS_CAP) / 12;", replace: "Math.max(0, Number(income) || 0) / 12;" },
  { id: "pia-middle-band-rate", file: SS, mistake: "the middle band earns the top band's rate",
    find: "+ PIA_FACTORS[1] * Math.max(", replace: "+ PIA_FACTORS[2] * Math.max(" },
  { id: "pia-top-band-start", file: SS, mistake: "the top band starts at the first bend point",
    find: "Math.max(0, aime - BEND[1]);", replace: "Math.max(0, aime - BEND[0]);" },
  { id: "pia-prorate-no-35-cap", file: SS, mistake: "more than 35 covered years raise the estimate above a full career",
    find: "Math.min(Math.max(0, Number(coveredYears) || 0), 35) / 35", replace: "Math.max(0, Number(coveredYears) || 0) / 35" },
  // ---- claiming age
  { id: "claim-early-first-36-rate", file: SS, mistake: "the first 36 months early are cut 5/12%, not 5/9%",
    find: "? months * SS_WORKER_EARLY_PCT_PER_MONTH / 100", replace: "? months * SS_EARLY_PCT_PER_MONTH_BEYOND / 100" },
  { id: "claim-early-beyond-36-rate", file: SS, mistake: "months beyond 36 early are cut 5/9%, not 5/12%", nth: 1,
    find: "(months - SS_EARLY_FIRST_MONTHS) * SS_EARLY_PCT_PER_MONTH_BEYOND) / 100;", replace: "(months - SS_EARLY_FIRST_MONTHS) * SS_WORKER_EARLY_PCT_PER_MONTH) / 100;" },
  { id: "claim-late-no-cap-at-70", file: SS, mistake: "credits for waiting keep growing after 70",
    find: "const months = Math.min((claimAge - FRA) * 12, SS_DELAYED_CREDIT_MAX_MONTHS);", replace: "const months = (claimAge - FRA) * 12;" },
  { id: "claim-late-rate", file: SS, mistake: "waiting earns 1/2% a month, not 2/3%",
    find: "months * SS_DELAYED_CREDIT_PCT_PER_MONTH / 100", replace: "months * (1 / 2) / 100" },
  { id: "claim-own-no-minimum-age", file: SS, mistake: "a claim before 62 is cut further instead of being treated as 62", nth: 1,
    find: "const claimAge = Math.max(SS_EARLIEST_CLAIM_AGE, claimAgeRaw); // SSA minimum claim age", replace: "const claimAge = claimAgeRaw;" },
  // ---- spousal benefit
  { id: "spouse-full-not-half", file: SS, mistake: "a spouse gets the worker's whole benefit, not half",
    find: "const fullSpousal = SS_SPOUSE_SHARE * workerPia;", replace: "const fullSpousal = workerPia;" },
  { id: "spouse-early-first-36-rate", file: SS, mistake: "a spouse's first 36 months early are cut at the worker's rate (5/9%), not 25/36%",
    find: "? months * SS_SPOUSE_EARLY_PCT_PER_MONTH / 100", replace: "? months * SS_WORKER_EARLY_PCT_PER_MONTH / 100" },
  { id: "spouse-early-beyond-36-rate", file: SS, mistake: "a spouse's months beyond 36 early are cut 5/9%, not 5/12%", nth: 2,
    find: "(months - SS_EARLY_FIRST_MONTHS) * SS_EARLY_PCT_PER_MONTH_BEYOND) / 100;", replace: "(months - SS_EARLY_FIRST_MONTHS) * SS_WORKER_EARLY_PCT_PER_MONTH) / 100;" },
  { id: "spouse-no-minimum-age", file: SS, mistake: "a spouse's claim before 62 is cut further instead of being treated as 62", nth: 2,
    find: "const claimAge = Math.max(SS_EARLIEST_CLAIM_AGE, claimAgeRaw); // SSA minimum claim age", replace: "const claimAge = claimAgeRaw;" },
  { id: "spouse-delayed-credits", file: SS, mistake: "a spouse who waits past 67 is paid more than half",
    find: "if (claimAge >= FRA) return fullSpousal;", replace: "if (claimAge >= FRA) return fullSpousal * (1 + Math.min((claimAge - FRA) * 12, 36) * (2 / 3) / 100);" },
  // ---- which jobs pay into Social Security
  { id: "covered-pension-flag-on-both", file: SS, mistake: "the pension plan's 'no Social Security' flag is applied to the other spouse too",
    find: 'if (who === "B" && i.pensionOn) {', replace: "if (i.pensionOn) {" },
  { id: "covered-answers-swapped", file: SS, mistake: "each spouse's own answer is read from the other spouse",
    find: 'const answer = who === "A" ? i.ssCoveredA : i.ssCoveredB;', replace: 'const answer = who === "A" ? i.ssCoveredB : i.ssCoveredA;' },
  { id: "estimate-uses-first-income", file: SS, mistake: "both spouses' estimates use the first spouse's pay",
    find: 'piaFromIncome(who === "A" ? i.incomeA : i.incomeB)', replace: "piaFromIncome(i.incomeA)" },
];
