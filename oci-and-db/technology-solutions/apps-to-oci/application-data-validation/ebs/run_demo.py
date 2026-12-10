#!/usr/bin/env python3
# Copyright (c) 2026 Oracle and/or its affiliates.
# SPDX-License-Identifier: UPL-1.0

import argparse
from contextlib import closing
import csv
from decimal import Decimal
from pathlib import Path
import sqlite3
import sys


DEMO_DIR = Path(__file__).resolve().parent
SCOPE = {"ledger_id": "101", "period_name": "NOV-26", "currency_code": "GBP"}
COLUMNS = (
    "ledger_id",
    "period_name",
    "currency_code",
    "journal_id",
    "line_number",
    "account_key",
    "accounted_dr_minor",
    "accounted_cr_minor",
)


def read_fixture(path):
    with path.open(encoding="utf-8", newline="") as source:
        rows = csv.DictReader(source, strict=True)
        if tuple(rows.fieldnames or ()) != COLUMNS:
            raise ValueError(f"{path}: expected columns {', '.join(COLUMNS)}")
        for row in rows:
            if None in row or any(value is None or not value.strip() for value in row.values()):
                raise ValueError(f"{path}:{rows.line_num}: expected a value for each column")
            ledger, period, currency, journal, line, account, debit, credit = (
                row[column].strip() for column in COLUMNS
            )
            try:
                line, debit, credit = int(line), int(debit), int(credit)
            except ValueError as error:
                raise ValueError(f"{path}:{rows.line_num}: line number and amounts must be integers") from error
            if line < 1:
                raise ValueError(f"{path}:{rows.line_num}: line number must be positive")
            yield ledger, period, currency, journal, line, account, debit, credit


def money(minor_units):
    return f"{Decimal(minor_units).scaleb(-2):.2f} GBP"


def read_snapshot(path, sql):
    with closing(sqlite3.connect(":memory:")) as connection:
        connection.execute("""
            CREATE TABLE ebs_gl_posted_actual_lines_v (
                ledger_id TEXT NOT NULL,
                period_name TEXT NOT NULL,
                currency_code TEXT NOT NULL,
                journal_id TEXT NOT NULL,
                line_number INTEGER NOT NULL,
                account_key TEXT NOT NULL,
                accounted_dr_minor INTEGER NOT NULL,
                accounted_cr_minor INTEGER NOT NULL,
                PRIMARY KEY (ledger_id, period_name, currency_code, journal_id, line_number)
            )
        """)
        try:
            connection.executemany(
                "INSERT INTO ebs_gl_posted_actual_lines_v VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                read_fixture(path),
            )
        except sqlite3.IntegrityError as error:
            raise ValueError(f"{path}: duplicate journal-line key") from error
        connection.commit()
        connection.execute("PRAGMA query_only = ON")
        rows = connection.execute(sql, SCOPE).fetchall()

    if not rows:
        raise ValueError(f"{path}: no journal lines in the selected ledger, period, and currency")

    accounts = {}
    lines = {}
    for level, account, journal, line, count, debit, credit in rows:
        amounts = f"debit {money(debit)}, credit {money(credit)}"
        if level == "account":
            accounts[account] = f"{count} line(s), {amounts}"
        else:
            lines[f"{journal} line {line}"] = f"account {account}, {amounts}"
    return accounts, lines


def report(label, baseline, candidate):
    missing = baseline.keys() - candidate.keys()
    added = candidate.keys() - baseline.keys()
    changed = {key for key in baseline.keys() & candidate.keys() if baseline[key] != candidate[key]}
    if not (missing or added or changed):
        print(f"{label}: MATCH ({len(baseline)} checked)")
        return True

    print(f"{label}: DIFFERENCE ({len(changed)} changed, {len(missing)} missing, {len(added)} added)")
    for key in sorted(changed):
        print(f"  {key}: {baseline[key]} -> {candidate[key]}")
    for key in sorted(missing):
        print(f"  {key}: missing from candidate (baseline: {baseline[key]})")
    for key in sorted(added):
        print(f"  {key}: added in candidate ({candidate[key]})")
    return False


def main():
    parser = argparse.ArgumentParser(description="Compare synthetic EBS General Ledger snapshots.")
    parser.add_argument("--baseline", type=Path, default=DEMO_DIR / "fixtures" / "baseline.csv")
    parser.add_argument("--candidate", type=Path, default=DEMO_DIR / "fixtures" / "changed.csv")
    args = parser.parse_args()

    try:
        sql = (DEMO_DIR / "check.sql").read_text(encoding="utf-8")
        baseline_accounts, baseline_lines = read_snapshot(args.baseline, sql)
        candidate_accounts, candidate_lines = read_snapshot(args.candidate, sql)
    except (OSError, csv.Error, sqlite3.Error, ValueError, OverflowError) as error:
        print(f"Result: INCONCLUSIVE ({error})", file=sys.stderr)
        return 2

    print(f"Scope: ledger {SCOPE['ledger_id']}, period {SCOPE['period_name']}, {SCOPE['currency_code']}")
    accounts_match = report("Account totals", baseline_accounts, candidate_accounts)
    lines_match = report("Journal lines", baseline_lines, candidate_lines)
    if accounts_match and lines_match:
        print("Result: MATCH")
        return 0
    print("Result: DIFFERENCE")
    return 1


if __name__ == "__main__":
    sys.exit(main())
