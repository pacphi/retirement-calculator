#!/usr/bin/env python3
"""Compute state income tax tables with PolicyEngine US.

PolicyEngine US is an open-source tax and benefit model (https://policyengine.org/us,
PyPI: policyengine-us). This script asks it for the state income tax of the standard
households defined in tools/oracles/state_tax_grid.yaml, for every state and DC, and
writes the model's answers to test/oracles/state-tax/model-output.<tax year>.json (one
file per tax year; earlier years are kept).

A second step (tools/oracles/state_tax_to_registry.mjs, run by `pnpm data:state-tax`)
turns that file into the registry parameters under data/params/us/states/.

Run (PyPI must be reachable the first time; the run itself takes a few minutes):

    python3 -m venv ~/.venvs/nest-oracles      # keep it outside the repository
    ~/.venvs/nest-oracles/bin/pip install policyengine-us pyyaml
    ~/.venvs/nest-oracles/bin/python tools/oracles/policyengine_state.py
    pnpm data:state-tax

Rules:
  * Never edit a model-output file by hand. Re-run this script and commit what it writes.
  * Nothing is random except the accuracy-check households, and those use a fixed seed,
    so two runs with the same PolicyEngine version and grid give the same numbers.
  * A state is filled only when the model's own files carry a dated rule at least as new as
    `require_rule_year` in the grid file, or the grid file accepts it with a written reason.
    Any other state gets NO numbers from this run. If an earlier year's file filled it, the
    registry keeps that earlier table, labeled with its own tax year.
"""

import glob
import json
import os
import platform
import random
import re
import sys
from datetime import date
from importlib.metadata import version
from pathlib import Path

import yaml

import policyengine_us
from policyengine_us import CountryTaxBenefitSystem, Simulation

ROOT = Path(__file__).resolve().parents[2]
GRID_FILE = ROOT / "tools" / "oracles" / "state_tax_grid.yaml"
OUT_DIR = ROOT / "test" / "oracles" / "state-tax"

STATE_NAMES = {
    "AL": "Alabama", "AK": "Alaska", "AZ": "Arizona", "AR": "Arkansas", "CA": "California",
    "CO": "Colorado", "CT": "Connecticut", "DE": "Delaware", "DC": "District of Columbia",
    "FL": "Florida", "GA": "Georgia", "HI": "Hawaii", "ID": "Idaho", "IL": "Illinois",
    "IN": "Indiana", "IA": "Iowa", "KS": "Kansas", "KY": "Kentucky", "LA": "Louisiana",
    "ME": "Maine", "MD": "Maryland", "MA": "Massachusetts", "MI": "Michigan", "MN": "Minnesota",
    "MS": "Mississippi", "MO": "Missouri", "MT": "Montana", "NE": "Nebraska", "NV": "Nevada",
    "NH": "New Hampshire", "NJ": "New Jersey", "NM": "New Mexico", "NY": "New York",
    "NC": "North Carolina", "ND": "North Dakota", "OH": "Ohio", "OK": "Oklahoma", "OR": "Oregon",
    "PA": "Pennsylvania", "RI": "Rhode Island", "SC": "South Carolina", "SD": "South Dakota",
    "TN": "Tennessee", "TX": "Texas", "UT": "Utah", "VT": "Vermont", "VA": "Virginia",
    "WA": "Washington", "WV": "West Virginia", "WI": "Wisconsin", "WY": "Wyoming",
}

OUTPUT_VARIABLE = "state_income_tax"


def coverage(grid, system):
    """For each state: does the model have an income tax for it, and how new are its rules?"""
    pkg = Path(policyengine_us.__file__).parent
    need = int(grid["require_rule_year"])
    accepted = grid.get("accepted_older") or {}
    out = {}
    for code in sorted(STATE_NAMES):
        low = code.lower()
        files = glob.glob(str(pkg / "parameters" / "gov" / "states" / low / "tax" / "income" / "**" / "*.yaml"), recursive=True)
        years = []
        for f in files:
            with open(f, encoding="utf-8") as fh:
                years += [int(y) for y in re.findall(r"^\s*(\d{4})-\d{2}-\d{2}:", fh.read(), flags=re.M)]
        has_variable = f"{low}_income_tax" in system.variables
        newest = max(years) if years else None
        if not has_variable and not files:
            status, why = "model", "The model has no income tax for this state and returns zero."
        elif not has_variable:
            status, why = "not-filled", "The model has rule files for this state but no income tax calculation."
        elif newest is not None and newest >= need:
            status, why = "model", f"The model's files for this state carry a rule dated {newest}."
        elif code in accepted:
            a = accepted[code]
            status, why = "model", f"Newest dated rule is {newest}; accepted in the grid file: {a['reason']} (checked {a['checked']}, {a['url']})"
        else:
            status, why = "not-filled", (
                f"The newest dated rule in the model's files for this state is {newest}, before {need}. "
                "That may only mean the law has not changed, but nobody has confirmed it, so no numbers are taken from the model."
            )
        out[code] = {
            "name": STATE_NAMES[code],
            "hasIncomeTaxCalculation": has_variable,
            "ruleFiles": len(files),
            "newestRuleYear": newest,
            "status": status,
            "why": why,
        }
    return out


class Batch:
    """Collects households for one PolicyEngine run."""

    def __init__(self, year, types, couples):
        self.year = year
        self.types = types
        self.couples = couples
        self.people, self.tax_units, self.families = {}, {}, {}
        self.spm_units, self.marital_units, self.households = {}, {}, {}
        self.expect_status = []
        self.n = 0

    def add(self, state, status, ages, income, social_security):
        """income: {type: dollars}. Returns the row index of this household."""
        y = self.year
        cid = f"h{self.n}"
        members = []
        for k, age in enumerate(ages):
            pid = f"{cid}p{k}"
            person = {"age": {y: int(age)}}
            if k == 0:
                for typ, amount in income.items():
                    if amount:
                        for var, share in self.types[typ]["set"].items():
                            person[var] = {y: person.get(var, {}).get(y, 0) + float(amount) * float(share)}
            self.people[pid] = person
            members.append(pid)
        # Social Security: half each in a couple when both are old enough to claim (62);
        # otherwise all of it goes to whoever is 62 or older; the grid's own households
        # (same age for both) always split evenly.
        if social_security:
            if len(ages) == 1:
                shares = [1.0]
            else:
                eligible = [a >= 62 for a in ages]
                if all(eligible) or not any(eligible):
                    shares = [0.5, 0.5]
                else:
                    shares = [1.0 if e else 0.0 for e in eligible]
            for pid, share in zip(members, shares):
                if share:
                    self.people[pid]["social_security_retirement"] = {y: float(social_security) * share}
        for group in (self.tax_units, self.families, self.spm_units, self.marital_units):
            group[cid] = {"members": members}
        self.households[cid] = {"members": members, "state_code": {y: state}}
        self.expect_status.append("JOINT" if status == "married" else "SINGLE")
        self.n += 1
        return self.n - 1

    def run(self):
        sim = Simulation(situation={
            "people": self.people, "tax_units": self.tax_units, "families": self.families,
            "spm_units": self.spm_units, "marital_units": self.marital_units, "households": self.households,
        })
        tax = sim.calculate(OUTPUT_VARIABLE, self.year)
        filed = sim.calculate("filing_status", self.year).decode_to_str()
        for i, want in enumerate(self.expect_status):
            if str(filed[i]) != want:
                sys.exit(f"household {i}: the model filed as {filed[i]}, expected {want}")
        return [round(float(x)) for x in tax]


def main():
    grid = yaml.safe_load(GRID_FILE.read_text(encoding="utf-8"))
    year = int(grid["tax_year"])
    types = grid["income_types"]
    levels = [int(x) for x in grid["income_levels"]]
    ss_levels = [int(x) for x in grid["social_security_levels"]]
    bands = grid["ages"]
    if ss_levels[0] != 0:
        sys.exit("social_security_levels must start at 0")

    system = CountryTaxBenefitSystem()
    cov = coverage(grid, system)
    states = [c for c, v in cov.items() if v["status"] == "model"]

    # One model run per state keeps each run small and shows progress.
    rng = random.Random(int(grid["holdout"]["seed"]))
    type_names = list(types)
    single_ages = [45, 53, 55, 57, 59, 60, 61, 62, 63, 64, 65, 66, 67, 70, 75, 80]
    index, ref_index, holdout, tax = {}, {}, [], {}
    total = 0
    for st in states:
        batch = Batch(year, types, grid["couples"])
        # 1. The grid.
        for status in ("single", "married"):
            for band, spec in bands.items():
                age = int(spec["modeled_at"])
                ages = [age] if status == "single" else [age, age]
                for si, ss in enumerate(ss_levels):
                    index[(st, status, band, "zero", si, 0)] = (st, batch.add(st, status, ages, {}, ss))
                    for typ in types:
                        for ni, n in enumerate(levels):
                            index[(st, status, band, typ, si, ni)] = (st, batch.add(st, status, ages, {typ: n}, ss))
        # 2. The named example households.
        for key, h in grid["reference_households"].items():
            ref_index[(st, key)] = (st, batch.add(st, h["status"], h["ages"], h["income"], h["social_security"]))
        # 3. The accuracy-check households: mixed income, off the grid. Fixed seed.
        for _ in range(int(grid["holdout"]["per_state"])):
            status = rng.choice(["single", "married"])
            a = rng.choice(single_ages)
            if status == "single":
                ages = [a]
            else:
                b = a if rng.random() < 0.5 else rng.choice(single_ages)
                ages = [a, b]
            k = rng.choice([1, 2, 2, 3])
            chosen = rng.sample(type_names, k)
            income = {t: rng.randrange(5, 121) * 1000 for t in chosen}
            ss = 0
            if max(ages) >= 62 and rng.random() < 0.75:
                ss = rng.randrange(10, 71) * 1000
            row = batch.add(st, status, ages, income, ss)
            holdout.append(((st, row), st, status, ages, income, ss))
        results = batch.run()
        for row, value in enumerate(results):
            tax[(st, row)] = value
        total += batch.n
        print(f"  {st}: {batch.n} households", file=sys.stderr, flush=True)
    print(f"Asked the model about {total} households in {len(states)} states.", file=sys.stderr)

    # Assemble per-state tables. Drop the Social Security dimension where it never matters.
    tables = {}
    min_effect = float(grid.get("social_security_min_effect", 0))
    for st in states:
        ss_matters = False
        for (s2, status, band, typ, si, ni), row in index.items():
            if s2 == st and si > 0 and abs(tax[row] - tax[index[(st, status, band, typ, 0, ni)]]) > min_effect:
                ss_matters = True
                break
        use_ss = list(range(len(ss_levels))) if ss_matters else [0]
        table = {}
        for status in ("single", "married"):
            table[status] = {}
            for band in bands:
                cell = {"zero": [tax[index[(st, status, band, "zero", si, 0)]] for si in use_ss]}
                for typ in types:
                    cell[typ] = [[tax[index[(st, status, band, typ, si, ni)]] for ni in range(len(levels))] for si in use_ss]
                table[status][band] = cell
        tables[st] = {
            "name": STATE_NAMES[st],
            "socialSecurityLevels": [ss_levels[si] for si in use_ss],
            "table": table,
            "examples": {key: tax[ref_index[(st, key)]] for key in grid["reference_households"]},
        }

    holdout_rows = []
    for row, st, status, ages, income, ss in holdout:
        holdout_rows.append(
            [st, status, ages[0], ages[1] if len(ages) > 1 else None]
            + [income.get(t, 0) for t in type_names]
            + [ss, tax[row]]
        )

    doc = {
        "model": "PolicyEngine US",
        "about": "State income tax computed by PolicyEngine US for the households in tools/oracles/state_tax_grid.yaml. Written by tools/oracles/policyengine_state.py. Do not edit by hand.",
        "packages": {
            "policyengine-us": version("policyengine-us"),
            "policyengine-core": version("policyengine-core"),
            "python": platform.python_version(),
        },
        "computedOn": date.today().isoformat(),
        "taxYear": year,
        "outputVariable": OUTPUT_VARIABLE,
        "grid": {
            "ages": bands,
            "incomeLevels": levels,
            "socialSecurityLevels": ss_levels,
            "socialSecurityMinEffect": min_effect,
            "incomeTypes": {t: {"label": v["label"], "set": v["set"]} for t, v in types.items()},
            "couples": grid["couples"],
            "requireRuleYear": int(grid["require_rule_year"]),
            "acceptedOlder": grid.get("accepted_older") or {},
            "referenceHouseholds": grid["reference_households"],
        },
        "coverage": cov,
        "states": tables,
        "holdout": {
            "seed": int(grid["holdout"]["seed"]),
            "columns": ["state", "status", "ageA", "ageB"] + type_names + ["socialSecurity", "stateIncomeTax"],
            "rows": holdout_rows,
        },
    }
    # One file per tax year. Earlier years stay on file: a state the model is not trusted for
    # in a later year keeps the table from the last year it was.
    OUT = OUT_DIR / f"model-output.{year}.json"
    OUT.parent.mkdir(parents=True, exist_ok=True)
    # One line per state table / holdout row keeps the file readable in a diff.
    text = json.dumps(doc, indent=1)
    text = re.sub(r"\[\s+((?:-?\d+(?:\.\d+)?|null|\"[^\"\n]*\")(?:,\s+(?:-?\d+(?:\.\d+)?|null|\"[^\"\n]*\"))*)\s+\]",
                  lambda m: "[" + re.sub(r"\s+", " ", m.group(1)) + "]", text)
    OUT.write_text(text + "\n", encoding="utf-8")
    filled = len(states)
    print(f"Wrote {OUT.relative_to(ROOT)}: {filled} states filled, {len(cov) - filled} not filled, {len(holdout_rows)} check households.", file=sys.stderr)


if __name__ == "__main__":
    main()
