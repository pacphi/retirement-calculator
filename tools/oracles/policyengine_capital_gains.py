#!/usr/bin/env python3
"""Generate federal tax test vectors for households with long-term capital gains.

Companion to policyengine_federal.py (read its header for setup and rules). This grid adds
long-term capital gains, which the app taxes when money is taken from a regular (taxable)
investment account. Answers go to test/oracles/federal-tax/capital-gains-vectors.json and are
compared with src/finance/tax.js by test/oracles/federal-tax.test.js.

    ~/.venvs/nest-oracles/bin/python tools/oracles/policyengine_capital_gains.py

Households are chosen so that things the app does not model cannot matter: income stays below
the level where the 3.8% net investment income tax starts ($200,000 single, $250,000 joint),
and there are no credits, itemized deductions, self-employment, dependants, qualified
dividends or short-term gains. The script stops if PolicyEngine reports any net investment
income tax or alternative minimum tax for a case, rather than writing an answer the app could
not be expected to match.
"""

import json
import platform
import re
import sys
from datetime import date
from importlib.metadata import version
from pathlib import Path

from policyengine_us import CountryTaxBenefitSystem, Simulation

ROOT = Path(__file__).resolve().parents[2]


def base_year():
    """The tax year to ask for: the registry's base year (data/meta.yaml), so the answers
    are for the same year the app treats as today. Re-run this script when the base year
    rolls; test/oracles/federal-tax.test.js fails until the two agree."""
    m = re.search(r"^base_year:\s*(\d{4})\s*$", (ROOT / "data" / "meta.yaml").read_text(), re.M)
    if not m:
        sys.exit("data/meta.yaml has no base_year line")
    return int(m.group(1))


YEAR = base_year()
OUT = ROOT / "test" / "oracles" / "federal-tax" / "capital-gains-vectors.json"

HOUSEHOLDS = [
    ("single", (60,)),
    ("single", (67,)),
    ("married", (60, 60)),
    ("married", (67, 67)),
]

# (pension, IRA withdrawals, Social Security, long-term capital gains), dollars a year.
INCOMES = [
    (0, 0, 0, 10000), (0, 0, 0, 40000), (0, 0, 0, 90000), (0, 0, 0, 150000),
    (0, 0, 30000, 20000), (0, 0, 30000, 60000), (0, 0, 48000, 100000),
    (20000, 0, 0, 20000), (40000, 0, 0, 40000), (60000, 0, 0, 80000),
    (30000, 0, 30000, 15000), (30000, 20000, 30000, 30000), (50000, 30000, 36000, 50000),
    (0, 40000, 24000, 25000), (0, 80000, 40000, 40000), (90000, 0, 0, 90000),
]

OUTPUTS = {
    "agi": "adjusted_gross_income",
    "taxableSocialSecurity": "tax_unit_taxable_social_security",
    "standardDeduction": "standard_deduction",
    "seniorDeduction": "additional_senior_deduction",
    "taxableIncome": "taxable_income",
    "incomeTaxMainRates": "income_tax_main_rates",
    "capitalGainsTax": "capital_gains_tax",
    "incomeTaxBeforeCredits": "income_tax_before_credits",
    "netInvestmentIncomeTax": "net_investment_income_tax",
    "alternativeMinimumTax": "alternative_minimum_tax",
}


def build_situation():
    people, tax_units, families, spm_units, marital_units, households = {}, {}, {}, {}, {}, {}
    cases = []
    n = 0
    for status, ages in HOUSEHOLDS:
        for pension, ira, ss, gains in INCOMES:
            n += 1
            cid = f"g{n:03d}"
            members = []
            for k, age in enumerate(ages):
                pid = f"{cid}_p{k + 1}"
                person = {"age": {YEAR: age}}
                if k == 0:
                    person["taxable_pension_income"] = {YEAR: pension}
                    person["taxable_ira_distributions"] = {YEAR: ira}
                    person["social_security_retirement"] = {YEAR: ss}
                    person["long_term_capital_gains"] = {YEAR: gains}
                people[pid] = person
                members.append(pid)
            for group in (tax_units, families, spm_units, marital_units):
                group[cid] = {"members": members}
            households[cid] = {"members": members, "state_code": {YEAR: "TX"}}
            cases.append({
                "id": cid, "status": status, "ages": list(ages), "pension": pension,
                "iraWithdrawal": ira, "socialSecurity": ss, "longTermCapitalGains": gains,
            })
    situation = {
        "people": people, "tax_units": tax_units, "families": families, "spm_units": spm_units,
        "marital_units": marital_units, "households": households,
    }
    return situation, cases


def parameter_snapshot():
    """PolicyEngine's own capital gains values for the tax year, read from its parameter files."""
    cg = CountryTaxBenefitSystem().parameters.gov.irs.capital_gains
    day = f"{YEAR}-01-01"
    return {
        "zeroRateMaxSingle": float(getattr(cg.thresholds, "1").SINGLE(day)),
        "zeroRateMaxJoint": float(getattr(cg.thresholds, "1").JOINT(day)),
        "fifteenRateMaxSingle": float(getattr(cg.thresholds, "2").SINGLE(day)),
        "fifteenRateMaxJoint": float(getattr(cg.thresholds, "2").JOINT(day)),
        "rates": [float(getattr(cg.rates, str(i))(day)) for i in range(1, 4)],
    }


def main():
    situation, cases = build_situation()
    sim = Simulation(situation=situation)
    results = {key: sim.calculate(var, YEAR) for key, var in OUTPUTS.items()}
    statuses = sim.calculate("filing_status", YEAR).decode_to_str()
    for i, case in enumerate(cases):
        expected = "JOINT" if case["status"] == "married" else "SINGLE"
        if str(statuses[i]) != expected:
            sys.exit(f"{case['id']}: PolicyEngine filed as {statuses[i]}, expected {expected}")
        case["expected"] = {key: round(float(results[key][i]), 2) for key in OUTPUTS}
        for outside in ("netInvestmentIncomeTax", "alternativeMinimumTax"):
            if abs(case["expected"][outside]) > 0.005:
                sys.exit(f"{case['id']}: {outside} is {case['expected'][outside]}; the app does not model it. Change the grid.")

    doc = {
        "referee": "PolicyEngine US",
        "package": "policyengine-us",
        "packageVersion": version("policyengine-us"),
        "corePackageVersion": version("policyengine-core"),
        "python": platform.python_version(),
        "generated": date.today().isoformat(),
        "generator": "tools/oracles/policyengine_capital_gains.py",
        "taxYear": YEAR,
        "outputs": OUTPUTS,
        "notes": [
            "All income is held by the first person. Households live in Texas (no state income tax).",
            "Long-term capital gains only. No qualified dividends, short-term gains, credits, itemized deductions, self-employment or dependants.",
            "Every case has zero net investment income tax and zero alternative minimum tax; the generator stops otherwise.",
            "Do not edit by hand. Re-run the generator.",
        ],
        "policyengineParameters": parameter_snapshot(),
        "cases": cases,
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(doc, indent=1) + "\n")
    print(f"Wrote {len(cases)} cases to {OUT} (policyengine-us {doc['packageVersion']}).")


if __name__ == "__main__":
    main()
