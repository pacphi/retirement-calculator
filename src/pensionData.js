// Pension-formula constants for every supported pensionType, sourced to
// docs/research/pension-systems-data.md. Split out of retirementData.js (Wave 5, autopilot
// pension-location-data optimization pass) to keep both files under the house 500-line
// guidance, since these constants form a self-contained module: pension.js is their only
// consumer. See docs/sources.md §22 for the primary-source citation index.
//
// The numbers themselves live in data/params/pensions/*.yaml (one file per system) and are
// read through the parameter registry. The comments below explain what each table means and
// what is NOT modeled; change a value in the YAML, not here.
import { param } from "./data/registry.js";

/* WA DRS TRS Plan 2/3 early-retirement factors. NOTE: DRS_ERF_30_PLUS uses the post-May-2013
   "5% ERF" schedule for 30+ year members. Members hired BEFORE May 1, 2013 with 30+ years use
   the gentler "2008 ERF" (e.g. age 62 is unreduced) — not modeled here, so this engine
   understates the pension for that specific group. See docs/sources.md section 9 and
   docs/archive/audits/drs-verification.md. */
export const DRS_ERF_UNDER_30 = param("pension.wa-drs.erf_under_30");

export const DRS_ERF_30_PLUS = param("pension.wa-drs.erf_30_plus");

/* WA DRS joint-and-survivor option factors — TRS Plans 2/3.
   Source: DRS 2026 Administrative Factors workbook, sheet "Appx G (J&S)",
   table "Joint and Survivor Option Factors: TRS 2/3"
   (https://www.drs.wa.gov/sitemap/adminfactors/), verified 2026-07-09; see
   also WAC 415-02-380. Keyed by AGE DIFFERENCE = member age − beneficiary age
   (negative = beneficiary older, smaller reduction). Electing a survivor
   option permanently reduces the member's benefit by these factors; if the
   beneficiary dies first, DRS restores the single-life amount ("pop-up"). */
/* FERS (Federal Employees Retirement System) constants. Source: docs/research/pension-systems-data.md
   §2, sourced to OPM's FERS Computation and FERS Eligibility pages. The enhanced 1.1% multiplier
   applies only when the member starts at age 62+ with 20+ years of service; otherwise 1.0%.
   Minimum Retirement Age (MRA) is modeled as a fixed 57 — the value for everyone born 1970 or
   later — because this app tracks current age, not birth year; earlier-born members have a lower
   MRA (55 to 56y10m per the OPM table) not represented here, understating their early-retirement
   options the same way the DRS pre-2013 ERF schedule is understated (see the DRS note above). The
   MRA+10 reduced-immediate path is also not modeled as a separate eligibility option. */
export const FERS_MRA = param("pension.fers.mra");
export const FERS_STANDARD_MULTIPLIER = param("pension.fers.standard_multiplier");
export const FERS_ENHANCED_MULTIPLIER = param("pension.fers.enhanced_multiplier");

/* CalSTRS (California State Teachers' Retirement System). Source: docs/research/pension-systems-data.md
   §3, sourced to CalSTRS's own "The Age Factor" PDF and 2025 Member Handbook (browser-verified).
   Two benefit structures by hire date: "2at60" (hired on/before Dec 31, 2012) and "2at62" (PEPRA,
   hired on/after Jan 1, 2013). Age factor = % of final compensation credited per year of service
   credit, keyed by integer retirement age; ages below each table's floor return 0 (not eligible).
   "2at60" members with 30+ years of service credit earn an additional 0.2% career factor, capped at
   2.4% — modeled by CALSTRS_CAREER_FACTOR_BONUS / CALSTRS_CAP in calstrsPensionAnnual. "2at62" has no
   career-factor enhancement (confirmed verbatim on the source PDF). A closed-form survivor-factor
   table is NOT published for CalSTRS (computed per-election, actuarially) — survivor election is not
   modeled for this system, same as CalPERS below; see the pension.js calstrsPensionAnnual comment. */
export const CALSTRS_AGE_FACTOR_2AT60 = param("pension.calstrs.age_factor_2at60");
export const CALSTRS_AGE_FACTOR_2AT62 = param("pension.calstrs.age_factor_2at62");
export const CALSTRS_CAREER_FACTOR_BONUS = param("pension.calstrs.career_factor_bonus");
export const CALSTRS_CAP = param("pension.calstrs.age_factor_cap");

/* CalPERS (California Public Employees' Retirement System). Source: docs/research/pension-systems-data.md
   §4. CalPERS has NO single canonical formula — the benefit factor depends on the employer's
   contracted formula, member classification, and hire-date tier. These are two REPRESENTATIVE
   tiers, not "the" CalPERS formula: "classic2at55" (Local Miscellaneous 2%@55, min age 50) and
   "pepra2at62" (State Miscellaneous & Industrial 2%@62, min age 52). Like CalSTRS, the survivor-option
   reduction is actuarial by member/beneficiary age with no published flat-factor table — not modeled. */
export const CALPERS_AGE_FACTOR_CLASSIC_2AT55 = param("pension.calpers.age_factor_classic_2at55");
export const CALPERS_AGE_FACTOR_PEPRA_2AT62 = param("pension.calpers.age_factor_pepra_2at62");

/* Texas TRS, Tier 5 only (joined on or after September 1, 2014, or had under five years of
   credit on August 31, 2014). Formula: multiplier x years of service credit x average of the
   five highest annual salaries. Rules, each read at TRS's own material (see the notes in
   data/params/pensions/tx-trs.yaml):
     - Unreduced at 65 with five years, or at 62 or older with the Rule of 80 (age + years >= 80).
     - Rule of 80 met but under 62, or 30+ years without the Rule of 80: cut
       TX_TRS_RULE_OF_80_REDUCTION_PER_YEAR (5%) for each year under 62.
     - 55 to 64 with five years and no Rule of 80: TX_TRS_EARLY_AGE_TABLE, TRS's own table
       (47% at 55 up to 93% at 64).
   Until December 2026 the app used a flat 5% a year below 65, and 2% a year below 50 for 30+
   years. The first overstated early pensions; the second belongs to members who joined before
   September 2007. Earlier tiers and the grandfathered tables are not modeled. */
export const TX_TRS_MULTIPLIER = param("pension.tx-trs.multiplier");
export const TX_TRS_UNREDUCED_AGE = param("pension.tx-trs.unreduced_age");
export const TX_TRS_NORMAL_AGE = param("pension.tx-trs.normal_age");
export const TX_TRS_RULE_OF_80 = param("pension.tx-trs.rule_of_80");
export const TX_TRS_RULE_OF_80_REDUCTION_PER_YEAR = param("pension.tx-trs.rule_of_80_reduction_per_year");
export const TX_TRS_EARLY_AGE_TABLE = param("pension.tx-trs.early_age_table");
export const TX_TRS_MIN_EARLY_AGE = param("pension.tx-trs.min_early_age");
export const TX_TRS_MIN_YEARS = param("pension.tx-trs.min_years");
export const TX_TRS_LONG_SERVICE_YEARS = param("pension.tx-trs.long_service_years");

/* NYSTRS Tier 6 (members first joining on/after April 1, 2012).
   Pension factor: <20 years -> 1.67%/yr; exactly 20 years -> 1.75% flat (all years); >20 years ->
   35% base + 2%/yr beyond 20. Unreduced at age 63, or at 58 with 30+ years (2026 law).
   Early retirement: the pension is reduced 6.5% for each year before 63 (NYSTRS_EARLY_REDUCTION_PER_YEAR),
   prorated by month. This replaced two interpolation anchors (73% at 55, 94% at 61) that the December
   2026 audit found did not match the published rule (48% at 55, 87% at 61). Final average salary is
   the five highest consecutive years. Not settled at the source: how the reduction is measured for
   a 30-year member who retires before 58 (NYSTRS's pages on the 2026 law do not say); the model
   still measures it from 63. See data/params/pensions/nystrs.yaml. */
export const NYSTRS_TIER6 = param("pension.nystrs.tier6_factor");
export const NYSTRS_MIN_AGE = param("pension.nystrs.min_age");
export const NYSTRS_MIN_YEARS = param("pension.nystrs.min_years");
export const NYSTRS_UNREDUCED_AGE = param("pension.nystrs.unreduced_age");
export const NYSTRS_LONG_SERVICE_UNREDUCED_AGE = param("pension.nystrs.long_service_unreduced_age");
export const NYSTRS_LONG_SERVICE_YEARS = param("pension.nystrs.long_service_years");
export const NYSTRS_EARLY_REDUCTION_PER_YEAR = param("pension.nystrs.early_reduction_per_year");

/* STRS Ohio. Formula: 2.2% x years x final average salary (five highest years). Unreduced at 65
   with five years, or at any age with enough service. "Enough" is a dated schedule the board has
   changed four times since 2022: 32 years for retirements through May 1, 2035, 33 from June 1,
   2035, 34 from June 1, 2037. ohioStrsLongServiceYears(year) reads the value in effect for the
   calendar year the pension starts. The schedule was read in search excerpts of STRS Ohio's own
   pages, not on the live pages (they sit behind a human check), so it is not marked verified.
   Reduced retirement (60 with five years, or 27 years at any age today) is actuarially reduced
   with no published table, so ohioStrsPensionAnnual only computes the unreduced benefit; a
   member who qualifies only for the reduced path gets 0 and a note pointing to the plan's own
   estimator and the generic pension. */
export const OHIO_STRS_MULTIPLIER = param("pension.ohio-strs.multiplier");
export const OHIO_STRS_UNREDUCED_AGE = param("pension.ohio-strs.unreduced_age");
export const OHIO_STRS_UNREDUCED_MIN_YEARS = param("pension.ohio-strs.unreduced_min_years");
/** Years of service that allow an unreduced pension at any age, for a pension that starts in `year`. */
export const ohioStrsLongServiceYears = (year) => param("pension.ohio-strs.unreduced_long_service_years", year);
// The requirement for a pension that starts in the base year.
export const OHIO_STRS_UNREDUCED_LONG_SERVICE_YEARS = ohioStrsLongServiceYears();

/* Military retirement — Legacy High-3 and Blended Retirement System (BRS). Read on the Army's
   benefits site (myarmybenefits.us.army.mil) and the Department of Defense military pay site
   on 2026-12-25. Final Pay and REDUX are not modeled. Hard 20-year cliff under EITHER system — unlike every other pension modeled
   here, there is NO partial/graded vesting below 20 years of service; a sub-20-year separation gets
   $0 from the pension system (BRS members still keep their vested TSP balance, but that's an
   investment account, not this pension formula). High-3: 50% of High-3 average base pay at 20 years,
   +2.5%/additional year. BRS: flat 2.0%/year x High-3 average base pay (a reduced multiplier vs.
   Legacy, reflecting the automatic 1% + up to 4%-match TSP contribution BRS also provides). */
export const MILITARY_MIN_YEARS = param("pension.military.min_years");
export const MILITARY_HIGH3_BASE = param("pension.military.high3_base");
export const MILITARY_HIGH3_PER_YEAR = param("pension.military.high3_per_year");
export const MILITARY_BRS_MULTIPLIER = param("pension.military.brs_multiplier");

export const DRS_SURVIVOR_FACTORS = param("pension.wa-drs.survivor_factors");

/* Cost-of-living adjustment (COLA) rule for each pensionType: what happens to the pension's
   buying power AFTER it starts. Each rule was read at the plan's own site (see the source on
   each record in data/params/pensions/*.yaml) and says in its `notes` what is simplified.
   Shapes (see pensionRealFactor in src/finance/pension.js):
     { type: "full" }                         keeps pace with prices
     { type: "none" }                         never rises: loses buying power by inflation
     { type: "compound", cap, firstYear }     rises with prices up to `cap`, compounding
     { type: "simple", fixedRate | share/floor/cap, baseLimit, eligibility, purchasingPowerFloor }
                                              a fixed-dollar step each year, not compounded
     { type: "fers", startAge, ... }          the FERS tiers, from age 62
     { type: "user" }                         the yearly increase the user types in
   Keyed by the pensionType values used in the app. */
export const PENSION_COLA = {
  drs: param("pension.wa-drs.cola"),
  fers: param("pension.fers.cola"),
  calstrs: param("pension.calstrs.cola"),
  calpers: param("pension.calpers.cola"),
  txtrs: param("pension.tx-trs.cola"),
  nystrs: param("pension.nystrs.cola"),
  ohiostrs: param("pension.ohio-strs.cola"),
  military: param("pension.military.cola"),
  generic: param("pension.generic.cola"),
};
// Pre-filled value of the "yearly increase" box for the generic pension, in percent.
export const GENERIC_COLA_DEFAULT = param("pension.generic.cola_default");

/* Plans whose members generally do NOT pay into Social Security for that job. Only plans
   checked at the source are listed; every other plan uses SS_JOB_COVERED_BY_DEFAULT. Texas is
   mixed (most districts do not pay in, some do), so the app asks the user to confirm. */
export const PENSION_SS_COVERED = {
  calstrs: param("pension.calstrs.social_security_covered"),
  txtrs: param("pension.tx-trs.social_security_covered"),
  ohiostrs: param("pension.ohio-strs.social_security_covered"),
};
