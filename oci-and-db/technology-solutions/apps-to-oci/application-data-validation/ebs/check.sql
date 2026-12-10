-- Copyright (c) 2026 Oracle and/or its affiliates.
-- SPDX-License-Identifier: UPL-1.0

WITH scoped_lines AS (
    SELECT account_key, journal_id, line_number, accounted_dr_minor, accounted_cr_minor
    FROM ebs_gl_posted_actual_lines_v
    WHERE ledger_id = :ledger_id
      AND period_name = :period_name
      AND currency_code = :currency_code
)
SELECT 'account' AS check_level,
       account_key,
       NULL AS journal_id,
       NULL AS line_number,
       COUNT(*) AS line_count,
       SUM(accounted_dr_minor) AS debit_minor,
       SUM(accounted_cr_minor) AS credit_minor
FROM scoped_lines
GROUP BY account_key
UNION ALL
SELECT 'journal_line',
       account_key,
       journal_id,
       line_number,
       NULL,
       accounted_dr_minor,
       accounted_cr_minor
FROM scoped_lines
ORDER BY check_level, account_key, journal_id, line_number;
