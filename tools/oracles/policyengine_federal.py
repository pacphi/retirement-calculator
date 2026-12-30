#!/usr/bin/env python3
"""Generate federal income tax test vectors with PolicyEngine US.

PolicyEngine US is an open-source tax and benefit model (https://policyengine.org/us,
PyPI: policyengine-us). This script asks it for the base year's federal income tax of a fixed
grid of retiree households and writes the answers to test/oracles/federal-tax/vectors.json.
The app's own tax code (src/finance/tax.js) is then compared with these answers by
test/oracles/federal-tax.test.js.

Run (PyPI must be reachable; takes about a minute):

    python3 -m venv ~/.venvs/nest-oracles      # keep it outside the repository
    ~/.venvs/nest-oracles/bin/pip install policyengine-us
    ~/.venvs/nest-oracles/bin/python tools/oracles/policyengine_federal.py

Rules:
  * Never edit vectors.json by hand. Re-run this script and commit what it writes.
  * The grid is fixed (no randomness), so two runs with the same PolicyEngine version
    give the same file.
  * Households are chosen so that things the app does not model cannot matter:
    no capital gains, no credits, no itemizing, no self-employment, no dependants.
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
OUT = ROOT / "test" / "oracles" / "federal-tax" / "vectors.json"

# (filing status, ages). The first person holds all the income.
HOUSEHOLDS = [
    ("single", (60,)),
    ("single", (67,)),
    ("married", (60, 60)),
    ("married", (67, 60)),
    ("married", (67, 67)),
    ("married", (72, 66)),
]

# (wages, pension, IRA withdrawals, Social Security), dollars a year.
INCOMES = [
    (0, 0, 0, 0),
    (0, 0, 0, 24000), (0, 0, 0, 48000), (0, 8000, 0, 12000),
    (0, 12000, 0, 24000), (0, 20000, 0, 30000), (0, 30000, 0, 30000), (0, 40000, 0, 36000),
    (0, 60000, 0, 30000), (0, 60000, 0, 60000), (0, 90000, 0, 40000),
    (0, 0, 25000, 20000), (0, 0, 50000, 30000), (0, 0, 80000, 45000), (0, 0, 120000, 50000),
    (0, 30000, 20000, 0), (0, 50000, 50000, 0), (0, 70000, 70000, 0), (0, 100000, 100000, 0),
    (0, 150000, 150000, 0),
    (0, 60000, 40000, 36000), (0, 80000, 60000, 40000), (0, 100000, 70000, 48000),
    (0, 120000, 100000, 50000), (0, 150000, 130000, 55000), (0, 200000, 160000, 60000),
    (40000, 0, 0, 0), (85000, 0, 0, 0), (120000, 20000, 0, 0), (60000, 30000, 0, 24000),
    (170000, 0, 0, 0), (250000, 50000, 0, 0), (400000, 100000, 50000, 0),
    (700000, 150000, 100000, 60000),
]

OUTPUTS = {
    "agi": "adjusted_gross_income",
    "taxableSocialSecurity": "tax_unit_taxable_social_security",
    "standardDeduction": "standard_deduction",
    "seniorDeduction": "additional_senior_deduction",
    "taxableIncome": "taxable_income",
    "incomeTaxBeforeCredits": "income_tax_before_credits",
    "incomeTaxMainRates": "income_tax_main_rates",
}


def build_situation():
    people, tax_units, families, spm_units, marital_units, households = {}, {}, {}, {}, {}, {}
    cases = []
    n = 0
    for status, ages in HOUSEHOLDS:
        for wages, pension, ira, ss in INCOMES:
            n += 1
            cid = f"h{n:03d}"
            members = []
            for k, age in enumerate(ages):
                pid = f"{cid}_p{k + 1}"
                person = {"age": {YEAR: age}}
                if k == 0:
                    person["employment_income"] = {YEAR: wages}
                    person["taxable_pension_income"] = {YEAR: pension}
                    person["taxable_ira_distributions"] = {YEAR: ira}
                    person["social_security_retirement"] = {YEAR: ss}
                people[pid] = person
                members.append(pid)
            tax_units[cid] = {"members": members}
            families[cid] = {"members": members}
            spm_units[cid] = {"members": members}
            marital_units[cid] = {"members": members}
            households[cid] = {"members": members, "state_code": {YEAR: "TX"}}
            cases.append({
                "id": cid,
                "status": status,
                "ages": list(ages),
                "wages": wages,
                "pension": pension,
                "iraWithdrawal": ira,
                "socialSecurity": ss,
            })
    situation = {
        "people": people,
        "tax_units": tax_units,
        "families": families,
        "spm_units": spm_units,
        "marital_units": marital_units,
        "households": households,
    }
    return situation, cases


def scale(s):
    """A marginal-rate scale as [[threshold, rate], ...]."""
    return [[float(t), float(r)] for t, r in zip(s.thresholds, s.rates)]


def parameter_snapshot():
    """PolicyEngine's own values for the tax year, read from its parameter files, so a reader can see
    which rules the answers rest on without installing anything."""
    irs = CountryTaxBenefitSystem().parameters.gov.irs
    day = f"{YEAR}-01-01"
    b = irs.income.bracket
    senior = irs.deductions.senior_deduction
    ss = irs.social_security.taxability.threshold
    return {
        "bracketRates": [float(getattr(b.rates, str(i))(day)) for i in range(1, 8)],
        "bracketThresholdsSingle": [float(getattr(b.thresholds, str(i)).SINGLE(day)) for i in range(1, 7)],
        "bracketThresholdsJoint": [float(getattr(b.thresholds, str(i)).JOINT(day)) for i in range(1, 7)],
        "standardDeductionSingle": float(irs.deductions.standard.amount(day).SINGLE),
        "standardDeductionJoint": float(irs.deductions.standard.amount(day).JOINT),
        "agedAddOnSingle": float(irs.deductions.standard.aged_or_blind.amount(day).SINGLE),
        "agedAddOnJoint": float(irs.deductions.standard.aged_or_blind.amount(day).JOINT),
        "seniorDeductionAmount": float(senior.amount(day)),
        "seniorDeductionPhaseOutJoint": scale(senior.phase_out_rate(day).joint),
        "seniorDeductionPhaseOutOther": scale(senior.phase_out_rate(day).other),
        "socialSecurityBaseThresholdSingle": float(ss.base.main(day).SINGLE),
        "socialSecurityBaseThresholdJoint": float(ss.base.main(day).JOINT),
        "socialSecurityAdjustedBaseThresholdSingle": float(ss.adjusted_base.main(day).SINGLE),
        "socialSecurityAdjustedBaseThresholdJoint": float(ss.adjusted_base.main(day).JOINT),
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

    doc = {
        "referee": "PolicyEngine US",
        "package": "policyengine-us",
        "packageVersion": version("policyengine-us"),
        "corePackageVersion": version("policyengine-core"),
        "python": platform.python_version(),
        "generated": date.today().isoformat(),
        "generator": "tools/oracles/policyengine_federal.py",
        "taxYear": YEAR,
        "outputs": OUTPUTS,
        "notes": [
            "All income is held by the first person. Households live in Texas (no state income tax).",
            "No capital gains, credits, itemized deductions, self-employment or dependants.",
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
