# Document Control

*ABC Company is a hypothetical company. All names, dates, sizes and other company details in this document are made-up examples. Replace them with the real customer details.*

## Version Control

| Version | Author       | Date             | Comment         |
|:--------|:-------------|:-----------------|:----------------|
| 1.0     | Alex Example | December 24, 2026 | Initial version |

## Team

| Name         | E-Mail              | Role                                      | Company |
|:-------------|:--------------------|:------------------------------------------|:-|
| Alex Example   | alex.example@example.com   | OpenShift Black Belt      | Oracle      |
| Sam Sample     | sam.sample@example.com     | Account Cloud Engineer    | Oracle      |
| Jordan Example | jordan.example@example.com | Head of Platform Services | ABC Company |
| Robin Sample   | robin.sample@example.com   | OpenShift Architect       | ABC Company |
| Taylor Example | taylor.example@example.com | Solution Architect        | Red Hat     |
| Morgan Sample  | morgan.sample@example.com  | Account Manager           | Red Hat     |

## Abbreviations and Acronyms

| Term | Meaning                                 |
|:-----|:----------------------------------------|
| OCI  | Oracle Cloud Infrastructure             |
| VCN  | Virtual Cloud Network                   |
| SL   | Security List                           |
| NSG  | Network Security Group                  |
| RT   | Route Table                             |
| CMP  | Compartment                             |
| IGW  | Internet Gateway                        |
| NGW  | NAT Gateway                             |
| SGW  | Service Gateway                         |
| VM   | Virtual Machine                         |
| BM   | Bare Metal                              |
| OCP  | OpenShift Container Platform            |
| ODF  | OpenShift Data Foundation               |
| RH   | Red Hat                                 |
| DRCC | Dedicated Region Cloud at Customer      |
| C3   | Compute Cloud @ Customer                |
| UCC  | Oracle Cloud Universal Credits          |

## Document Purpose

This document outlines a high-level solution definition for deploying the Red Hat OpenShift Container Platform on Oracle Cloud. It provides an overview of the current state, the desired future state, and a potential high-level project scope and timeline for the Lift initiative.

Throughout this document, the term "Workload" refers to the complete technical solution designed for a customer (you) within the scope of a single engagement. Details about the workloads are covered in the section [Workload Requirements and Architecture](#workload-requirements-and-architecture).

As a living document, this content will evolve over the course of the engagement, with additional sections added as needed. The final version will serve as a comprehensive handover to the Lift team.

# Business Context

ABC Company is a hypothetical manufacturing company headquartered in Frankfurt, Germany, with 2,000 employees. It runs 40 containerized business applications, including order management, warehouse management and the employee portal. All of them are used only inside the company.

These applications run on Red Hat OpenShift Container Platform in ABC Company's own data center. ABC Company is also an existing Oracle Cloud Infrastructure (OCI) customer in the OCI Frankfurt region, and a FastConnect link already connects the data center to OCI.

The data center contract ends on December 31, 2027, and ABC Company has decided to leave the data center rather than renew it. It plans to migrate its OpenShift workloads from on-premises to OCI and to complete the migration by September 30, 2027. This leaves three months before the contract ends.

The production and non-production workloads need a like-for-like platform in OCI that meets the same availability and performance requirements. ABC Company wants a migration with minimal service disruption, and wants its teams to keep the OpenShift skills, tools and processes they use today. OpenShift on OCI provides a customer-managed, flexible and scalable platform for these workloads.

## Executive Summary

ABC Company will migrate its Red Hat OpenShift platform from its Frankfurt data center to a new, customer-managed OpenShift platform in the OCI Frankfurt region. The main driver is the end of the data center contract on December 31, 2027.

The new production cluster is spread across three Availability Domains and runs in private subnets. It is built alongside the existing cluster, and applications move in waves over the FastConnect link. The source cluster stays available as a fallback until ABC Company accepts the cutover.

Because the applications stay on OpenShift, ABC Company limits the changes to its applications and keeps its existing skills. This document describes the current environment, the target architecture in OCI, and the proposed project scope.

## Workload Business Value

ABC Company has launched a data center exit program for FY27. A key objective is to reduce IT infrastructure spending by 15% by avoiding a hardware refresh and a new data center contract. Moving OpenShift to OCI supports this goal, because Oracle provides the compute, storage and network, and ABC Company pays for the capacity it uses.

The IT department also wants to respond faster to the business. New environments that take weeks to prepare on-premises today can be created on demand in OCI, and worker nodes can be added for busy periods such as the year-end order peak. Plant and warehouse teams keep using the same applications, with no change to how they work.

OpenShift on OCI is a customer-managed containerized platform that combines the strengths of both OCI and Red Hat, offering a flexible, high-performance infrastructure for hosting mission-critical containerized workloads. Key benefits include:

- **Seamless Migration:** Customers can easily migrate microservices and containerized workloads from their existing OpenShift platform to OpenShift on OCI.
- **Business Continuity and Disaster Recovery:** The platform enables the creation of business continuity plans and disaster recovery environments for containerized workloads in OCI.
- **Support for AI Modernization:** OpenShift on OCI provides a robust foundation for developing AI models and embracing modern application development.
- **Global Deployment Options:** OCI offers diverse deployment choices, including Dedicated Region Cloud at Customer (DRCC), Commercial OCI and Sovereign Regions worldwide.

Since OpenShift remains consistent across environments, no additional effort is required to migrate mission-critical applications, build disaster recovery setups, or implement new greenfield projects. OpenShift on OCI empowers customers to modernize, optimize, and innovate, all within a unified and cost-effective platform.

# Workload Requirements and Architecture

## Overview

Oracle provides comprehensive support in planning, architecting, prototyping, and managing OpenShift implementations on Oracle Cloud for various use cases. These include greenfield implementations to modernize workloads, migration of containers from existing OpenShift platforms, and establishment of disaster recovery environments.

For ABC Company, Oracle will assist in designing and deploying the target OpenShift architecture in OCI, tailored to the company’s specific business and technical requirements. Oracle’s expertise will ensure the successful setup of the environment and the necessary ecosystem around OpenShift on OCI. The implementation will take place in Oracle Cloud Infrastructure in the Germany Central (Frankfurt) region.

**Thus, the objectives of this document are to:**

1.  **Assess the Existing Architecture:** Collaboratively review the current architecture, align it with relevant OCI services focused on Red Hat OpenShift, and propose a high-level, tailored OpenShift architecture design within OCI.
2.  **Define Oracle Cloud Lift Services Scope:** Outline the scope of Oracle Cloud Lift Services to assist ABC Company in setting up the required infrastructure and deploying OpenShift based on the agreed-upon target cloud architecture in OCI.

The primary purpose of this document [Document Purpose](#document-purpose) is to outline the high-level objectives for successfully implementing Red Hat OpenShift on Oracle Cloud Infrastructure (OCI). These objectives include:

- **Architecture Guidelines:** Provide architectural guidance tailored to ABC Company’s requirements for the target OCI cloud architecture.
- **Solution Integration:** Ensure the solution aligns seamlessly with ABC Company’s existing OCI ecosystem.
- **Comprehensive OpenShift Aspects:** Address all OpenShift-related considerations, including security, networking, compute, and storage, required to implement the target cloud architecture.
- **High Availability and Resilience:** Define OpenShift-related aspects for ensuring high availability, workload uptime, and storage replication to meet operational requirements.
- **Implementation:** Implement OpenShift on OCI based on the agreed installation methodology, supported by a robust design and architecture.
- **LIFT/Consulting Services Scope:** Define the scope of Oracle LIFT or consulting services required to support ABC Company’s workload migration and deployment in OCI.

## Non-Functional Requirements

### Regulations and Compliance

At the time of this document's creation, no specific regulatory or compliance requirements have been identified. However, any data sovereignty needs can be addressed through Oracle Cloud's Dedicated Region Cloud at Customer (DRCC) or the EU Sovereign Cloud, depending on ABC Company's location and business requirements.  

### Environments

| Environment | Target Size of the OCP Cluster | Location | Scope                               |
|:------------|:-------------------------------|:---------|:------------------------------------|
| Production     | 100%                        | OCI Frankfurt | Workload - Lift/Consulting Services |
| Non-production | 100%                        | OCI Frankfurt | Workload - Lift/Consulting Services |

### High Availability and Disaster Recovery Requirements

The following high availability and disaster recovery requirements have been identified

**Control Plane High Availability:**
  - At least three master nodes to ensure redundancy and fault tolerance for the control plane.
  - Use an external load balancer to distribute API traffic across the master nodes.

**Application Node High Availability:**
  - Multiple worker nodes to distribute workloads and prevent single points of failure.

**Storage Redundancy:**
  - Highly available storage solutions, such as OpenShift Data Foundation, OCI Block Storage or a third-party option like Portworx.
  - Dynamic storage provisioning to handle storage needs seamlessly.

**Network Availability:**
  - Redundant network paths and a load balancer to manage ingress traffic.

**Disaster Recovery:**
  - Backup and DR for etcd, application data, and configuration.

**Scaling:**
  - Pod autoscaling to manage workload demands dynamically.
  - OCP cluster autoscaling for worker nodes to handle peak loads efficiently.

### Cluster Monitoring and Scaling Requirements

**Cluster Monitoring and Self-Healing:**
  - Monitoring and alerting for OpenShift in OCI.
  - Automated failover and self-healing mechanisms.



### Security Requirements

At the time of writing, no security requirements have been specified.

## Current State Architecture

The current state architecture covers the current OpenShift architecture.

### Current State Red Hat OpenShift Architecture

ABC Company currently operates its environment in a data center located in Frankfurt, Germany, on x86 servers. The Red Hat OpenShift cluster nodes run as virtual machines (VMs). A 1 Gbps FastConnect link connects the data center to OCI.

**The current OpenShift cluster consists of:**

-   Red Hat OpenShift cluster running version 4.18
    -  3 dedicated master nodes for the control plane
    -  6 worker nodes for the pods and containers
-   Storage architecture
    - Storage array with block volumes and NFS shares
    - Persistent volumes with RWO and RWX access modes
-   Image registry
-   Monitoring using Prometheus and Grafana.

Below is the current high-level architecture of the customer's on-premises OpenShift environment.

<a href="images/current_state.png"><img src="images/current_state.png" alt="Current State Architecture" width="800"></a>

*Click the diagram to enlarge it. Use the Back button to return.*

**Resource allocation for the OpenShift Clusters:**

| Environment | # Master Nodes | # Worker Nodes | vCPUs Per Node | Memory GB Per Node | Storage GB Per Node | Shared Storage in GB | Scope |
|:------------|:---------------|:---------------|:---------------|:-------------------|:--------------------|:---------------------|:-|
| Production     | 3              | 6              | 16             | 64                 | 300                 | 4096                 | Migrate |
| Non-production | 3              | 3              | 8              | 32                 | 200                 | 1024                 | Migrate |

- **Operating System:** Red Hat Enterprise Linux CoreOS (RHCOS)
- **Database Systems:** PostgreSQL, running in containers
- **Red Hat Subscriptions:** Red Hat OpenShift Container Platform

## Future State Architecture

### Mandatory Security Best Practices

ABC Company prioritizes the security of its Oracle Cloud Infrastructure (OCI) environment and data.

The following table lists OCI security best practices for establishing a secure foundation in new and existing tenancies. ABC Company should implement these practices before deploying the Workload defined in this document.

Workload-related security requirements and settings like tenancy structure, groups, and permissions are defined in the respective chapters.

Any deviations from these recommendations needed for the scope of this document will be documented in the chapters below. They must be approved by ABC Company.

ABC Company is responsible for implementing and maintaining the security controls listed in the table.

<table>
<thead>
<tr class="header">
<th>CATEGORY</th>
<th>TOPIC</th>
<th>DETAILS</th>
</tr>
</thead>
<tbody>
<tr class="odd">
<td>User Management</td>
<td>IAM Default Domain</td>
<td><p>Multi factor authentication (MFA) should be enabled and enforced for every non-federated OCI user account.</p>
<ul>
<li>For configuration details, see <a href="https://docs.oracle.com/en-us/iaas/Content/Identity/mfa/understand-multi-factor-authentication.htm">Managing Multi-Factor Authentication</a>.</li>
</ul>
<p>In addition to enforcing MFA for local users, Adaptive Security will be enabled to track each user's risk score in the Default Domain.</p>
<ul>
<li>For configuration details, see <a href="https://docs.oracle.com/en-us/iaas/Content/Identity/adaptivesecurity/overview.htm">Managing Adaptive Security and Risk Providers</a>.</li>
</ul></td>
</tr>
<tr class="even">
<td></td>
<td>OCI Emergency Users</td>
<td><p>The tenancy should have no more than <strong>three</strong> non-federated OCI emergency user accounts. Each account should meet the following requirements:</p>
<ul>
<li>Use a username that does not match any username in the customer’s enterprise identity management system</li>
<li>Assign the account to an individual.</li>
<li>Use a recovery email address that differs from the primary email address.</li>
<li>Enable only the <strong>Local Password</strong> capability.</li>
<li>Enable and enforce MFA as described under <strong>IAM Default Domain</strong>.</li>
</ul></td>
</tr>
<tr class="odd">
<td></td>
<td>OCI Administrators</td>
<td><p>OCI Administrators who perform day-to-day operations are managed by the Customer’s Enterprise Identity Management System. This system is federated with the IAM Default Domain following these configuration steps:</p>
<ul>
<li>Federation Setup</li>
<li>User Provisioning</li>
<li>For configuration guidance with major Identity Providers, see the OCI IAM Identity Domain tutorials.</li>
</ul></td>
</tr>
<tr class="even">
<td></td>
<td>Application Users</td>
<td>Application users, such as OS, database, or PaaS users are not managed in the IAM Default Domain but either directly or in dedicated identity domains. These identity domains and users are covered in the Workload design. For additional information, see <a href="https://docs.oracle.com/en-us/iaas/Content/cloud-adoption-framework/iam-security-structure.htm">Design Guidance for IAM Security Structure</a>.</td>
</tr>
<tr class="odd">
<td>Cloud Posture Management</td>
<td>OCI Cloud Guard</td>
<td><p>OCI Cloud Guard will be enabled at the root compartment of the tenancy home region. This configuration automatically covers new regions and compartments added to the tenancy. It will use the Oracle Managed Detector and Responder recipes at the beginning and can be customized by the Customer to fulfill the Customer’s security requirements.</p>
<ul>
<li>For configuration details, see <a href="https://docs.oracle.com/en-us/iaas/cloud-guard/using/part-start.htm">Getting Started with Cloud Guard</a>. Customization of the Cloud Guard Detector and Responder recipes to fit the Customer’s requirements is highly recommended. Plan these changes carefully.</li>
<li>For configuration details, see <a href="https://docs.oracle.com/en-us/iaas/cloud-guard/using/part-customize.htm">Customizing Cloud Guard Configuration</a>.</li>
</ul></td>
</tr>
<tr class="even">
<td></td>
<td>OCI Vulnerability Scanning Service</td>
<td><p>In addition to OCI Cloud Guard, the OCI Vulnerability Scanning Service will be enabled at the root compartment in the home region. This service provides vulnerability scanning of all Compute instances once they are created.</p>
<ul>
<li>For configuration details, see <a href="https://docs.oracle.com/en-us/iaas/scanning/home.htm">Vulnerability Scanning</a>.</li>
</ul></td>
</tr>
<tr class="odd">
<td>Monitoring</td>
<td>SIEM Integration</td>
<td>Continuous monitoring of OCI resources is key for maintaining the required security level. See <a href="https://docs.oracle.com/en-us/iaas/Content/cloud-adoption-framework/siem-integration.htm">Design Guidance for SIEM Integration</a> to implement integration with the existing SIEM system.</td>
</tr>
<tr class="even">
<td>Additional Services</td>
<td>Budget Control</td>
<td><p>OCI Budget Control provides timely notification about changes in spending against the tenancy's budget. It will be configured to quickly identify unexpected usage of the tenancy.</p>
<ul>
<li>For configuration details, see <a href="https://docs.oracle.com/en-us/iaas/Content/Billing/Tasks/managingbudgets.htm">Managing Budgets</a>.</li>
</ul></td>
</tr>
</tbody>
</table>

### OCI Secure Landing Zone Architecture for OpenShift

The OpenShift architecture heavily relies on core OCI infrastructure services, including compute, storage, and networking, and adheres to the recommended guidelines for implementing the Oracle Enterprise Landing Zone v2 architecture.

To ensure best practices for integrating the OCI landing zone with the OpenShift architecture, refer to the guidelines provided in the [Oracle Enterprise Landing Zone v2 Architecture](https://docs.oracle.com/en-us/iaas/Content/cloud-adoption-framework/landing-zone-v2.htm).

The landing zone for OpenShift is included in the target architecture diagrams in the next section, [OpenShift Architecture in OCI](#openshift-architecture-in-oci). They apply the security guidelines at the compartment level, with a network compartment for the hub VCN and firewall, and a separate compartment for OpenShift. Users, groups, and the necessary IAM policies are configured to ensure proper segregation between various OpenShift Container Platform (OCP) clusters and other OCI resources. 

OCI provides complete automation for deploying OpenShift clusters using the Assisted Installation method. With this approach, Terraform scripts automatically provision the OpenShift infrastructure resources within a dedicated VCN and compartment, ensuring alignment with OCI security best practices and landing zone guidelines. The link to the Terraform resource manager stack can be found here [OCI OpenShift Quickstart](https://github.com/oracle-quickstart/oci-openshift).

### OpenShift Architecture in OCI

Red Hat OpenShift Container Platform is a cloud-based Kubernetes container platform. Red Hat, in partnership with OCI, supports running cluster workloads on the OCI platform. Cluster infrastructure consists of several compute instances running Red Hat Enterprise Linux CoreOS (RHCOS), along with the networking, load balancing and routing required to move network traffic in and out of the cluster.
OCI supports Red Hat OpenShift 4.13 and later, as well as OpenShift 5. 

High availability architecture for OpenShift on OCI.

The following diagram shows the high availability target architecture for ABC Company, including the landing zone.

<a href="images/target.png"><img src="images/target.png" alt="Target architecture" width="800"></a>

*Click the diagram to enlarge it. Use the Back button to return.*

The second diagram shows the same architecture with OpenShift Virtualization. Virtual machines run next to the application pods, on bare metal worker nodes.

<a href="images/target_virtualization.png"><img src="images/target_virtualization.png" alt="Target architecture with OpenShift Virtualization" width="800"></a>

*Click the diagram to enlarge it. Use the Back button to return.*

The architecture has the following components:

- **Virtual Cloud Network:** A virtual cloud network (VCN) dedicated to OpenShift infrastructure on virtual machines and bare metal instances. Traffic is routed to the VCN assigned to the cluster compute nodes. Within the VCN's public subnet, an external Load Balancer routes traffic to the control plane (master) nodes of the cluster, which sit within a private subnet. The external load balancer can also be deployed in a private network, for greater isolation and security. This is the option used for ABC Company, as shown in the diagrams.
- **Private Subnet:** For control plane and compute nodes.  
- **Control Plane Nodes:** OpenShift control plane VMs/BMs in a private subnet. 
- **Compute Nodes:** OpenShift worker nodes in a private subnet
- **OCI Load Balancers:** Internal and external load balancers distribute application and ingress traffic.
- **DNS Resolution:** OCI DNS resolves fully qualified domain names (FQDNs) for OpenShift components, including applications, load balancers, and compute nodes.
- **Block Storage:** OCI Block Storage provides boot volumes for control plane and compute nodes. 
- **CSI Operator for Block Storage:** The Container Storage Interface (CSI) operator integrates OpenShift with OCI Block Storage and enables the creation of PersistentVolumes and PersistentVolumeClaims resources. 
- **Cloud Controller Manager:** Cloud controller manager (CCM) offers OCI platform integration with OpenShift. 

### OpenShift Installation Options

Oracle offers an automated path for provisioning the cluster infrastructure that uses the Red Hat Assisted Installer.
Oracle recommends the Red Hat Assisted Installer for most users, as it provides an automated and streamlined solution for provisioning cluster infrastructure.
For users who prefer a manual setup, need to use custom automation tools, or operate in disconnected environments, Oracle also supports the Agent-based Installer, offering greater flexibility to meet diverse deployment requirements, while still supporting Terraform scripts. The following options are available for installing OpenShift on OCI. **Click an option to expand it and see an animation of the installation, step by step.** Click it again to close it.

<details>
<summary><b>Assisted Installer (used for ABC Company)</b> – Oracle's recommendation for most customers. Needs internet access to the Red Hat console. <i>Click to show or hide the workflow.</i></summary>

Assisted Installer, from the Red Hat console to a running cluster.

![Assisted Installer workflow: define the cluster and generate the ISO in the Red Hat console, upload it and run the stack in OCI, copy the manifest back, then install](images/assisted-installer.gif)

</details>

<details>
<summary><b>Agent-based Installer, connected</b> – For more control or custom automation. Needs internet access. <i>Click to show or hide the workflow.</i></summary>

Agent-based Installer with internet access.

![Connected Agent-based Installer workflow: first stack run, copy the outputs, create the ISO on a workstation, upload it, second stack run, automatic installation](images/agent-connected.gif)

</details>

<details>
<summary><b>Agent-based Installer, disconnected</b> – For clusters without internet access. Needs a mirror registry and a web server. <i>Click to show or hide the workflow.</i></summary>

Agent-based Installer without internet access.

![Disconnected Agent-based Installer workflow: mirror the images, first stack run, create the ISO and rootfs on a workstation, upload them, second stack run, automatic installation](images/agent-disconnected.gif)

</details>

<details>
<summary><b>Manual installation</b> – For customers who must use their own DNS and load balancer. No OCI stack, OCI Load Balancer or OCI DNS. Works with or without internet access. <i>Click to show or hide the workflow.</i></summary>

Manual installation with your own DNS and load balancer.

![Manual installation workflow: create the network by hand, set up your own DNS and load balancer, create the ISO on a workstation, import it as a custom image, launch the nodes, automatic installation](images/manual-install.gif)

</details>

**Assisted Installer Method:**
Red Hat's Assisted Installer simplifies cluster installation with an intuitive web interface available in the Red Hat Hybrid Cloud Console. This installation method requires an active internet connection, so DRCC customers opting for this approach must ensure connectivity.

The installation workflow follows these high-level steps:

- Create a Discovery ISO: Generate the discovery ISO image in the Red Hat Hybrid Cloud Console.
- Provision Infrastructure on OCI: In the OCI Console, provision the cluster infrastructure. This involves creating a custom Red Hat ISO image for the compute nodes and using the OCI Resource Manager service to execute a Terraform script, which sets up the necessary infrastructure resources for the cluster.
- Finalize Installation: Complete the cluster configuration and installation in the Red Hat Hybrid Cloud Console.

**Agent-based Installer Method:**
Red Hat's Agent-based Installer is ideal for advanced users seeking maximum flexibility. With this method, users can create OCI resources manually in the OCI Console or use Terraform scripts or their own automation tools. This method can take longer than the Assisted Installer in some scenarios.

The Agent-based Installer supports two installation modes:
- Connected Installation: Requires an active internet connection. DRCC customers choosing this option must ensure connectivity.
- Disconnected Installation: Designed for air-gapped environments without internet access.

For a detailed overview of the workflow, expand the installation options above.

Deploying an OpenShift Container Platform cluster on OCI can involve tasks in both the Red Hat Hybrid Cloud Console and the OCI Console. This guide details the tasks you perform in the OCI Console and summarizes the full installation workflow across both consoles.

The following links provides intended documentation to be used together with the Red Hat documentation in the following locations:

[OpenShift Assisted Installer](https://docs.redhat.com/it/documentation/openshift_container_platform/5.0/install-install_on_oracle_distributed_cloud_with_assisted_installer_intro_install_on_oracle_distributed_cloud_with_assisted_installer)
[OpenShift Agent-based Installer](https://docs.redhat.com/it/documentation/openshift_container_platform/5.0/install-install_on_oracle_distributed_cloud_with_agent_based_installer_intro_install_on_oracle_distributed_cloud_with_agent_based_installer) 


### OpenShift Storage Options 

There are two primary ways to integrate storage with OpenShift clusters on OCI:

1.	OpenShift Data Foundation (ODF): Manages and provisions software-defined storage for the cluster.
2.	OCI Block Volumes: Can be provisioned and managed directly through the OCI Container Storage Interface (CSI) driver.

To meet the storage requirements of ABC Company, we will use OCI Block Volumes for volumes used by one node at a time (RWO), and OCI File Storage for shared volumes (RWX). OpenShift Data Foundation remains an option if applications need it.

## Solution Considerations

### High Availability and Disaster Recovery

#### OCI Resilience and Recovery

OpenShift leverages OCI's core high-availability constructs, such as Availability Domains (ADs) and Fault Domains (FDs), to ensure maximum resiliency. In multi-AD regions, the OpenShift cluster control plane and compute nodes are distributed across multiple Availability Domains, while in single-AD regions, they are spread across multiple Fault Domains within the AD. This design ensures a fault-tolerant and highly resilient environment.

Each Availability Domain consists of multiple Fault Domains, further enhancing infrastructure reliability. For more information about OCI Availability Domains and Fault Domains, refer to the [OCI documentation](https://docs.oracle.com/en-us/iaas/Content/General/Concepts/regions.htm).

For details on Oracle Cloud Infrastructure service-level agreements (SLAs), see the [OCI Service SLA](https://www.oracle.com/ae/cloud/sla/).

#### OpenShift High Availability

This section outlines the solution considerations for running OpenShift on OCI, with a focus on addressing key high availability (HA) requirements.

**Control Plane High Availability:** 

- Three control plane nodes and three compute nodes are deployed to ensure redundancy and fault tolerance for the control plane and worker nodes.
- Use an external OCI load balancer to distribute API traffic across the control plane nodes.

**Application Node High Availability:**

- Deploy at least three compute nodes to distribute workloads and prevent single points of failure.
- Use OpenShift’s built-in scheduler to balance workloads across nodes.

**Storage Redundancy:**

- The solution will use OCI block storage as the primary storage solution for the OpenShift cluster, providing redundant storage in Oracle Cloud. 
- Use OpenShift Data Foundation or OCI Block Storage with replication to ensure data persistence.
- The Solution will configure dynamic storage provisioning to handle storage needs seamlessly.

**Network Availability:**

- The solution will leverage OCI's core software-defined networking solution, to provide resilient network infrastructure in Oracle Cloud. 
- The solution will ensure network policies are in place to support application-level isolation and redundancy.

**Scaling:**

- The solution will support horizontal pod autoscaling to adjust to changes in workload demand.
- The solution will also implement cluster autoscaling for worker nodes to handle peak loads efficiently.

**Disaster Recovery:**

- The solution will include backup and recovery mechanisms for etcd, application data, and configuration.
- The DR requirements can also be addressed by deploying a disaster recovery (DR) setup using OCI regions for geographic redundancy.

#### OpenShift Monitoring Requirements

**Cluster Monitoring and Self-Healing:**

- Customers can use OpenShift’s Prometheus, Alertmanager, and Thanos stack for monitoring and alerting, or use a third-party solution. 
- The solution can be configured with automated failover and self-healing mechanisms for nodes and pods.

### Security

#### OCI Shared Security Responsibility Model

Oracle uses enterprise-grade security technology and operational processes to secure its cloud services. To deploy and operate your workloads securely in Oracle Cloud, you must be aware of your security and compliance responsibilities.

Oracle ensures the security of cloud infrastructure and operations, such as cloud operator access controls and infrastructure security patching. You’re responsible for configuring your cloud resources securely. The following graphic illustrates the shared security responsibility model.

<a href="images/responsibility_model.png"><img src="images/responsibility_model.png" alt="Shared Security Model" width="800"></a>

*Click the diagram to enlarge it. Use the Back button to return.*

#### Security Posture of Running OpenShift in OCI

**OCI Security Architecture Integration:**

- OpenShift clusters in OCI benefit from OCI’s secure-by-design architecture, including compartmentalized access and policy-based governance.
- Integration with OCI Identity and Access Management (IAM) ensures granular control over user access, groups, and roles.

**Network Security:**

- OpenShift clusters are deployed within virtual cloud networks (VCNs) with custom subnet configurations to isolate workloads.
- Use OCI network security groups (NSGs) and security lists (SLs) to control traffic at the subnet and instance level.
- Deploy clusters using private subnets and integrate with OCI Load Balancers for secure external access.

**Data Security:**

- Data at rest is encrypted using OCI Block Volumes or Object Storage with built-in encryption.
- Use OCI private connectivity for private network access and TLS to encrypt data in transit.

**OpenShift-Specific Security Features:**

- Use tools, such as the OpenShift Compliance Operator, to assess cluster settings against applicable CIS and NIST benchmarks or controls.
- Use role-based access control (RBAC) within OpenShift to define and restrict access to cluster resources.
- Enable pod security policies, namespaces, and Network Policies to control workload interactions and restrict resource access.

**Integrated Threat Detection:**

- OCI’s monitoring and logging services provide visibility into OpenShift cluster activity, helping to identify and mitigate potential security threats.
- Integrate with OCI Cloud Guard for proactive risk detection and resolution across the environment.

**Image and Code Security:**

- OpenShift’s Image Registry supports scanning container images for vulnerabilities before deployment.
- Use signed container images and verify their signatures before deployment.

**Compliance and Governance:**

Use OCI compliance documentation to assess how the deployment supports applicable regulatory and industry requirements.
Automate audit logging with OCI Logging to ensure traceability and accountability for all actions.

### Networking

The architecture has the following components:

- **Region** - An Oracle Cloud Infrastructure region is a localized geographic area that contains one or more data centers, called availability domains. OCI regions operate independently and can be located in different countries or continents. They are interconnected by a high-speed, low-latency network. The architecture uses two regions to support disaster recovery and business continuity for OpenShift clusters. 

- **Virtual Cloud Network (VCN)** - A virtual cloud network (VCN) is a customizable private network that you configure within an Oracle Cloud Infrastructure (OCI) region. Similar to traditional data center networks, VCNs provide full control over your network environment. You can segment a VCN into subnets, which can be configured as either regional (spanning the entire region) or availability domain-specific. Both types of subnets can coexist within the same VCN, offering flexibility for different deployment needs. Additionally, subnets can be designated as public or private, depending on the access and security requirements.

- **Security List** - For each subnet, you can define security rules to control traffic flow by specifying the source, destination, and the types of traffic allowed into and out of the subnet. OpenShift clusters leverage security lists to manage subnet-level traffic for compute nodes, control plane nodes, and Load Balancers. These security rules ensure that the necessary communication channels are open while maintaining a secure and controlled environment for the cluster.

- **Network Security Group (NSG)** - Network security groups (NSGs) function as virtual firewalls for your cloud resources. In Oracle Cloud Infrastructure's zero-trust security model, all traffic is denied by default, and NSGs allow you to define and control network traffic within a VCN. Each NSG contains a set of ingress and egress security rules that apply only to a specified group of VNICs within a single VCN. OpenShift clusters utilize NSGs to enforce traffic control for each group of control plane and compute nodes, ensuring a secure and segmented network environment.

- **Route Table** - Route tables contain rules to route traffic from subnets to destinations outside a VCN, typically through gateways.

- **Dynamic Routing Gateway (DRG)** - The DRG is a virtual router that provides a path for private network traffic between a VCN and a network outside the region, such as a VCN in another Oracle Cloud Infrastructure region, an on-premises network, or a network hosted by another cloud provider. 

- **VPN Connect** - VPN Connect provides site-to-site IPsec VPN connectivity between your on-premises network and VCNs in Oracle Cloud Infrastructure. The IPsec protocol suite encrypts IP traffic before the packets are transferred from the source to the destination and decrypts the traffic when it arrives.

- **FastConnect** - Oracle Cloud Infrastructure FastConnect provides an easy way to create a dedicated, private connection between your data center and Oracle Cloud Infrastructure. Compared with internet-based connections, FastConnect offers higher-bandwidth options and more reliable connectivity.

- **OCI Load Balancers** - OCI load balancers manage traffic for OpenShift API servers and other control plane components. They distribute incoming API requests across the control plane nodes, ensuring high availability and failover support.

  - Public Load Balancers: Used for exposing services to the internet, allowing external users to access OpenShift applications securely.
  - Private Load Balancers: Used for internal traffic within the OCI environment, enabling secure communication between applications or internal services.


#### Optional Network Connectivity Between On-Premises and OCI 

##### IPsec VPN

The following diagram of a reference architecture shows how to set up a virtual private network (VPN) between the customer’s on-premises network and an OCI virtual cloud network (VCN).

The diagram is hidden to save space. Click the line below to open it, and click again to close it.

<details>
<summary><b>IPsec VPN diagram</b> – <i>Click to show or hide the diagram.</i></summary>

![IPsec VPN](images/vpn.png)

</details>

The IPsec VPN architecture has the following components:

-   **VPN Connect** - Function that manages IPsec VPN connections to your tenancy.

-   **Customer-Premises Equipment (CPE)** - An object that represents the network asset that lives in the on-premises network and establishes the VPN connection. Most border firewalls act as the CPE, but a separate device, such as an appliance or a server, can be a CPE.

-   **Internet Protocol Security (IPsec)** - A protocol suite that encrypts IP traffic before packets are transferred from the source to the destination.

-   **Tunnel** - Each connection between the CPE and Oracle Cloud Infrastructure.

-   **Border Gateway Protocol (BGP) routing** - Allows routes to be learned dynamically. The DRG dynamically learns the routes from your on-premises network. On the Oracle side, the DRG advertises the VCN's subnets.

-   **Static Routing** - When you create the VPN connection, you specify the networks on both sides of the connection. Changes are not learned dynamically.

IPsec VPN will be used to provide the connection between the data center of ABC Company and OCI Public cloud region for standard day-to-day operational purposes. Based on the information available, the IPsec VPN connection is already in place.

##### Fast Connect

The following reference architecture diagram shows how to set up a FastConnect connection between your on-premises network and Virtual Cloud Network (VCN).

The diagram is hidden to save space. Click the line below to open it, and click again to close it.

<details>
<summary><b>FastConnect diagram</b> – <i>Click to show or hide the diagram.</i></summary>

![Fast Connect](images/fc.png)

</details>

-   **Border Gateway Protocol (BGP) routing** - Allows routes to be learned dynamically. The DRG dynamically learns the routes from your on-premises network. On the Oracle side, the DRG advertises the VCN's subnets.

-   **Private Peering** - Extends existing infrastructure by using private IP addresses.

-   **Public Peering** - Allows public Oracle Cloud Infrastructure services to be accessed using a private connection instead of the internet.

-   **Virtual Circuit** - The private path used to connect on-premises and Oracle Cloud Infrastructure. It can include multiple lines, physical or logical, depending on the requirements and capabilities of the line provider.

FastConnect will be used to provide the connection between the data center of ABC Company and Oracle OCI Public cloud region for standard day-to-day operational purposes. FastConnect is required for at least the duration of the workload migration.

### Storage Architecture

**1. OCI Block Volumes**

Persistent storage for OpenShift control plane and compute nodes, including stateful workloads.

Features:
- High durability and low latency.
- Available in different performance tiers (Balanced, High-Performance).
- Support resizing without downtime.


Usage in OpenShift:
- Attach Block Volumes to worker nodes for persistent volumes (PVs) required by stateful pods.
- Store application data, databases, or logs.
- Container Storage Interface (CSI) with RWO and RWX access modes.
- Support Raw block volumes.

**2. OCI File Storage**
Shared file systems for workloads that require concurrent read and write access.

Features:
- NFS v3 support for shared access.
- High scalability for large datasets.

Usage in OpenShift:
- Ideal for applications like content management systems or analytics platforms.
- Use as PVs for workloads needing shared storage.

**3. OCI Object Storage**
Storage for unstructured data such as backups, logs, and artifacts.

Features:
- Highly durable and scalable object storage.
- Support Standard and Archive storage tiers.

Usage in OpenShift:
- Store logs and container images, and backup of OpenShift cluster data.
- Integrate with OpenShift via S3-compatible APIs.
- Support OpenShift Image registry.

**4. OpenShift Data Foundation** 
Red Hat OpenShift Data Foundation (ODF) is an integrated suite of cloud storage and data services for the Red Hat OpenShift Container Platform. It provides a highly available, software-defined storage solution that delivers persistent storage for containerized applications running on OpenShift in Oracle Cloud Infrastructure (OCI). 

The following diagram shows how ODF is deployed in an OCI region with a single availability domain (AD). 

The diagram is hidden to save space. Click the line below to open it, and click again to close it.

<details>
<summary><b>ODF architecture diagram</b> – <i>Click to show or hide the diagram.</i></summary>

![ODF Architecture in OCI SingleAD](images/ocp-odf-singleadarchitecture.jpg)

</details>

**Key Usage:**
ODF provides the following storage options through storage classes:
- Block storage (ceph-rbd): Ideal for database workloads such as PostgreSQL.
- Shared file storage (cephfs): Suitable for software development, data aggregation workloads, and services like the Red Hat Container Platform Registry or WordPress.
- Object storage (ceph-rgw): Provides an S3 API endpoint that supports data abstraction and retrieval from multiple object stores.

**Recommended Storage Architecture**

1. Storage for Control Plane Nodes
   - Use OCI Block Volumes for persistent storage for the control plane (etcd database and Kubernetes components).
   - Spread control plane nodes across Fault Domains in a single Availability Domain or across Availability Domains in multi-AD regions.
2. Storage for Compute Nodes
   - Attach OCI Block Volumes to each compute node for storing PVs required by applications.
   - Use performance-tiered block volumes based on workload requirements (e.g., High-Performance for databases).
3. Persistent Volume Storage for Stateful Applications
   - Use a Dynamic Volume Provisioner (e.g., CSI driver for OCI Block Volumes) to automatically create and attach PVs to pods.
   - For shared storage needs, deploy OCI File Storage and mount NFS volumes.

**Example Storage Workflow in OpenShift**
   - Dynamic Provisioning: Configure the CSI driver for OCI Block Volumes for automatic PV provisioning.
   Example: Applications requesting PVs will dynamically bind to OCI Block Volumes.
   - Shared File Storage: Use OCI File Storage to create NFS shares and attach them to workloads requiring shared access.
   - Backup Management: Schedule automated backups of the control plane (etcd snapshots) and application data to OCI Object Storage.


### Operating Model, Monitoring, and Management

OpenShift on OCI is a customer-managed deployment. Customers control and operate the container platform using their existing tools and integrations. This capability empowers organizations to maintain and operate their infrastructure while leveraging existing tools and integrations for seamless management.

OCI provides the infrastructure services needed to run validated and certified versions of OpenShift. Oracle and Red Hat have collaborated extensively to offer deeper integration capabilities, ensuring a robust and optimized experience for deploying and managing OpenShift in OCI.

**Important note:** Customers can use their existing Red Hat OpenShift subscription on OCI or use UCC through a private offer in Oracle Marketplace.

#### OpenShift Support

- **Red Hat Support:** Oracle is a certified Red Hat partner. Customers can contact Red Hat Support for issues with the OpenShift platform on OCI.

- **Oracle Support:** Oracle's support for OpenShift on OCI includes OCI-specific aspects, such as networking, storage, and compute issues. Oracle Support can assist with OCI infrastructure issues, integrations, and optimization.

- **Managed Support:** Oracle Cloud also offers managed services to help you set up, operate, and optimize your OpenShift clusters. This includes architectural guidance, monitoring, troubleshooting, and performance tuning for both the platform and application layers.

### Migrating Workloads between OpenShift Clusters

This section describes the options and tools for migrating workloads from an existing OpenShift cluster to OpenShift on OCI. 

**1. Back up and Export Existing Resources**

- Back up OpenShift Resources: Back up your OpenShift configuration, including application manifests, Secrets, ConfigMaps, and Persistent Volume (PV) data if applicable. You can use oc export or OpenShift's oc get commands to export your configurations.

- Migrate persistent volumes (PVs): If your applications use persistent volumes, ensure you back up the data in these volumes. You might need to manually migrate data between your on-premises storage and OCI Block Volumes (or other storage solutions), or use a supported backup and restore tool, such as Veeam Kasten.

**2. Prepare Container Images for Migration**

- Push Container Images to OCI Container Registry (OCIR): Push your container images from your local or on-premises OpenShift registry to OCI Container Registry. This step is essential if you’re migrating to OpenShift in OCI, as it allows OpenShift on OCI to access the container images.

- Ensure Registry Authentication: Set up OCI authentication to ensure OpenShift on OCI can access the registry. You can use OCI Vault for secure secrets management.

**3. Deploy Applications to OpenShift on OCI**

- Create Projects and Deployments: Use the YAML files exported in step 1 or Helm charts to recreate the applications on the target OpenShift cluster.
Configure Services and Networking: Set up necessary services, routes, and ingress controllers for exposing your applications. Ensure networking is configured to allow proper access from external users or services.
- Persistent Storage Configuration: Map any persistent volumes to the OCI Block Volumes (or other storage options) you’ve set up. You may need to modify storage classes to align with OCI's storage options.

#### OpenShift Native Migration Tools 

**1. Red Hat OpenShift Migration Toolkit for Applications (MTA, formerly MTC)**
Purpose: This is a collection of tools for migrating applications, configurations, and persistent data from one OpenShift cluster to another. It is primarily used for cluster-to-cluster migrations and supports both on-premises and cloud environments.

  - Ideal for large-scale migrations involving multiple applications and persistent storage across OpenShift clusters.

**2. Red Hat OpenShift Migration Toolkit for Virtualization (MTV)**

This toolkit is specifically designed to assist in migrating virtual machines workloads from on-premises or cloud-based vSphere environments to OpenShift Virtualization.

- You can use OpenShift Virtualization's capabilities to create and manage virtual machines (VMs) alongside container workloads in OpenShift. This enables migration of virtualized applications in addition to containers.
- Ideal when migrating applications that run on VMs (for example, legacy applications) to OpenShift on OCI or other OpenShift clusters.

**3. oc adm migrate**
The oc adm migrate command is used for certain kinds of cluster-to-cluster migrations, specifically for backing up and restoring configurations and application resources in OpenShift.
- This tool allows administrators to migrate specific aspects of an OpenShift cluster, including configurations, between clusters.
- Useful for managing migration processes in OpenShift environments, particularly when migrating less complex resources (such as configurations or application data).


### Target OpenShift on OCI Architecture sizing

Sample sizing of the OpenShift environment in OCI is depicted in the table below. On x86 shapes, one OCPU equals two vCPUs. The production cluster also has three infra nodes, with 4 OCPUs and 32 GB of memory each.

| Environment | # Master Nodes | # Worker Nodes | OCPU Per Node | Memory GB Per Node | Storage GB Per Node | Shared Storage in GB | Scope |
|:------------|:---------------|:---------------|:-------------|:-------------------|:--------------------|:---------------------|:-|
| Production     | 3              | 6              | 8            | 64                 | 300                 | 4096                 | Migrate |
| Non-production | 3              | 3              | 4            | 32                 | 200                 | 1024                 | Migrate |


# Project Implementation (Oracle Implementations Only)

## Solution Scope

### Disclaimer

As part of the Oracle Lift Project, any scope needs to be agreed upon by both the customer and Oracle. Both parties must confirm any change to the agreed scope. Oracle can reject scope changes for any reason and may only design and implement a previously agreed scope. Any scope change must be technically feasible and may affect previously agreed milestones.

All items not explicitly stated to be within the scope of the Lift project will be considered out of scope. Oracle recommends the use of professional services to implement extensions or customizations beyond the original scope, as well as to operate the solution, with an Oracle-certified partner.

### Overview

Below is a suggested outline for the Workload Architecture and Oracle Cloud Lift engagement in the context of ABC Company OpenShift deployment on OCI.

-   **Workload Architecture**

This team is involved in the production of specific implementation deliverables, as well as with the respective tasks for information gathering, document production, review, etc. The deliverables of this team are used as input for the implementation tasks, architecture governance, and any respective business case evaluation.

-   **Oracle Cloud Lift Services**

This team is responsible for setting up the target OpenShift environment and performing the technical tasks required for the specified use case for ABC Company. The work will involve implementing the agreed scope of the target workload and will be delivered through a combination of onshore and offshore Oracle staff.

### Business Value

The Oracle Cloud Lift service brings several benefits to this project. The activities in scope support deployment of the workload in line with Oracle’s best practices. As a tried and tested methodology by many customers, Oracle Cloud Lift uses an established methodology to help customers deploy workloads faster. Oracle Lift services will bring value to the overall project provisioning OCI environments for the application workload.

Oracle Cloud Lift services provide guidance from cloud engineers and project managers on planning, project management, architecting, deploying, and managing cloud implementations.

### Success Criteria

The project success criteria are based on the agreed use case for the OpenShift deployment in the Customer's Oracle Cloud Infrastructure tenancy. ABC Company containerized applications and database servers will either be migrated to OpenShift environment in OCI or they will be deployed as a greenfield setup. ABC Company will receive the guidance it needs to operate the environment independently.

## Workplan

### Deliverables

The following are the project deliverables:

-   Solution Definition Document.
-   Knowledge sharing session.

### Included Activities


The following high-level lift/consulting scope is defined based on the OpenShift use case:

- Deploy the OpenShift environment in OCI based on the agreed installation option.
- Assist in setting up the necessary networking and additional resources in OCI.
- Carry out the agreed migration activities for containerized applications.
- Build the agreed ecosystem around the OpenShift implementation in OCI, such as enabling monitoring and backups for the OpenShift deployment.


The following high-level activities will be carried out by the Lift/consulting team:

- Set up the OCI foundation required for OpenShift deployment in either the OCI commercial region or dedicated region.
- Set up landing zone architecture in OCI for OpenShift. 
- Configure FastConnect or IPsec network connectivity between on-premises and OCI if the scope and use case require such connectivity.
- If an Agent-based Installer method is selected, customize the installation Terraform scripts in OCI to support the implementation.
- If an Assisted Installer method is selected, access the Red Hat console to provision the cluster and customize the OpenShift installation Terraform scripts in OCI.
- Migrate containers or assist the customer in setting up the environment for migration, based on the agreed scope and use case.
- Set up monitoring for OpenShift in OCI using the preferred tools.
- Configure backups for OpenShift workloads.
- Configure disaster recovery and high availability for workloads running on OpenShift.
- Implement the agreed storage architecture, such as setting up OpenShift Data Foundation (ODF).

### Timeline

### Implementation RACI

The table below shows how Oracle and the customer share responsibility for project tasks.

| SN | Activity Details                                                                       | ORACLE | Customer |
|:---|:---------------------------------------------------------------------------------------|:-------|:-|
| 1  | Kick off the project                                                                   | R, A     | C |
| 2  | Manage the project                                                                     | R        | A |
| 3  | Provide access to the OCI tenancy                                                      | I        | R, A |
| 4  | Setup the OCI Foundation required for OpenShift                                        | R, A     | A, C |
| 5  | Configure network connectivity between the on-premises environment and OCI             | R, A     | A, C |
| 6  | Deploy OpenShift on OCI                                                                | R, C     | R, A |
| 7  | Migrate containerized applications from the on-premises cluster to OpenShift on OCI    | C        | R, A |
| 8  | Configure disaster recovery for OpenShift on OCI                                       | C        | R, A |
| 9  | Implement the storage architecture for OpenShift on OCI                                | R, A, C  | R, A, C |
| 10 | Setup supporting services for OpenShift, including backups and monitoring.             | A, C     | R, A   | 

**R** = Responsible · **A** = Accountable · **C** = Consulted · **I** = Informed

The following customer stakeholders must participate in the project:

-   Enterprise Architect
-   Infrastructure Architect
-   Backup/Recovery Team Leads
-   OpenShift Architects
-   Network Operations Team Leads

### Assumptions

- The customer will provide the Oracle Lift team with administrative access to the OCI tenancy.
- A FastConnect link with a minimum bandwidth of 1 Gbps will be available beforehand for implementation, connecting to customer locations (if required by the use case).
- Sufficient bandwidth will be available to migrate containerized applications without restrictions on when it can be used.
- The Lift effort estimate assumes that migration will use a FastConnect link with at least 1 Gbps of bandwidth.
- The VCN CIDR used for OpenShift deployment will not overlap with current on-premises network ranges.
- The Lift migration project will have no dependencies on other projects, including timing or contextual elements.
- OpenShift will be deployed within the same tenancy in a dedicated compartment.
- The customer will have all necessary Red Hat subscriptions to leverage required OpenShift features in OCI.
- The customer will arrange any downtime needed during migration and cutover.
- There will be no licensing constraints from other software vendors.
- The customer will handle the integration work required for various services with OpenShift in OCI.
- The customer will maintain an active My Oracle Support (MOS) contract for all products used during this project.
- The customer will manage third-party vendors or suppliers involved in the project.
- The customer will ensure they have adequate licenses for all products utilized in this project.
- The customer’s tenancy will have sufficient service limits to provision the required virtual machine and bare metal shapes.
- All work will be performed remotely during standard office working hours, either Central European Time or Indian Standard Time.
- Any issues, errors, or anomalies will be addressed through MOS service requests (SRs) and will remain under the customer’s ownership. Issues specific to OpenShift will be raised with Red Hat support by the customer.
- Detailed naming conventions and resource details for OCI will be provided.
- Any additional effort beyond the scope of this proposal will be managed through change control and mutually agreed upon by Oracle and the customer.

### Obligations

- The Oracle Lift team will have appropriate access to ABC Company’s OCI tenancy and on-premises IT environment for implementation.
- ABC Company will have purchased the necessary Universal Credits for the services required for the project.
- ABC Company will have active Oracle Support and Cloud services contracts for all products and services used during the project.
- ABC Company will maintain the required Red Hat Support contracts for all products and services involved in the project.
- ABC Company will ensure its team has obtained the necessary product training to support the implementation. The Oracle Lift team will provide post-implementation knowledge transfer, but it will not replace foundational training on cloud products or services.
- ABC Company is responsible for certifying the compatibility of its applications and database components with the target platform and database versions.
- Application testing will be the responsibility of ABC Company and must be completed within the agreed testing window. ABC Company will also manage issues that arise after migration or implementation. The Oracle Lift team will perform basic testing of OCI infrastructure services for the OpenShift implementation.
- ABC Company will manage all third-party suppliers or vendors involved in the project.
- ABC Company will maintain a dedicated support channel with Red Hat to address any issues related to OpenShift and other relevant services.

### Risks

| Risk ID | Risk                                                                                                                   | Mitigation                                                                                     |
|:--------|:-----------------------------------------------------------------------------------------------------------------------|:------------------------------------------------------                                         |
| RI01    | The customer may lack the required Red Hat OpenShift or Oracle Cloud licenses and subscriptions, leading to delays or additional costs.| Before the project begins, verify that the customer has purchased and activated all required licenses and subscriptions, including those for OpenShift, OpenShift Data Foundation (ODF), and Oracle Cloud.|
| RI02    | Network latency, limited bandwidth, or configuration errors could disrupt application migration or degrade OpenShift cluster performance. | Test FastConnect or IPsec VPN connectivity before the project begins.|
| RI03    | Insufficient service limits in the OCI tenancy may prevent the project team from provisioning required resources, such as virtual machine instances and storage.| Check OCI service limits against the project’s resource requirements before provisioning.|
| RI04    | Applications or database components may be incompatible with the target OpenShift environment on OCI, causing functional or performance issues.| Assess compatibility before migration and run a proof of concept (PoC) to test the applications in the target environment. |
| RI05    | Customer teams may lack the skills needed to operate and manage OpenShift after implementation.                 | Ensure customer teams complete foundational training in OpenShift and OCI before the project begins. |
| RI06    | Inadequate migration planning could lead to data loss or extended downtime.  | Create a detailed migration plan, that includes backup and restore procedures. |
| RI07    | Configuration errors or insufficient resources may degrade application performance in the target OpenShift environment. | Test applications and workloads after migration. Monitor resource utilization and adjust OCI resource allocations as needed. |
| RI08    | Integration with third-party tools or services, such as monitoring and backup tools, may fail. | Test integrations in a staging environment before go-live. Work with third-party vendors to resolve issues during implementation.  |
| RI09 | Delays in meeting prerequisites, such as setting up FastConnect or completing customer and vendor tasks, could affect the project schedule.| Define prerequisites and assign responsibilities in the project plan. Establish a communication plan to track dependencies and address delays promptly.|
| RI10 | Inadequate disaster recovery (DR) and high availability (HA) measures may leave the OpenShift environment vulnerable to outages or data loss.| Implement the DR and HA measures defined in the project scope.|
| RI11 | Project deliverables may fall short of customer expectations. | Clearly define the scope of work, deliverables, and success criteria in the project plan.|


### Transition Plan

#### Introduction

Following the deployment of the solution to Oracle Cloud Infrastructure by the Lift team, it is important to ensure a smooth handover to the customer’s technical team or chosen partner. The Lift team prepares the OCI environment for the team that will operate it after handover.

ABC Company, or a partner of your choice, will assume ownership of the OCI tenancy and responsibility for further development of the OCI environment. From that moment forward, having completed the [Solution Scope](#solution-scope), Lift will disengage. For post-implementation support, Oracle provides you with three distinct resources:

1.  Oracle Account Cloud Engineer (ACE) – This is your first point of contact and will provide technical leadership and support for Oracle cloud technologies and your cloud transformation.
2.  Cloud Adoption Manager (CAM) - Helps plan operational monitoring and optimization and works with the customer on upcoming milestones. Please contact your ACE for further information.
3.  [My Oracle Support](https://support.oracle.com/portal/)

#### Transition Acceptance

When the Lift team completes the deliverables as specified in the [Workplan](#workplan) section of this document, it will schedule a project closure session within one to two weeks to review the work and then hand over the operational control of the new OCI environment. In the case of this project, the accepting party is ABC Company. After the handover, ABC Company will be responsible for the OCI tenancy.

From this moment forward, the Oracle Lift team will fully remove their access from your OCI tenancy and provide the access credentials to the accepting party. This marks the completion of the Lift project. No formal sign-off is required.

# Annex

## Oracle Security, Identity, and Compliance

Oracle Cloud Infrastructure (OCI) is designed to protect customer workloads with a security-first approach across compute, network, and storage – down to the hardware. OCI security services complement these protections and help customers meet the security requirements of their most critical workloads.

-   [Security Strategy](https://docs.oracle.com/en-us/iaas/Content/cloud-adoption-framework/security-strategy.htm) – To create a successful security strategy and architecture for your deployments on OCI, it's helpful to understand Oracle's security principles and the security services available in OCI.
-   The [security pillar capabilities](https://docs.oracle.com/en-us/iaas/Content/cloud-adoption-framework/security.htm#capabilities) reflect fundamental security principles for architecture, deployment, and maintenance. The best practices in the security pillar help your organization design a secure cloud architecture, implement appropriate security controls, and detect and prevent configuration drift.

## References

-   The Best Practices Framework for OCI provides architectural guidance for designing and deploying secure solutions on OCI, based on recommendations in the [Best practices framework for Oracle Cloud Infrastructure](https://docs.oracle.com/en/solutions/oci-best-practices).
-   Learn more about [Oracle Cloud Security Practices](https://www.oracle.com/corporate/security-practices/cloud/).
-   For detailed information about security responsibilities in Oracle Cloud Infrastructure, see the [Oracle Cloud Infrastructure Security Guide](https://docs.oracle.com/iaas/Content/Security/Concepts/security_guide.htm).

## Compliance and Regulations

Cloud computing is fundamentally different from traditional on-premises computing. In the traditional model, organizations are typically in full control of their on-premises infrastructure, including the physical hardware and the production technology stack. In the cloud, organizations leverage resources and practices that are under the control of the cloud service provider, while still retaining some control and responsibility over other components of their IT solution. As a result, managing security and privacy in the cloud is often a shared responsibility between the cloud customer and the cloud service provider. The distribution of responsibilities between the cloud service provider and the customer also varies by cloud service model (IaaS, PaaS, or SaaS).

## Additional Resources

-   [Oracle Cloud Compliance](https://www.oracle.com/corporate/cloud-compliance/) – Oracle is committed to helping customers operate globally in a fast-changing business environment and address the challenges of an increasingly complex regulatory environment. This site is a primary reference for customers on the Shared Management Model with Attestations and Advisories.
-   [Oracle Security Practices](https://www.oracle.com/corporate/security-practices/) – Oracle’s security practices are multidimensional, encompassing how the company develops and manages enterprise systems, and cloud and on-premises products and services.
-   [Oracle Cloud Security Practices](https://www.oracle.com/corporate/security-practices/cloud/)
-   [Contract Documents](https://www.oracle.com/contracts/cloud-services/#online) for Oracle Cloud Services.
-   [OCI Shared Security Model](https://docs.oracle.com/en-us/iaas/Content/cloud-adoption-framework/security.htm#shared-security-model)
-   [OCI Cloud Adoption Framework Security Strategy](https://docs.oracle.com/en-us/iaas/Content/cloud-adoption-framework/security-strategy.htm)
-   [OCI Security Guide](https://docs.oracle.com/en-us/iaas/Content/Security/Concepts/security_guide.htm)
-   [OCI Cloud Adoption Framework Security chapter](https://docs.oracle.com/en-us/iaas/Content/cloud-adoption-framework/security.htm)
