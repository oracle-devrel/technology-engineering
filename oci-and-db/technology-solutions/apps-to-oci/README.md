# Oracle Apps to OCI

Use this collection to assess, migrate, and operate Oracle applications on Oracle Cloud Infrastructure (OCI). Start with the assets for your workload, or use the resilience resources to plan and test recovery.

Review Date: 09.12.2026

## Workload index

| Workload | Start here |
| --- | --- |
| Oracle E-Business Suite | [Discovery questionnaire](discovery-questionnaire/) and [migration assets](e-business-suite/), including the starter pack and cross-platform transportable tablespaces (XTTS) database migration guidance. |
| Oracle Hyperion EPM and Essbase | [Discovery, deployment decisions, architecture diagrams, and DR guidance](hyperion-essbase/). |
| JD Edwards EnterpriseOne | [Starter pack and reference architectures](jd-edwards/). |
| PeopleSoft | [Starter pack and reference architectures](peoplesoft/). |
| Siebel CRM | [Discovery questionnaire, migration decision tree, and architecture diagrams](siebel/). |
| Oracle Industries Applications | [Industry workload assets](giu/), including [Oracle Financial Services and FLEXCUBE](giu/financial-services/). |

## News

- **E-Business Suite 12.2** — The Next Generation Technology Stack introduces Fusion Middleware 14.1.2 and Java 17. See the [EBS page](e-business-suite/#release-notes) for rollout considerations on OCI.
- **Hyperion EPM 11.2.27 and standalone Essbase 26.1.1** — See the [Hyperion and Essbase page](hyperion-essbase/#release-notes) for the bundled Essbase version and the separate Marketplace release.
- **PeopleSoft Cloud Manager Image 22** — Oracle provides an update that enables the Middleware Deployment Package in Cloud Manager. See the [PeopleSoft page](peoplesoft/#release-notes) for details.
- **JD Edwards EnterpriseOne Release 26** — See the [JD Edwards page](jd-edwards/#release-notes) for the Tools release and One-Click Provisioning guidance for Oracle AI Database 26ai.
- **Siebel CRM 26.11** — See the [Siebel page](siebel/#release-notes) for the release notes and Bookshelf.

## Shared OCI guidance

- [Post-quantum transition for Oracle Database](https://blogs.oracle.com/database/start-your-post-quantum-transition-with-oracle-database-today) explains how to use Oracle Data Safe to inventory encryption settings and certificates, prioritize remediation, and plan adoption of TLS 1.3 with post-quantum key exchange. Check the database, client, and application prerequisites for your workload before changing its TLS configuration.
- [OCI Full Stack Disaster Recovery](../full-stack-disaster-recovery/) collects DR orchestration examples and drill guidance. See the workload pages for application-specific patterns.
- [OCI Cyber Recovery](https://github.com/oracle-devrel/oci-cyber-recovery-tenancy) provides Terraform and example scripts for backup and restore using a separate recovery tenancy.

## License

Copyright (c) 2026 Oracle and/or its affiliates.

Licensed under the Universal Permissive License (UPL), Version 1.0.

See [LICENSE](../../../LICENSE.txt) for more details.
