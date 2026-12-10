# Hyperion Essbase
 
This repository is dedicated to the migration or upgrade of Hyperion Enterprise Performance Management (EPM) and Essbase solutions to Oracle Cloud Infrastructure (OCI). The intent is to support professionals and organizations transitioning their EPM and Essbase environments to OCI by providing an extensive array of essential resources.

These resources aim to offer guidance throughout your migration, enabling you to make informed decisions. Utilize these assets to streamline your migration process and ensure a smooth transition to the OCI platform.

Explore these materials to enhance your migration strategy. We appreciate your participation and are committed to supporting your cloud migration journey.

Reviewed: 09.12.2026
 
# Table of Contents
 
- [Hyperion Essbase](#hyperion-essbase)
- [Table of Contents](#table-of-contents)
  - [Release notes](#release-notes)
  - [Disaster recovery and cyber recovery](#disaster-recovery-and-cyber-recovery)
  - [Team Publications](#team-publications)
  - [Useful Links](#useful-links)
- [License](#license)
 
# Release notes

- [Oracle Hyperion EPM System 11.2.27](https://docs.oracle.com/en/applications/enterprise-performance-management/11.2/rmocr/index.html) bundles Essbase 21.8.3. Check the upgrade path from your source release, validate external directory connections, and inventory any Profitability and Cost Management Detailed applications. Existing Detailed applications become inaccessible after upgrading to 11.2.27.
- [Standalone Oracle Essbase 26.1.1 (December 2026)](https://blogs.oracle.com/autonomous-ai-database/oracle-essbase-26-1-1-is-now-available-deploy-it-your-way) is available as an OCI Marketplace stack or as an independent installation. If your administration procedures use Essbase Administration Services Lite, plan the move to the Essbase web interface before an upgrade to 26.x.

# Disaster recovery and cyber recovery

- [Design a Hyperion EPM topology for OCI Full Stack Disaster Recovery](https://docs.oracle.com/en/solutions/epm-dr-arch-oci/index.html) and [automate EPM recovery](https://docs.oracle.com/en/learn/fsdr-integration-epm/) using Oracle's architecture and implementation guides.
- [Essbase cross-region disaster recovery](https://blogs.oracle.com/cloud-infrastructure/essbase-on-oci-crossregion-disaster-recovery) describes a recovery pattern for Essbase on OCI.
- [OCI cyber recovery vault architecture](https://docs.oracle.com/en/solutions/cyber-recovery-vault/index.html) provides shared guidance for retaining and testing recovery copies in a separate tenancy. See the [reference implementation](https://github.com/oracle-devrel/oci-cyber-recovery-tenancy) for example OCI infrastructure and restore automation.

# Team Publications

- [Hyperion and Essbase deployment decision tree](hyperion-essbase-decision-tree/), [Hyperion discovery questionnaire](hyperion-discovery-questionnaire/), and [Essbase discovery questionnaire](essbase-discovery-questionnaire/) help identify the target deployment and its dependencies.
- [Automated cyber recovery on OCI](https://docs.oracle.com/en/solutions/oci-automated-cyber-recovery/index.html) illustrates a backup and restore architecture.

# Useful Links


- [Essbase AI Query - Talk to your data (April 2026)](https://blogs.oracle.com/autonomous-ai-database/talk-to-your-data-introducing-essbase-ai-query)
- [EPM Architecture Center](https://docs.oracle.com/en/solutions/deploy-hyperion-oci/index.html)
    - Reference architecture for EPM on OCI, including high availability (HA) and disaster recovery (DR) solutions.
- [Hyperion on OCI: A validated solution guide](https://www.oracle.com/a/ocom/docs/cloud/hyperion-epm-on-oci-validated-solution-guide.pdf)
    - Technical brief for reference EPM deployment on OCI.
- [Oracle Essbase 21C](https://docs.oracle.com/en/database/other-databases/essbase/21/index.html)
    - Essbase 21 C resources: getting started, deployment guides, development resources and community links.  
- [EPM Continuous Innovation](https://www.oracle.com/a/ocom/docs/support/hyperion-epm-announcement.pdf)
    - Statement on continuous innovation and support for Hyperion EPM System until at least 2033.
- [Migrate Essbase applications to OCI](https://docs.oracle.com/en/database/other-databases/essbase/21/essad/migrate-essbase-latest-cloud-version.html). See My Oracle Support Doc ID 2953767.1 for the Oracle Analytics Cloud Essbase Classic end-of-life notice (sign-in required).
- [OCI Cost Estimator](https://www.oracle.com/uk/cloud/costestimator.html)
    - Estimate the cost of your OCI environment.
- [EPM & BI Proactive Support Blog](https://blogs.oracle.com/proactivesupportepm/)
    - Blog with the latest news for Oracle EPM and BI products.
- [EPM Certification Matrices](https://www.oracle.com/middleware/technologies/bi-foundation/hyperion-supported-platforms.html)
    - This page contains links to the documents providing supported platform information for Oracle Enterprise Performance Management System products.


# License
 
Copyright (c) 2026 Oracle and/or its affiliates. 
 
Licensed under the Universal Permissive License (UPL), Version 1.0. 

See [LICENSE](../../../../LICENSE.txt) for more details.
