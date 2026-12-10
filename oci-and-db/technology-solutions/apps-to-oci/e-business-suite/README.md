# E-Business Suite Migration

Hosting critical Oracle applications on-premises can be challenging in terms of Capital Expenditure of on-premises hardware. Additionally, non-standardized infrastructure is susceptible to
security threats and slow performance. Oracle Cloud Infrastructure (OCI) offers a suite of migration, provisioning, and management tools to expedite their transition to the cloud.

This solution guide provides a starting point for the Partners/Managed Service Providers/Consultants to understand the key technical requirements and existing business challenges that need to be addressed as part of the migration.

Review Date: 09.12.2026
 
# Table of Contents

1. [Release notes](#release-notes)
2. [Disaster recovery and cyber recovery](#disaster-recovery-and-cyber-recovery)
3. [Team Publications](#team-publications)
4. [Useful Links](#useful-links)

# Release notes

- [EBS Cloud Manager 26.1.0 (December 2026)](https://blogs.oracle.com/ebsandoraclecloud/major-new-ebs-cloud-manager-release-26-1-0-now-available) adds support for Oracle AI Database 26ai on OCI Compute, the `VM.BaseDB.x86` shape, custom application-tier installation users and directories, and non-default identity domains for new Cloud Manager deployments. Check the supported configuration for your target database service and provisioning method.
- [Next Generation Technology Stack for EBS 12.2 (November 2026)](https://blogs.oracle.com/ebstech/next-generation-technology-stack-for-ebs-12-2-now-available) introduces Fusion Middleware 14.1.2 and Java 17. Run the readiness checker and validate the update in non-production. The announcement lists disaster recovery, database TCPS, and Cloud Manager lifecycle management for this stack as planned capabilities. Check their availability before scheduling a production rollout.
- [October 2026 Oracle Database 19c RU certification for EBS 12.2](https://blogs.oracle.com/ebsandoraclecloud/ebs-12-2-on-19c-cloud-procedures-certified-for-october-2026-ru) covers upgrade, migration, business continuity, and cloning procedures with RU 19.33 on the listed Oracle Database Cloud Services in commercial regions. Use the procedure for your database service.

# Disaster recovery and cyber recovery

- [Automate multi-node EBS recovery with OCI Full Stack Disaster Recovery](https://docs.oracle.com/en/learn/full-stack-dr-integration-ebs-multi/) shows how to orchestrate switchover, failover, and drills using custom application steps after the cross-region EBS environment is configured for DR.
- [EBS Cloud Backup Module guide](cyber-recovery-solution/) covers Oracle Database backups to OCI Object Storage. For a separate recovery tenancy, see the [OCI Cyber Recovery reference implementation](https://github.com/oracle-devrel/oci-cyber-recovery-tenancy) and the [OCI cyber recovery vault architecture](https://docs.oracle.com/en/solutions/cyber-recovery-vault/index.html).
- [EBS journal activity validation demo](../application-data-validation/ebs/) compares synthetic General Ledger extracts and shows how journal-line changes can leave account totals unchanged.

# Team Publications

- [EBS discovery questionnaire](../discovery-questionnaire/), [EBS starter pack](ebs-starterpack/), and [XTTS database migration guidance](ebs-xtts-db-migration/) cover discovery, design, and migration planning.

- [Deploy EBS with Palo Alto and Exadata Cloud Service](https://docs.oracle.com/en/solutions/deploy-ebs-pa-exacs/index.html)
    - This reference architecture describes a highly-available multi-node deployment wherein Oracle E-Business Suite (EBS) Database is running on Oracle Exadata Cloud Services. 

- [Manage multiple EBS Customers across tenancies](https://docs.oracle.com/en/solutions/manage-ebs-tenancies/index.html)
    - This reference architecture describes how two different Oracle EBS workloads can be managed across tenancies. This use case is prevalent among managed service providers (MSPs) who implement EBS workloads for multiple customers across tenancies.
 
# Useful Links

- [EBS on OCI Blog Link](https://blogs.oracle.com/ebsandoraclecloud/)
- [EBS Documentation Link](https://www.oracle.com/technical-resources/documentation/applications-doc.html)
- [EBS to OCI Manual Migration Documents Available](https://blogs.oracle.com/ebsandoraclecloud/ebs-to-oci-manual-migration-documents-available)
- [Oracle A-team Blog](https://blogs.oracle.com/ateam/)

## LiveLabs (Oracle Workshop)

- [Oracle tools and technologies workshops - search for EBS](https://livelabs.oracle.com/ords/r/dbpm/livelabs/home)

# License

Copyright (c) 2026 Oracle and/or its affiliates.

Licensed under the Universal Permissive License (UPL), Version 1.0.

See [LICENSE](../../../../LICENSE.txt) for more details.
