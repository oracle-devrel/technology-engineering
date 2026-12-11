# Oracle Financial Services applications

Use these resources to assess Oracle Financial Services workloads on Oracle Cloud Infrastructure (OCI), including the database, middleware, and interfaces that support FLEXCUBE Universal Banking.

Reviewed: 09.12.2026

# Table of Contents

1. [Release notes](#release-notes)
2. [Team Publications](#team-publications)
3. [Useful Links](#useful-links)

# Release notes

- [Oracle FLEXCUBE Universal Banking 14.9.0.0.0 (August 2026)](https://docs.oracle.com/cd/G60251_01/relnotes.html) lists WebLogic Server 14.1.2, JDK 17, and Oracle Database 19.29 in its release tech stack. Use the release-specific installation and upgrade guidance to check middleware, database, and interfaces before sizing or upgrading on OCI.
- For environments on 14.8, check [Oracle FLEXCUBE Universal Banking patchsets](https://docs.oracle.com/cd/E56849_01/fcubsptsets.htm) for the applicable maintenance release. Plan upgrades for connected products, such as [Oracle Banking Payments](https://docs.oracle.com/en/industries/financial-services/banking-payments/index.html), on their own release and interoperability schedules.

# Team Publications

The reusable assets available in this repository:

- [Financial Services discovery questionnaire](financial-services-discovery-questionnaire/)
- [FLEXCUBE on OCI solution definition](flexcube-solution-definition/)

# Useful Links

- [FLEXCUBE on OCI architecture](https://docs.oracle.com/en/solutions/flexcube-oci/index.html) illustrates a highly available topology. Validate the release-specific stack and current OCI shapes before using it as a deployment design.
- [OCI Full Stack Disaster Recovery for WebLogic domains](https://docs.oracle.com/en/solutions/full-stack-dr-weblogic-platform/index.html) covers middleware orchestration. A FLEXCUBE drill also needs database, Integration Gateway, and business reconciliation checks.
- [Oracle Financial Services documentation](https://docs.oracle.com/en/industries/financial-services/index.html)
- [Oracle Applications Lifetime Support Policy](https://www.oracle.com/us/assets/lifetime-support-applications-069216.pdf)
- [Financial Services on Oracle Cloud Infrastructure](https://www.oracle.com/financial-services/cloud/)

# License

Copyright (c) 2026 Oracle and/or its affiliates.

Licensed under the Universal Permissive License (UPL), Version 1.0.

See [LICENSE](../../../../../LICENSE.txt) for more details.
