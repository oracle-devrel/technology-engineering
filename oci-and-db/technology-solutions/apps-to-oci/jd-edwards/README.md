# JD Edwards EnterpriseOne Migration

Hosting critical Oracle applications on-premises can be challenging in terms of Capital Expenditure of on-premises hardware. Additionally, non-standardized infrastructure is susceptible to security threats and slow performance. Oracle Cloud Infrastructure (OCI) offers a suite of migration, provisioning, and management tools to expedite their transition to the Cloud.

Contrary to the belief that database-intensive workloads like JD Edwards often don’t go the route of traditional cloud deployment due to concerns about cost, performance, re-architecting, compatibility, and expertise, most on-premises JD Edwards EnterpriseOne deployments can be migrated to run on OCI without significant configuration, integration, or business process changes. Additionally, it results in an implementation that is more flexible, reliable, higher performance, and lower cost than either on-premises or other cloud approaches.

This solution guide provides a starting point for the Partners/Managed Service Providers/Consultants to understand the key technical requirements and existing business challenges that need to be addressed as part of the migration.

Review Date: 09.12.2026
  
# Table of Contents

1. [Release notes](#release-notes)
2. [Disaster recovery](#disaster-recovery)
3. [Useful Links](#useful-links)

 
# Release notes

- [JD Edwards EnterpriseOne Release 26](https://docs.oracle.com/cd/E84502_01/learnjde/release26.html) introduced Applications Update 26 and Tools 9.2.26. Its Move and Improve toolkit helps move an existing environment into an updated target. The [January update](https://docs.oracle.com/cd/E84502_01/learnjde/release26-january-update.html) adds Oracle AI Database 26ai support for specific [One-Click Provisioning configurations](https://docs.oracle.com/en/applications/jd-edwards/one-click-provisioning/9.2/eoild/supported-software-versions-lc.html).
- [EnterpriseOne Tools 9.2.26.6](https://docs.oracle.com/en/applications/jd-edwards/cross-product/9.2/eotup/understanding-encryption-updates-for-selected-enterpriseone-tables.html) uses the EnterpriseOne site key to protect sensitive values in selected tables. Older Tools releases cannot decrypt values saved with the new method. Include this compatibility check and the site key in migration, rollback, and recovery planning.

# Disaster recovery

- [Configure JD Edwards disaster recovery with OCI Full Stack Disaster Recovery](https://docs.oracle.com/en/solutions/config-jde-dr-fsdr/index.html) describes the application architecture, configuration, and implementation for orchestrating recovery on OCI.

# Useful Links

- [JD Edwards starter pack](jde-starterpack/) for workload discovery and architecture planning.
- [Learn JD Edwards Portal](https://docs.oracle.com/cd/E84502_01/learnjde/index.html)
- [JD Edwards Documentation](https://docs.oracle.com/en/applications/jd-edwards/index.html)
- [Strategies to maximize your JD Edwards investment in the cloud](https://blogs.oracle.com/cloud-infrastructure/strategies-to-maximize-your-jd-edwards-investment-in-the-cloud)

## Architecture Center Publications

- [Deploy Oracle JD Edwards applications in the cloud](https://docs.oracle.com/en/solutions/learn-architecture-deploy-jd-edwards/index.html)
- [Learn about migrating JD Edwards EnterpriseOne to Oracle Cloud](https://docs.oracle.com/en/solutions/learn-value-migrate-jde-to-oci/index.html)

    ## LiveLabs (Oracle Workshop)

- [Oracle tools and technologies workshops - search for JDE](https://livelabs.oracle.com/ords/r/dbpm/livelabs/home)


# License

Copyright (c) 2026 Oracle and/or its affiliates.

Licensed under the Universal Permissive License (UPL), Version 1.0.

See [LICENSE](../../../../LICENSE.txt) for more details.
