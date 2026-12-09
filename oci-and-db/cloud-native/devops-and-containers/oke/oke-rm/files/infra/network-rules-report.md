# OKE Network Rules

NSGs control traffic between OKE components and optional OCI services.
Security lists on stack-created subnets supply ICMP rules for path MTU
discovery and VCN or DRG connectivity. Pod NSG rules apply to VCN-native
pod networking only.

The broad control-plane rules allow admission and conversion webhooks to
reach workers and pods. The narrower Kubernetes port rules coexist with them.
External API access has stateless ingress and return rules; optional general
control-plane egress remains stateful.

## 1) Control Plane (`cp`)

### 1.1 NSG Rules (`cp_nsg`)

| Flow | Peer / CIDR | Protocol / Port(s) | Condition | Why this exists |
|---|---|---|---|---|
| Ingress + Egress pair | `worker_nsg` | TCP 12250 | Always | Worker-to-control-plane kubelet channel. |
| Ingress + Egress pair | `cp_nsg` (self) | TCP 6443 | Always | Control-plane internal API communication. |
| Ingress + Egress pair | `bastion_subnet_cidr` | TCP 6443 | `create_bastion_subnet` | Bastion access to Kubernetes API server. |
| Ingress + Egress pair | `pod_nsg` | TCP 12250 | `local.is_npn` | Explicit pod-network kubelet channel from the CP point of view; intentionally coexists with broader CP↔Pod webhook-safe policy. |
| Ingress + Egress pair | `pod_nsg` | TCP 6443 | `local.is_npn` | Explicit Kubernetes API server path to/from pods; intentionally coexists with broader CP↔Pod webhook-safe policy. |
| Ingress + Egress pair | `worker_nsg` | TCP 6443 | Always | Worker access/response path to Kubernetes API server. |
| Ingress + Egress pair | `cp_allowed_source_cidr` | TCP 6443 | One pair per configured CIDR | External Kubernetes API access and return traffic. |
| Ingress + Egress pair | `worker_nsg` | TCP 10250 | Always | Kubelet health check channel between CP and workers. |
| Ingress + Egress pair | `pod_nsg` | TCP (all ports) | `local.is_npn` | Broad CP↔Pod safety-net for webhook and controller traffic variability (kept by design). |
| Ingress + Egress pair | OCI Services CIDR (`SERVICE_CIDR_BLOCK`) | TCP (all ports) | Always | Private access path to OCI regional services. |
| Egress only | `var.cp_egress_cidr` | TCP (all ports) | `local.create_cp_external_traffic_rule` | Broad stateful external outbound path; kept stateful by design to avoid insecure stateless Internet-wide return exposure. |

### 1.2 Control Plane Subnet Security List (`cp_sl`)

| Direction | Source/Destination | Protocol | Purpose |
|---|---|---|---|
| Ingress | `0.0.0.0/0` | ICMP type 3 code 4 | Path MTU discovery from non-OCI communication. |
| Egress | `0.0.0.0/0` | ICMP type 3 code 4 | Path MTU discovery responses. |
| Ingress | `VCN CIDR` | ICMP type 3 | Fast-fail ICMP within VCN. |
| Egress | `VCN CIDR` | ICMP type 3 | Fast-fail ICMP responses within VCN. |

## 2) Worker Nodes (`worker`)

### 2.1 NSG Rules (`worker_nsg`)

| Flow | Peer / CIDR | Protocol / Port(s) | Condition | Why this exists |
|---|---|---|---|---|
| Ingress + Egress pair | `cp_nsg` | ALL | Always | Broad CP↔worker webhook reliability safety-net; intentionally coexists with explicit CP worker-port rules. |
| Ingress + Egress pair | `pod_nsg` | ALL | `local.is_npn` | Pod↔worker communication in VCN-native mode. |
| Ingress + Egress pair | `worker_nsg` (self) | ALL | Always | Worker-to-worker cluster traffic. |
| Ingress + Egress pair | `oke_lb_nsg` | TCP 10256 | Always | LB health checks to node services. |
| Ingress + Egress pair | `oke_lb_nsg` | TCP 30000-32767 | Always | NodePort service traffic (TCP). |
| Ingress + Egress pair | `oke_lb_nsg` | UDP 30000-32767 | Always | NodePort service traffic (UDP). |
| Ingress + Egress pair | `bastion_subnet_cidr` | TCP 22 | `create_bastion_subnet` | SSH admin access from bastion subnet. |
| Egress only | `0.0.0.0/0` | ALL | `allow_worker_nat_egress` | Internet egress via NAT path. |
| Ingress + Egress pair | `cp_nsg` | TCP 6443 | Always | Explicit canonical Kubernetes API path; intentionally kept with CP↔worker ALL rule for reliability. |
| Ingress + Egress pair | OCI Services CIDR (`SERVICE_CIDR_BLOCK`) | TCP (all ports) | Always | Access to OCI regional services. |
| Ingress + Egress pair | `cp_nsg` | TCP 10250 | Always | Explicit kubelet health channel; intentionally kept with CP↔worker ALL rule for operability clarity. |
| Ingress + Egress pair | `cp_nsg` | TCP 12250 | Always | Explicit kubelet data channel; intentionally kept with CP↔worker ALL rule for operability clarity. |
| Ingress + Egress pair | `fss_nsg` | UDP 111 | Always | NFS portmapper (UDP) for FSS. |
| Ingress + Egress pair | `fss_nsg` | TCP 111 | Always | NFS portmapper (TCP) for FSS. |
| Ingress + Egress pair | `fss_nsg` | TCP 2048-2050 | Always | NFS traffic to FSS mounts. |
| Ingress + Egress pair | `fss_nsg` | UDP 2048 | Always | NFS UDP traffic to FSS mounts. |
| Ingress + Egress pair | `fss_nsg` | TCP 2051 | Always | Encrypted in-transit NFS traffic. |
| Ingress + Egress pair | `db[postgres]` | TCP 5432 | `!local.is_npn && !var.separate_db_nsg && local.create_db_nsg && contains(var.db_service_list,"postgres")` | Worker apps to Postgres when shared app NSG model is used. |
| Ingress + Egress pair | `db[cache]` | TCP 6379 | `!local.is_npn && !var.separate_db_nsg && local.create_db_nsg && contains(var.db_service_list,"cache")` | Worker apps to OCI Cache. |
| Ingress + Egress pair | `db[oracledb]` | TCP 1521-1522 | `!local.is_npn && !var.separate_db_nsg && local.create_db_nsg && contains(var.db_service_list,"oracledb")` | Worker apps to Oracle DB. |
| Ingress + Egress pair | `db[oracledb]` | TCP 27017 | `!local.is_npn && !var.separate_db_nsg && local.create_db_nsg && contains(var.db_service_list,"oracledb")` | Worker apps to Oracle Mongo API. |
| Ingress + Egress pair | `db[mysql]` | TCP 3306 | `!local.is_npn && !var.separate_db_nsg && local.create_db_nsg && contains(var.db_service_list,"mysql")` | Worker apps to MySQL classic. |
| Ingress + Egress pair | `db[mysql]` | TCP 33060 | `!local.is_npn && !var.separate_db_nsg && local.create_db_nsg && contains(var.db_service_list,"mysql")` | Worker apps to MySQL X protocol. |
| Ingress + Egress pair | `streaming` NSG | TCP 9092 | `!is_npn && create_streaming_nsg` | Worker apps to OCI Streaming Kafka endpoint. |
| Ingress + Egress pair | `streaming` NSG | TCP 443 | `!is_npn && create_streaming_nsg` | Worker apps to OCI Streaming REST endpoint. |

### 2.2 Worker Subnet Security List (`worker_sl`)

| Direction | Source/Destination | Protocol | Purpose |
|---|---|---|---|
| Ingress | `0.0.0.0/0` | ICMP type 3 code 4 | Path MTU discovery from non-OCI communication. |
| Egress | `0.0.0.0/0` | ICMP type 3 code 4 | Path MTU discovery responses. |
| Ingress | `VCN CIDR` | ICMP type 3 | Fast-fail ICMP within VCN. |
| Egress | `VCN CIDR` | ICMP type 3 | Fast-fail ICMP responses within VCN. |

## 3) Pods (`pod`)

### 3.1 NSG Rules (`pod_nsg`) (only when `local.is_npn`)

| Flow | Peer / CIDR | Protocol / Port(s) | Condition | Why this exists |
|---|---|---|---|---|
| Ingress + Egress pair | `pod_nsg` (self) | ALL | `local.is_npn` | Pod-to-pod cluster traffic. |
| Ingress + Egress pair | `worker_nsg` | ALL | `local.is_npn` | Cross-node pod traffic and hostNetwork/NodePort paths. |
| Ingress + Egress pair | `cp_nsg` | ALL | `local.is_npn` | Broad CP↔pod webhook reliability safety-net; intentionally coexists with explicit CP↔pod API rules. |
| Ingress + Egress pair | `oke_lb_nsg` | TCP (all ports) | `local.is_npn` | LB as backend to pods (TCP). |
| Ingress + Egress pair | `oke_lb_nsg` | UDP (all ports) | `local.is_npn` | LB as backend to pods (UDP). |
| Egress only | `0.0.0.0/0` | ALL | `local.is_npn && allow_pod_nat_egress` | Pod internet egress through NAT path. |
| Ingress + Egress pair | `cp_nsg` | TCP 6443 | `local.is_npn` | Explicit canonical Kubernetes API path; intentionally kept with CP↔pod ALL rule for reliability. |
| Ingress + Egress pair | OCI Services CIDR (`SERVICE_CIDR_BLOCK`) | TCP (all ports) | `local.is_npn` | Pod access to OCI regional services. |
| Ingress + Egress pair | `fss_nsg` | UDP 111 | `local.is_npn && create_fss` | NFS portmapper for direct pod and Virtual Node access to FSS. |
| Ingress + Egress pair | `fss_nsg` | TCP 111 | `local.is_npn && create_fss` | NFS portmapper for direct pod and Virtual Node access to FSS. |
| Ingress + Egress pair | `fss_nsg` | TCP 2048-2050 | `local.is_npn && create_fss` | NFS traffic from directly addressed pods to FSS mounts. |
| Ingress + Egress pair | `fss_nsg` | UDP 2048 | `local.is_npn && create_fss` | NFS UDP traffic from directly addressed pods to FSS mounts. |
| Ingress + Egress pair | `fss_nsg` | TCP 2051 | `local.is_npn && create_fss` | Encrypted in-transit NFS traffic from directly addressed pods. |
| Ingress + Egress pair | `db[postgres]` | TCP 5432 | `local.is_npn && !var.separate_db_nsg && local.create_db_nsg && contains(var.db_service_list,"postgres")` | Pod apps to Postgres when shared app NSG model is used. |
| Ingress + Egress pair | `db[cache]` | TCP 6379 | `local.is_npn && !var.separate_db_nsg && local.create_db_nsg && contains(var.db_service_list,"cache")` | Pod apps to OCI Cache. |
| Ingress + Egress pair | `db[oracledb]` | TCP 1521-1522 | `local.is_npn && !var.separate_db_nsg && local.create_db_nsg && contains(var.db_service_list,"oracledb")` | Pod apps to Oracle DB. |
| Ingress + Egress pair | `db[oracledb]` | TCP 27017 | `local.is_npn && !var.separate_db_nsg && local.create_db_nsg && contains(var.db_service_list,"oracledb")` | Pod apps to Oracle Mongo API. |
| Ingress + Egress pair | `db[mysql]` | TCP 3306 | `local.is_npn && !var.separate_db_nsg && local.create_db_nsg && contains(var.db_service_list,"mysql")` | Pod apps to MySQL classic. |
| Ingress + Egress pair | `db[mysql]` | TCP 33060 | `local.is_npn && !var.separate_db_nsg && local.create_db_nsg && contains(var.db_service_list,"mysql")` | Pod apps to MySQL X protocol. |
| Ingress + Egress pair | `streaming` NSG | TCP 9092 | `local.is_npn && create_streaming_nsg` | Pod apps to OCI Streaming Kafka endpoint. |
| Ingress + Egress pair | `streaming` NSG | TCP 443 | `local.is_npn && create_streaming_nsg` | Pod apps to OCI Streaming REST endpoint. |

### 3.2 Pod Subnet Security List (`pod_sl`)

| Direction | Source/Destination | Protocol | Purpose |
|---|---|---|---|
| Ingress | `0.0.0.0/0` | ICMP type 3 code 4 | Path MTU discovery from non-OCI communication. |
| Egress | `0.0.0.0/0` | ICMP type 3 code 4 | Path MTU discovery responses. |
| Ingress | `VCN CIDR` | ICMP type 3 | Fast-fail ICMP within VCN. |
| Egress | `VCN CIDR` | ICMP type 3 | Fast-fail ICMP responses within VCN. |

## 4) Load Balancers (`lb`)

There are two LB NSGs in this module:
- `oke_lb_nsg` (backend connectivity to workers/pods)
- `oke_lb_nsg_frontend` (public 80/443 exposure)

### 4.1 LB Backend NSG Rules (`oke_lb_nsg`)

| Flow | Peer / CIDR | Protocol / Port(s) | Condition | Why this exists |
|---|---|---|---|---|
| Ingress + Egress pair | `worker_nsg` | TCP 30000-32767 | Always | NodePort service traffic between LB and workers. |
| Ingress + Egress pair | `worker_nsg` | UDP 30000-32767 | Always | NodePort service traffic between LB and workers (UDP). |
| Ingress + Egress pair | `worker_nsg` | TCP 10256 | Always | LB health-check channel to workers. |
| Ingress + Egress pair | `pod_nsg` | TCP (all ports) | `local.is_npn` | Pods as direct LB backends (TCP). |
| Ingress + Egress pair | `pod_nsg` | UDP (all ports) | `local.is_npn` | Pods as direct LB backends (UDP). |

### 4.2 LB Frontend NSG Rules (`oke_lb_nsg_frontend`)

| Flow | Peer / CIDR | Protocol / Port(s) | Condition | Why this exists |
|---|---|---|---|---|
| Ingress | `0.0.0.0/0` | TCP 80 | Always | Public HTTP ingress. |
| Egress | `0.0.0.0/0` | TCP source port 80 | Always | HTTP response/egress path. |
| Ingress | `0.0.0.0/0` | TCP 443 | Always | Public HTTPS ingress. |
| Egress | `0.0.0.0/0` | TCP source port 443 | Always | HTTPS response/egress path. |

### 4.3 LB Subnet Security Lists (`external_lb_sl`, `internal_lb_sl`)

| Subnet SL | Direction | Source/Destination | Protocol | Purpose |
|---|---|---|---|---|
| External LB | Ingress | `0.0.0.0/0` | ICMP type 3 code 4 | Path MTU discovery. |
| External LB | Egress | `0.0.0.0/0` | ICMP type 3 code 4 | Path MTU responses. |
| External LB | Ingress | `VCN CIDR` | ICMP type 3 | Fast-fail ICMP within VCN. |
| External LB | Egress | `VCN CIDR` | ICMP type 3 | Fast-fail ICMP responses. |
| Internal LB | Ingress | `0.0.0.0/0` | ICMP type 3 code 4 | Path MTU discovery. |
| Internal LB | Egress | `0.0.0.0/0` | ICMP type 3 code 4 | Path MTU responses. |
| Internal LB | Ingress | `VCN CIDR` | ICMP type 3 | Fast-fail ICMP within VCN. |
| Internal LB | Egress | `VCN CIDR` | ICMP type 3 | Fast-fail ICMP responses. |

## 5) Database and Messaging NSGs

Database NSGs are independent from database subnet creation. When `create_database_nsgs` is enabled and `db_service_list` is non-empty, the stack creates one database-side NSG per selected service. PostgreSQL uses TCP 5432, OCI Cache uses TCP 6379, Oracle Database uses TCP 1521-1522 and 27017, and MySQL uses TCP 3306 and 33060.

When `separate_db_nsg` is `false`, those database NSGs communicate directly with the main pod NSG in VCN-native mode or the worker NSG in Flannel mode. When it is `true`, the stack creates a dedicated client-side NSG per selected service so customers can attach database access only to the intended applications.

For OpenSearch, attach the generated database-side NSG to your service. It
allows TCP 9200 (API) and 5601 (Dashboards) from the same client NSG. The stack
creates network rules only, not an OpenSearch cluster.

When `create_streaming_nsg` is enabled, the stack creates an OCI Streaming NSG and bidirectional stateless rules for Kafka on TCP 9092 and the REST API on TCP 443. The peer is the pod NSG in VCN-native mode or the worker NSG in Flannel mode.

For [OCI Streaming with Apache Kafka](https://docs.oracle.com/en-us/iaas/Content/kafka/gs.htm),
a stack-created messaging subnet automatically allows stateless TCP ingress on
9092 (SASL/SCRAM) and 9093 (mTLS) from the stack-created pod subnet CIDRs in
VCN-native mode or the worker subnet CIDR in Flannel mode. Only the matching
client NSG gets egress rules, restricted to those ports and the messaging
subnet CIDR. The messaging security list and client NSG also allow stateless
replies from source port 9092 or 9093 between the same CIDRs.
There is no OSAK opt-out. Reused subnets and OCI Streaming NSG rules are unchanged.

## 6) Important conditional behavior

| Variable / Local | Effect on rules |
|---|---|
| `local.is_npn` | Enables pod subnet + pod NSG + all pod-related CP/worker/LB rules. |
| `allow_worker_nat_egress` | Enables worker egress rule to `0.0.0.0/0`. |
| `allow_pod_nat_egress` | Enables pod egress rule to `0.0.0.0/0` (NPN only). |
| `create_bastion_subnet` | Enables CP↔bastion API and worker↔bastion SSH rules. |
| `create_db_subnet` | Creates the optional database subnet only; it does not control database NSGs. |
| `create_database_nsgs` + `db_service_list` | Creates DB-side NSGs and rules for the selected services. |
| `separate_db_nsg` | When `false`, DB service rules are attached directly to worker/pod NSGs; when `true`, dedicated app DB NSGs are used instead. |
| `create_streaming_nsg` | Enables Streaming-related rules (Kafka 9092 and REST 443). |
| `create_fss` + `local.is_npn` | Enables bidirectional NFS rules between the pod and FSS NSGs for direct pod and Virtual Node mounts. |
| `cp_allowed_source_cidr` | Sets source/destination for CP API external 6443 rule pair. |
| `cp_egress_cidr` + `allow_external_cp_traffic` + CP subnet mode | Controls CP external egress rule creation. |
