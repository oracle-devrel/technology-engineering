# E-Business Suite posted journal activity

If you administer Oracle E-Business Suite, part of a cyber recovery exercise is giving Finance evidence that the restored General Ledger is ready to use. EBS can start, users can sign in, and account totals can agree even when individual journal entries differ from the approved close. This offline demo uses sample journal entries to show how to catch that kind of change before handing the system back.

For the wider approach, see [Application data validation](../README.md).

Review Date: 10.12.2026

## Why this check matters

In the demo, two debit lines in the same journal move from £100 and £200 to £110 and £190. The £300 credit remains the same. The journal still balances, and the number of lines and gross debit and credit totals per account all match. Comparing the lines by journal ID and line number identifies both changes.

## When to use this check

- **Before a recovery drill**, work with Finance to select a closed period and retain an approved journal extract as the comparison baseline.
- **After restoring EBS**, run the comparison in the isolated recovery environment before reopening the application to users or restarting interfaces. Ask Finance to review any missing or changed lines before accepting the recovery point.
- **During normal operations**, repeat the check for an already closed period to flag unexpected changes. Review legitimate adjustments and confirm both extracts cover the same period, currency, and cutoff.

## Run the demo

Use Python 3 with its standard `sqlite3` module. From this example directory, run the control first and then the changed case. The runner loads each CSV into a separate in-memory SQLite database, enables query-only mode, and runs the same [read-only SQL check](check.sql) on both. The demo needs no EBS instance, OCI tenancy, or credentials.

```sh
python3 run_demo.py --candidate fixtures/baseline.csv
python3 run_demo.py --candidate fixtures/changed.csv
```

Both commands use [baseline.csv](fixtures/baseline.csv) as the reference. [changed.csv](fixtures/changed.csv) supplies the comparison snapshot. The query scopes the data to ledger `101`, period `NOV-26`, and currency `GBP`. The amounts in the files are integer pence, so `10000` represents £100.00.

## Interpret the results

| Run | Account totals | Journal lines | Exit code |
| --- | --- | --- | --- |
| Baseline vs baseline | Match across two accounts | All three lines match | `0` |
| Baseline vs changed | Match across two accounts | `GL-1001` lines `1` and `2` differ | `1` |
| Input error or empty scope | Comparison is inconclusive | Check the error message | `2` |

The changed case deliberately exits with `1`. The significant result is the difference between **Account totals: MATCH** and **Journal lines: DIFFERENCE**. Give Finance the two reported line keys and the baseline and candidate amounts. Check the source journal and any authorised adjustments before deciding whether to accept the recovery point. An empty scoped extract or a duplicate journal-line key makes the comparison inconclusive. Confirm the extracts are complete before interpreting missing rows as data loss.

## Adapt it to your EBS environment

1. Pick one closed period and a small number of accounts. Retain the approved EBS Detail Trial Balance period activity and a matching posted actual journal-line extract. Record the ledger, currency, period, and effective cutoff. Store the baseline where the application and its administrators cannot replace it.
2. Map `ebs_gl_posted_actual_lines_v` to an approved reporting view or export with the columns used by [check.sql](check.sql). Use the complete account combination and a journal ID and line number that remain stable across the two snapshots. Map debit and credit separately, using zero for an empty amount on the opposite side. Preserve the ledger currency's precision and bind the same ledger, period, and currency for both runs.
3. Run the check using a dedicated read-only identity against an approved reporting environment or recovery copy. Review the execution plan and expected data volume before using it in production. Investigate unexpected differences against the approved close or another independent record. A match gives evidence for the journal fields and cutoff compared.

See the [Oracle E-Business Suite General Ledger reports](https://docs.oracle.com/cd/E26401_01/doc.122/e48748/T312864T314710.htm) and the [Oracle cyber recovery vault validation guidance](https://docs.oracle.com/en/solutions/cyber-recovery-vault/index.html).
