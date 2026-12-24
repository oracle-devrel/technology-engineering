# Document Control

*ABC Company is a hypothetical company. All names, dates, sizes and other company details in this document are made-up examples. Replace them with the real customer details.*

## Version Control

| Version | Author       | Date             | Comment                         |
|:--------|:-------------|:-----------------|:--------------------------------|
| 0.1     | Alex Example | 24 December 2026 | First condensed draft           |
| 0.2     | Alex Example | 24 December 2026 | New visual design, same content |
| 0.3     | Alex Example | 24 December 2026 | Original template format        |
| 0.4     | Alex Example | 24 December 2026 | Hub and spoke design, compartments, new diagrams, customer-managed support model, example company details |

## Team

| Name           | E-Mail                     | Role                      | Company     |
|:---------------|:---------------------------|:--------------------------|:------------|
| Alex Example   | alex.example@example.com   | OpenShift Black Belt      | Oracle      |
| Sam Sample     | sam.sample@example.com     | Account Cloud Engineer    | Oracle      |
| Jordan Example | jordan.example@example.com | Head of Platform Services | ABC Company |
| Robin Sample   | robin.sample@example.com   | OpenShift Architect       | ABC Company |

## Abbreviations and Acronyms

| Term      | Meaning                                                |
|:----------|:-------------------------------------------------------|
| AD / FD   | Availability Domain / Fault Domain                     |
| CIDR      | Classless Inter-Domain Routing (network address range) |
| CPE       | Customer-Premises Equipment                            |
| CSI       | Container Storage Interface                            |
| DRCC      | Dedicated Region Cloud at Customer                     |
| DRG       | Dynamic Routing Gateway                                |
| HA / DR   | High Availability / Disaster Recovery                  |
| IAM       | Identity and Access Management                         |
| MFA       | Multi-Factor Authentication                            |
| MTC       | Migration Toolkit for Containers                       |
| NAT       | Network Address Translation                            |
| NSG       | Network Security Group                                 |
| OCI       | Oracle Cloud Infrastructure                            |
| OCIR      | OCI Container Registry                                 |
| OCP       | OpenShift Container Platform                           |
| OCPU      | Oracle CPU (compute capacity unit)                     |
| ODF       | OpenShift Data Foundation                              |
| PV        | Persistent Volume                                      |
| RWO / RWX | ReadWriteOnce / ReadWriteMany (volume access modes)    |
| RHCOS     | Red Hat Enterprise Linux CoreOS                        |
| RPO / RTO | Recovery Point Objective / Recovery Time Objective     |
| SIEM      | Security Information and Event Management              |
| VCN       | Virtual Cloud Network                                  |
| VM        | Virtual Machine                                        |
| VPN       | Virtual Private Network                                |

## Document Purpose

This document defines the solution for migrating ABC Company's Red Hat OpenShift platform from its data center to OCI. It covers the current state, the target architecture, the migration approach and the project scope.

This is a living document. ABC Company is a hypothetical company, used here as an example. For a real project, replace its details with those of the customer.

# Business Context

ABC Company is a hypothetical manufacturing company in Frankfurt, Germany, with 2,000 employees. It runs its internal business applications on Red Hat OpenShift in its own data center. It plans to move this platform to OCI and already has a FastConnect link between the two.

- **Business driver:** Data center exit. The data center contract ends on 31 December 2027
- **Target date:** Migration complete by 30 September 2027
- **Applications in scope:** 40 containerized applications, including order management, warehouse management and the employee portal. All are used only inside the company

## Executive Summary

ABC Company will move its on-premises OpenShift workloads to a new, customer-managed OpenShift cluster on OCI. The application platform stays the same, so teams keep their existing OpenShift skills and tools.

- **Target:** a highly available OpenShift cluster in the OCI Frankfurt region, running in private subnets.
- **Migration:** the new cluster is built alongside the existing one. Applications move in waves over the existing FastConnect link, and the source cluster stays available as a fallback until cutover is accepted.
- **Next step:** review this design with ABC Company and confirm the cutover windows.

## Workload Business Value

- **Lower migration risk:** applications stay on OpenShift, which limits the changes needed.
- **Less infrastructure to run:** OCI provides the compute, storage and network, so ABC Company no longer maintains hardware for this platform.
- **Capacity on demand:** worker nodes can be added or resized as demand changes.
- **Room to grow:** other OCI services and regions are available for later needs, such as disaster recovery.

# Workload Requirements and Architecture

## Overview

OpenShift on OCI supports three main use cases. This project covers migration:

| Use case          | What it means                                                | ABC Company  |
|:------------------|:-------------------------------------------------------------|:-------------|
| Migration         | Move applications from an existing OpenShift platform to OCI | In scope     |
| Disaster recovery | Run a standby OpenShift environment in OCI                   | Later phase  |
| Greenfield        | Build a new OpenShift platform for new applications          | Not in scope |

The project has three objectives:

1. **Build** an OpenShift cluster on OCI that meets ABC Company's availability and security needs.
2. **Migrate** the agreed applications, their images and their persistent data.
3. **Hand over** a working platform to ABC Company's operations team.

## Non-Functional Requirements

### Regulations and Compliance

ABC Company must follow the EU General Data Protection Regulation (GDPR) and keeps its data in the European Union. The OCI Frankfurt region meets this location need. If stricter data sovereignty rules apply later, Oracle EU Sovereign Cloud or Dedicated Region Cloud at Customer (DRCC) are options.

### Environments

| Environment    | Target Size of the OCP Cluster | Location       | Scope   |
|:---------------|:-------------------------------|:---------------|:--------|
| Production     | 100% of the current cluster    | OCI Frankfurt  | Migrate |
| Non-production | 100% of the current cluster    | OCI Frankfurt  | Migrate |

### High Availability and Disaster Recovery Requirements

**Control plane:**
  - Three nodes, no single point of failure

**Workers:**
  - At least three nodes

**Storage:**
  - Redundant storage, with volumes created automatically when applications need them

**Network:**
  - Redundant network paths, with load balancers for incoming traffic

**Backup:**
  - Cluster state (etcd), application configuration and persistent data

**Disaster recovery:**
  - Backups are copied every day to a second region, OCI Amsterdam
  - Recovery point objective (RPO): 24 hours. Recovery time objective (RTO): 48 hours
  - A standby cluster in Amsterdam is planned for a later phase

### Cluster Monitoring and Scaling Requirements

- Monitoring and alerting for nodes, cluster services and applications.
- Automatic scaling of pods, and of worker nodes where needed.

### Security Requirements

No specific requirements have been specified yet. The [mandatory best practices](#mandatory-security-best-practices) below apply as the baseline.

## Current State Architecture

### Current State Red Hat OpenShift Architecture

Today: OpenShift in ABC Company's data center, with FastConnect to OCI in place.

![Current state architecture](images/current_state.png)

- **Data center location:** Frankfurt, Germany
- **OpenShift version and subscription:** 4.18, OpenShift Container Platform
- **Operating system:** Red Hat Enterprise Linux CoreOS (RHCOS)
- **Node platform:** Virtual machines
- **Connectivity to OCI:** FastConnect in place, 1 Gbps through a FastConnect partner
- **Persistent storage:** Storage array with block volumes (RWO) and NFS shares (RWX)
- **Image registry:** OpenShift integrated registry
- **Monitoring and backup:** Prometheus and Grafana, with daily backups
- **Databases used by the applications:** PostgreSQL, running in containers

| Environment    | # Master Nodes | # Worker Nodes | vCPUs Per Node | Memory GB Per Node | Storage GB Per Node | Shared Storage in GB | Scope   |
|:---------------|:---------------|:---------------|:---------------|:-------------------|:--------------------|:---------------------|:--------|
| Production     | 3              | 6              | 16             | 64                 | 300                 | 4096                 | Migrate |
| Non-production | 3              | 3              | 8              | 32                 | 200                 | 1024                 | Migrate |

## Future State Architecture

### Mandatory Security Best Practices

Do this first. ABC Company implements these controls before the workload is deployed, and approves any deviation.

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
<td>User management</td>
<td>IAM Default Domain</td>
<td><a href="https://docs.oracle.com/en-us/iaas/Content/Identity/mfa/understand-multi-factor-authentication.htm">MFA</a> enforced for all non-federated users, with <a href="https://docs.oracle.com/en-us/iaas/Content/Identity/adaptivesecurity/overview.htm">Adaptive Security</a> enabled</td>
</tr>
<tr class="even">
<td></td>
<td>OCI emergency users</td>
<td>No more than three non-federated accounts, each assigned to an individual and protected by MFA</td>
</tr>
<tr class="odd">
<td></td>
<td>OCI administrators</td>
<td>Federated with ABC Company's identity provider</td>
</tr>
<tr class="even">
<td></td>
<td>Application users</td>
<td>Kept outside the Default Domain. See <a href="https://docs.oracle.com/en-us/iaas/Content/cloud-adoption-framework/iam-security-structure.htm">IAM security structure</a></td>
</tr>
<tr class="odd">
<td>Cloud posture</td>
<td><a href="https://docs.oracle.com/en-us/iaas/cloud-guard/using/part-start.htm">Cloud Guard</a></td>
<td>Enabled at the root compartment. See <a href="https://docs.oracle.com/en-us/iaas/cloud-guard/using/part-customize.htm">customizing Cloud Guard</a></td>
</tr>
<tr class="even">
<td></td>
<td><a href="https://docs.oracle.com/en-us/iaas/scanning/home.htm">Vulnerability Scanning</a></td>
<td>Enabled at the root compartment</td>
</tr>
<tr class="odd">
<td>Monitoring</td>
<td><a href="https://docs.oracle.com/en-us/iaas/Content/cloud-adoption-framework/siem-integration.htm">SIEM integration</a></td>
<td>OCI logs sent to the existing SIEM system</td>
</tr>
<tr class="even">
<td>Additional services</td>
<td><a href="https://docs.oracle.com/en-us/iaas/Content/Billing/Tasks/managingbudgets.htm">Budgets</a></td>
<td>Budget alerts for unexpected spending</td>
</tr>
</tbody>
</table>

### OCI Secure Landing Zone Architecture for OpenShift

The design follows the [Oracle Enterprise Landing Zone v2](https://docs.oracle.com/en-us/iaas/Content/cloud-adoption-framework/landing-zone-v2.htm) guidelines:

- **Network compartment:** the hub VCN, firewall and DRG.
- **OpenShift compartment:** the spoke VCN, cluster nodes, load balancers and storage.
- Groups and IAM policies that separate OpenShift, network and security administration.
- A separate compartment and spoke VCN for the non-production cluster. The diagrams show production only.

### OpenShift Architecture in OCI

Target: a highly available OpenShift cluster in private subnets on OCI. OCI supports Red Hat OpenShift 4.13 and later, as well as OpenShift 5.

<a href="images/target.png"><img src="images/target.png" alt="Target architecture" width="650"></a>

*Click the diagram to enlarge it. Use the Back button to return.*

Option with OpenShift Virtualization, not needed for ABC Company today: virtual machines run next to the application pods, on bare metal worker nodes.

<a href="images/target_virtualization.png"><img src="images/target_virtualization.png" alt="Target architecture with OpenShift Virtualization" width="650"></a>

*Click the diagram to enlarge it. Use the Back button to return.*

- **Control plane:** Three nodes in a private subnet
- **Workers:** Six nodes in a private subnet, two per Availability Domain
- **Operating system:** Red Hat Enterprise Linux CoreOS (RHCOS) on all nodes
- **Infra nodes:** Three nodes for the router, registry and monitoring
- **Firewall:** OCI Network Firewall in the hub VCN, inspects traffic between on-premises and OpenShift
- **Load balancers:** OCI Load Balancers for the OpenShift API and for applications, both private. Applications are not reachable from the internet
- **DNS:** OCI DNS for cluster and application names
- **OCI integration:** Cloud Controller Manager for load balancers, CSI driver for storage
- **OpenShift version:** 4.20. Red Hat support dates and the migration tool are checked before the build

### OpenShift Installation Options

There are four ways to install OpenShift on OCI. **Click an option below to expand it and see its architecture diagram and an animation of the installation process, step by step.** Click it again to close it.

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

With the first three options, the OCI resources can be created with the [Terraform stack from Oracle](https://github.com/oracle-quickstart/oci-openshift). With the manual installation, every resource is created by hand.

For the detailed steps, see the Red Hat guides:

- [OpenShift Assisted Installer](https://docs.redhat.com/en/documentation/openshift_container_platform/5.0/install-install_on_oracle_distributed_cloud_with_assisted_installer_intro_install_on_oracle_distributed_cloud_with_assisted_installer)
- [OpenShift Agent-based Installer](https://docs.redhat.com/en/documentation/openshift_container_platform/5.0/install-install_on_oracle_distributed_cloud_with_agent_based_installer_intro_install_on_oracle_distributed_cloud_with_agent_based_installer)

### OpenShift Storage Options

1. OCI Block Volumes with CSI (default): Persistent volumes used by one node at a time (RWO)
2. OCI File Storage: Shared file volumes (RWX), to replace the NFS shares used today
3. OpenShift Data Foundation: Block, file and object storage inside the cluster, if the current applications depend on it

ABC Company uses the first two options, which match the storage its applications use today.

## Solution Considerations

### High Availability and Disaster Recovery

#### OCI Resilience and Recovery

Nodes are spread across Availability Domains in a multi-AD region, or across Fault Domains in a single-AD region. See [OCI regions and availability domains](https://docs.oracle.com/en-us/iaas/Content/General/Concepts/regions.htm) and the [OCI service level agreements](https://www.oracle.com/cloud/sla/).

#### OpenShift High Availability

- OCI Load Balancers send API and application traffic only to healthy nodes.
- OpenShift restarts failed pods and reschedules them on healthy nodes.
- Backups are stored in OCI Object Storage. A disaster recovery cluster in a second region can be added if required.

#### OpenShift Monitoring Requirements

The built-in OpenShift monitoring stack (Prometheus and Alertmanager) is the baseline. ABC Company's existing monitoring tool can be integrated if required.

### Security

#### OCI Shared Security Responsibility Model

- **Oracle:** Data centers, hardware and the OCI services
- **ABC Company:** OCI configuration, OpenShift platform, applications, data and user access

<details>
<summary><b>Shared responsibility model</b> – What ABC Company secures and what Oracle secures. <i>Click to show or hide the diagram.</i></summary>

<a href="images/responsibility_model.png"><img src="images/responsibility_model.png" alt="Shared responsibility model for OpenShift on OCI" width="800"></a>

</details>

#### Security Posture of Running OpenShift in OCI

- **Network:** nodes in private subnets, with traffic limited by NSGs and security lists.
- **Data:** encrypted at rest by OCI storage and in transit with TLS.
- **Access:** OCI IAM for cloud resources, OpenShift role-based access control for the cluster.
- **Workloads:** network policies, pod security controls and image scanning.
- **Images:** only signed container images are deployed, and signatures are checked first.
- **Compliance checks:** the OpenShift Compliance Operator checks the cluster against security benchmarks such as CIS.
- **Threat detection:** OCI Cloud Guard finds risky settings and activity in the tenancy.
- **Audit:** OCI and OpenShift audit logs are kept for traceability.

### Networking

The network follows a hub and spoke design. All traffic between on-premises and OpenShift passes through a firewall in the hub VCN, in both directions.

- **Hub VCN:** Holds the firewall and the NAT Gateway. Address range 10.10.0.0/16
- **Firewall:** OCI Network Firewall. Inspects the traffic that the DRG forwards to it, then returns it to the DRG
- **Spoke VCN:** Dedicated to OpenShift. Production uses 10.20.0.0/16 and non-production 10.30.0.0/16, with no overlap with the hub VCN or the on-premises network (10.0.0.0/16)
- **Private subnets:** Separate subnets in the spoke VCN for load balancers and cluster nodes
- **DRG:** Connects FastConnect, the hub VCN and the spoke VCN, and routes traffic through the firewall
- **NAT Gateway:** Outbound internet access for installation and updates, through the hub VCN
- **Service Gateway:** Private access from the spoke VCN to Object Storage and OCIR, without passing through the firewall

#### Optional Network Connectivity Between On-Premises and OCI

##### IPsec VPN

Not required, because FastConnect is in place. It can be added as an encrypted backup path.

<details>
<summary><b>IPsec VPN architecture</b> – How an encrypted connection over the internet would reach OCI. <i>Click to show or hide the diagram.</i></summary>

<a href="images/ipsec_vpn.png"><img src="images/ipsec_vpn.png" alt="IPsec VPN architecture" width="800"></a>

</details>

##### Fast Connect

The existing FastConnect link carries both migration traffic and day-to-day access. Before migration, the team confirms:

- Bandwidth. The link provides 1 Gbps.
- Private peering to the DRG, and routes to the hub and spoke VCNs.
- Redundancy of the link.

<details>
<summary><b>FastConnect architecture</b> – How the private connection reaches OpenShift through the hub firewall. <i>Click to show or hide the diagram.</i></summary>

<a href="images/fastconnect.png"><img src="images/fastconnect.png" alt="FastConnect architecture" width="800"></a>

</details>

### Storage Architecture

- **Boot volumes and etcd:** OCI Block Volumes
- **Application volumes (RWO):** OCI Block Volumes through CSI
- **Shared application files (RWX):** OCI File Storage
- **Container images:** OCI Container Registry
- **Backups:** OCI Object Storage, with a daily copy in OCI Amsterdam

OpenShift Data Foundation (ODF) is an alternative, not used by ABC Company, for applications that need block, file and object storage inside the cluster.

<details>
<summary><b>OpenShift Data Foundation architecture</b> – How ODF pools OCI Block Volumes into one storage cluster. <i>Click to show or hide the diagram.</i></summary>

This is a general reference example. It does not show the node layout or volume sizes of ABC Company.

<a href="images/odf_architecture.png"><img src="images/odf_architecture.png" alt="OpenShift Data Foundation architecture on OCI" width="800"></a>

</details>

### Operating Model, Monitoring, and Management

OpenShift on OCI is a customer-managed solution, not an Oracle-managed solution. ABC Company manages the installation and all day-two operations, such as monitoring, updates, backups and scaling.

ABC Company can use its existing Red Hat subscription, or buy OpenShift through a private offer in Oracle Marketplace.

#### OpenShift Support

- **Installation and day-two operations:** ABC Company. If it already has a partner who can manage the solution, the partner can do this work.
- **OpenShift issues or concerns:** Contact Red Hat Support directly.
- **OCI infrastructure issues:** Contact Oracle Support for OCI compute, storage and network.

If ABC Company wants Oracle to manage its OpenShift and OCI environment, please contact your Oracle account manager, who can assist you.

### Migrating Workloads between OpenShift Clusters

Applications, images and data move to OCI over FastConnect.

![Migration approach](images/migration.png)

**1. Assess**

- List applications, images, volumes and dependencies, then group them into waves

**2. Prepare**

- Build the target cluster, test FastConnect and copy images to OCIR
- Set up sign-in to OCIR, with the credentials stored in OCI Vault
- Match the current storage classes to OCI Block Volumes and OCI File Storage

**3. Pilot**

- Migrate one low-risk application and measure the duration

**4. Migrate**

- Move application definitions and persistent data wave by wave

**5. Cut over**

- Run a final data sync, test, then switch DNS to OCI

**6. Close**

- Retire the source cluster after acceptance

**Fallback:** until cutover is accepted, traffic can be switched back to the source cluster. Any data written on OCI after cutover needs its own fallback plan.

#### OpenShift Native Migration Tools

**1. Migration Toolkit for Containers (used for ABC Company)**

- Moves namespaces, application resources and persistent data between clusters. Support for the source and target versions must be confirmed

**2. Migration Toolkit for Virtualization**

- Only if virtual machines are also moved to OpenShift Virtualization. Not needed for ABC Company today

**3. Redeploy from Git or pipelines**

- Applications without persistent data that already have automated deployment

### Target OpenShift on OCI Architecture sizing

The target keeps the capacity of the current clusters. On x86 shapes, one OCPU equals two vCPUs.

| Environment    | # Master Nodes | # Worker Nodes  | OCPU Per Node | Memory GB Per Node | Storage GB Per Node | Shared Storage in GB | Scope   |
|:---------------|:---------------|:----------------|:--------------|:-------------------|:--------------------|:---------------------|:--------|
| Production     | 3              | 6               | 8             | 64                 | 300                 | 4096                 | Migrate |
| Non-production | 3              | 3               | 4             | 32                 | 200                 | 1024                 | Migrate |

The production cluster also has three infra nodes, with 4 OCPUs and 32 GB of memory each.

# Project Implementation (Oracle Implementations Only)

This chapter applies only if ABC Company asks the Oracle team to help deliver the project. The scope and dates below are examples. After handover, ABC Company or its partner manages the environment.

## Solution Scope

### Disclaimer

Scope and any changes to it must be agreed by both ABC Company and Oracle. Changes may affect milestones. Anything not stated as in scope is out of scope.

### Overview

The Oracle team designs the target architecture, helps ABC Company install OpenShift on OCI and supports it in migrating its applications.

### Business Value

The Oracle team applies proven OCI practices to the design and build, and transfers its knowledge to ABC Company's team.

### Success Criteria

- The OpenShift cluster on OCI runs as designed in this document.
- The agreed applications run on OCI and pass ABC Company's tests.
- ABC Company's team can operate the platform independently.

## Workplan

### Deliverables

- Solution Definition Document (this document).
- Knowledge sharing session.

### Included Activities

- Set up the OCI foundation and landing zone for OpenShift.
- Configure routing between FastConnect, the hub VCN and the spoke VCN.
- Help ABC Company deploy OpenShift and the agreed storage.
- Set up monitoring and backups.
- Configure high availability, and disaster recovery with backup copies in the second region.
- Support the migration of the agreed applications.

### Timeline

- **Assess and design:** January to February 2027
- **Build and pilot:** March to April 2027
- **Migration waves:** May to August 2027
- **Cutover and handover:** September 2027

### Implementation RACI

| SN | Activity Details                          | ORACLE  | Customer |
|:---|:------------------------------------------|:--------|:---------|
| 1  | Kick off the project                      | R, A    | C        |
| 2  | Manage the project                        | R       | A        |
| 3  | Provide access to the OCI tenancy         | I       | R, A     |
| 4  | Set up the OCI foundation                 | R, A    | A, C     |
| 5  | Configure on-premises to OCI connectivity | R, A    | A, C     |
| 6  | Deploy OpenShift on OCI                   | R, C    | R, A     |
| 7  | Migrate containerized applications        | C       | R, A     |
| 8  | Configure disaster recovery               | C       | R, A     |
| 9  | Implement the storage architecture        | R, A, C | R, A, C  |
| 10 | Set up backups and monitoring             | A, C    | R, A     |

**R** = Responsible · **A** = Accountable · **C** = Consulted · **I** = Informed

The following customer stakeholders must participate in the project:

- Enterprise Architect
- Infrastructure Architect
- Backup/Recovery Team Leads
- OpenShift Architects
- Network Operations Team Leads

### Assumptions

- FastConnect provides at least 1 Gbps and is available for the whole migration.
- The hub and spoke VCN address ranges do not overlap with each other or with on-premises networks.
- The tenancy has enough service limits for the target sizing.
- ABC Company arranges the downtime needed for cutover.
- Work is done remotely during standard office hours.
- The project does not depend on the timing of other projects.
- OpenShift is deployed in the same tenancy, in a dedicated compartment.
- ABC Company does the integration work that its services need with OpenShift on OCI.
- ABC Company raises OpenShift issues with Red Hat, and OCI infrastructure issues through My Oracle Support.
- Naming conventions and resource details for OCI are provided before the build.
- Licenses from other software vendors do not limit the move to OCI.
- Extra effort beyond this scope goes through change control.

### Obligations

ABC Company will:

- Provide access to the OCI tenancy and the on-premises environment.
- Hold valid Oracle Cloud, Red Hat and third-party subscriptions and support contracts.
- Confirm application compatibility, test the applications and fix application issues.
- Manage its third-party vendors.
- Make sure its team has basic OCI and OpenShift training.

### Risks

| Risk ID | Risk                                                    | Mitigation                                                   |
|:--------|:--------------------------------------------------------|:-------------------------------------------------------------|
| RI01    | Subscriptions or service limits are not ready           | Check both before the build starts                           |
| RI02    | FastConnect bandwidth is too low for the data volume    | Test throughput and size the migration waves accordingly     |
| RI03    | Applications are not compatible with the target version | Assess early and run a pilot                                 |
| RI04    | Data loss or longer downtime during cutover             | Take backups, rehearse the cutover and agree a fallback plan |
| RI05    | Poor performance after migration                        | Test under load, monitor and adjust sizing                   |
| RI06    | Integrations such as monitoring or backup fail          | Test integrations before go-live                             |
| RI07    | Prerequisites are delayed                               | Assign an owner and a date to each one                       |
| RI08    | The operations team lacks the required skills           | Complete training before handover                            |
| RI09    | Weak disaster recovery or high availability leads to outages or data loss | Implement and test the measures agreed in the project scope  |
| RI10    | Deliverables do not meet expectations                   | Agree scope, deliverables and success criteria at the start  |

### Transition Plan

#### Introduction

After the project, ABC Company or its chosen partner takes ownership of the environment. Ongoing contacts are the Oracle Account Cloud Engineer, the Cloud Adoption Manager and [My Oracle Support](https://support.oracle.com/portal/).

#### Transition Acceptance

A closure session takes place within one to two weeks after the deliverables are complete. ABC Company then takes over operations, and Oracle's project access to the tenancy is removed. No formal sign-off is required.

# Annex

## Oracle Security, Identity, and Compliance

- [OCI security strategy](https://docs.oracle.com/en-us/iaas/Content/cloud-adoption-framework/security-strategy.htm)
- [OCI security pillar and shared security model](https://docs.oracle.com/en-us/iaas/Content/cloud-adoption-framework/security.htm)

## References

- [Best practices framework for OCI](https://docs.oracle.com/en/solutions/oci-best-practices)
- [OCI Security Guide](https://docs.oracle.com/en-us/iaas/Content/Security/Concepts/security_guide.htm)
- [OpenShift on OCI Terraform stack](https://github.com/oracle-quickstart/oci-openshift)

## Compliance and Regulations

Security and compliance in the cloud are shared between Oracle and ABC Company, as described in the [shared responsibility model](#oci-shared-security-responsibility-model).

## Additional Resources

- [Oracle Cloud Compliance](https://www.oracle.com/corporate/cloud-compliance/)
- [Oracle Security Practices](https://www.oracle.com/corporate/security-practices/)
- [Oracle Cloud Security Practices](https://www.oracle.com/corporate/security-practices/cloud/)
- [Oracle Cloud Services contracts](https://www.oracle.com/contracts/cloud-services/#online)
