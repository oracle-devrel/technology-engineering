# PeopleSoft Migration

Hosting critical Oracle applications on-premises can be challenging in terms of Capital Expenditure of on-premises hardware. Additionally, non-standardized infrastructure is susceptible to security threats and slow performance. Oracle Cloud Infrastructure (OCI) offers a suite of migration, provisioning, and management tools to expedite their transition to the Cloud.

Oracle Cloud offers a set of core infrastructure capabilities like elastic compute and storage to provide customers the ability to run their business-critical PeopleSoft applications on OCI. When you run PeopleSoft on OCI, you get your unique configuration of PeopleSoft applications, customizations, and data while cutting operational costs and increasing automation, speed, and agility.

This solution guide provides a starting point for the Partners/Managed Service Providers/Consultants to understand the key technical requirements and existing business challenges that need to be addressed as part of the migration.


Review Date: 09.12.2026
  
# Table of Contents

1. [Release notes](#release-notes)
2. [Disaster recovery](#disaster-recovery)
3. [Useful Links](#useful-links)


# Release notes

- [PeopleTools 8.63 on OCI](https://blogs.oracle.com/peoplesoft/peopletools-863-generally-available) can be downloaded to the OCI repository through Cloud Manager Image 22. The release adds SAML 2.0 and time-based one-time passwords. Include sign-in, batch processing, and integrations in your post-upgrade tests.
- [PeopleSoft Cloud Manager Image 22](https://blogs.oracle.com/peoplesoft/announcing-cloud-manager-image-22) adds node-level OS image selection and database templates for Exadata on Dedicated Infrastructure. Oracle also published a PeopleSoft Release Patchset (PRP) that [enables the Middleware Deployment Package](https://blogs.oracle.com/peoplesoft/first-middleware-dpk-is-available) in Cloud Manager.
- [PeopleSoft HCM Image 56 (November 2026)](https://blogs.oracle.com/peoplesoft/peoplesoft-hcm-image-56-highlights) uses PeopleTools 8.63 capabilities such as smarter search in recruiting and navigation. Review the HCM image and PeopleTools update separately when planning adoption.

# Disaster recovery

- [Automate recovery for a single-instance PeopleSoft deployment with OCI Full Stack Disaster Recovery](https://docs.oracle.com/en/learn/full-stack-dr-integration-psft/) shows how to customize switchover and failover plans for the database, application and web tiers, and Process Scheduler.

# Useful Links

- [PeopleSoft starter pack](psft-starterpack/) for workload discovery and architecture planning.
- [PeopleSoft Documentation Portal](https://docs.oracle.com/en/applications/peoplesoft/index.html)
- [PeopleSoft on OCI FAQ](https://docs.oracle.com/cd/E52319_01/infoportal/peoplesoft_cloud_faq.html)
- [PeopleSoft Blog](https://blogs.oracle.com/peoplesoft/)
- [PeopleSoft Cloud Manager for OCI](https://docs.oracle.com/cd/E52319_01/infoportal/cloudmgr.html)

## Architecture Center Publications

- [Deploy Oracle PeopleSoft applications in the cloud](https://docs.oracle.com/en/solutions/deploy-psft-oci/index.html)
    - This reference architecture discusses the deployment of PeopleSoft on OCI when customers are not yet ready to use the SaaS offering because of deep customization, integration, or control requirements. 

## LiveLabs (Oracle Workshop)

- [Oracle tools and technologies workshops - search for PeopleSoft](https://livelabs.oracle.com/ords/r/dbpm/livelabs/home)


# License

Copyright (c) 2026 Oracle and/or its affiliates.

Licensed under the Universal Permissive License (UPL), Version 1.0.

See [LICENSE](../../../../LICENSE.txt) for more details.
