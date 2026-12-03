# OKE policies

The stack creates IAM policies only when **Enable policies** is selected. Enable
**Policy dry-run** to review the generated statements without creating policy
resources.

## Policies managed by the stack

The stack generates only policies that can be derived from its configuration:

| Feature | When generated | Access granted |
| --- | --- | --- |
| Cross-compartment VCN-native networking | VCN-native CNI is selected and the OKE and network compartments differ | Worker instances in the OKE compartment, and private IPs and NSGs in the network compartment |
| Cluster encryption | A customer-managed cluster encryption key is selected | Use of the selected KMS key by an OKE cluster principal |
| Cluster Autoscaler | Cluster Autoscaler policies are selected for an enhanced cluster | Management of node pools and their required compute and network resources |
| Karpenter | Karpenter policies are selected for an enhanced cluster | Management of instances, volumes, volume attachments, and network resources; tenancy-level compartment inspection; and node registration for the target cluster |

Karpenter permissions for capacity reservations, compute clusters, cluster
placement groups, and defined tags are generated only when their corresponding
options are selected.

The `policy_statements` output provides one flat list. Use
`policy_statements_by_feature` to see why each statement was generated and
`policy_resources` to see which IAM policies the stack created.

In Karpenter dry-run output, replace `<karpenter-dynamic-group-ocid>` with the
OCID of a dynamic resource group that uses the displayed matching rule.

## Additional OKE policies

Some workloads need more access than the stack grants. Check the
[OKE policy collection](https://github.com/oracle-devrel/technology-engineering/blob/main/oci-and-db/cloud-native/devops-and-containers/oke/oke-policies/policies.md)
if you use features such as cross-compartment load balancers, reserved public
IPs, OCI Certificates, or customer-managed keys for worker and storage volumes.
