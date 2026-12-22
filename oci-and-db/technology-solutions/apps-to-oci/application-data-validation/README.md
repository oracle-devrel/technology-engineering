# Application data validation

These examples are for application administrators who need to improve cyber protection or prepare for a recovery drill. They show how to check that the business records your users rely on are still present and have the values you expect.

Review Date: 10.12.2026

## Why check the data?

A restore can bring an application back online with records that were already changed, deleted, or duplicated before the backup was taken. Starting the application and signing in tell you it is reachable. Comparing a few important business records with an approved reference helps you and the business owner decide whether the recovered copy is ready to use.

## When and how to use these examples

1. **Before a drill or incident**, choose a small business process with the application owner. For example, select posted journals for one closed accounting period. Retain an approved extract together with its scope and cutoff. Keep that reference somewhere it can still be accessed if production is unavailable and where the systems being checked cannot replace it.
2. **After restoring a copy**, read the same records in the isolated recovery environment. Compare them with the approved reference before reconnecting integrations or returning the application to users.
3. **During normal operations**, repeat a scoped, read-only check on a closed period or completed batch to identify unexpected changes. Confirm both extracts cover the same scope. Have the business owner review differences against approved changes and independent records.

A match gives evidence for the records and cutoff you checked. Missing records, changed values, and incomplete extracts each need a different response. Record what you compared and who reviewed the result so that it can support a recovery decision. [Oracle cyber recovery vault validation guidance](https://docs.oracle.com/en/solutions/cyber-recovery-vault/index.html)

## Start with E-Business Suite

The [EBS General Ledger demo](ebs/) is an offline Python example with two synthetic data files. Run it to see how account totals can match while individual journal lines differ. Its README explains the result and how to adapt the check to an approved EBS reporting view. Start with the example as written, then ask your Finance owner which ledger, accounts, and journal fields matter for your recovery exercise.

## License

Copyright (c) 2026 Oracle and/or its affiliates. Licensed under the Universal Permissive License (UPL), Version 1.0. See the [repository license](../../../../LICENSE.txt).
