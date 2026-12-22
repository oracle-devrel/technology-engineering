# OKE Resource Manager Release Notes

## 2.0.1

- Add stateless TCP 9092 and 9093 rules and matching return rules for OCI Streaming with Apache Kafka on
  stack-created messaging subnets, scoped to the OKE client subnet CIDRs.
  OCI Streaming NSG rules are unchanged.
- Include the published 2.0.0 Node Pools labels and defaults: creation is
  unchecked and the managed boot volume defaults to 70 GB.

## 2.0.0

- Deploy networking and an optional OKE cluster from a single stack. Choose a
  new or existing VCN, with or without a cluster.
- Add managed worker pools in the form or use advanced JSON for options such
  as virtual nodes, GVA, and cloud-init.
- Choose an internal or external load balancer subnet as the cluster default.
  The internal subnet takes precedence when both are selected.
- Use the default `iptables` mode or opt in to `nftables` on Enhanced clusters.
  The stack supplies a command to update the existing kube-proxy ConfigMap.
  You can also manage the ConfigMap through GitOps.

Deploy `oke-rm.zip` as a new Resource Manager stack. Do not replace the
configuration ZIP on a legacy network or OKE stack: the unified stack uses
different Terraform resource addresses.

## 1.5.1

Released: 14.10.2026

### Changes

- Upgrade `oracle-terraform-modules/oke/oci` from 5.5.1 to 5.5.2.
- Include upstream fixes for one-hour node-pool eviction grace duration normalization and explicit IPv6 CIDR handling. This stack continues to configure IPv4 only.
- Update both deployment buttons to release `oke-rm-1.5.1`. The infrastructure archive is unchanged from 1.5.0.

No stack input or provider version changes.

Upstream details: [OKE module 5.5.2](https://github.com/oracle-terraform-modules/terraform-oci-oke/releases/tag/v5.5.2).

---

## 1.5.0

### Changes

- Make the default load balancer subnet optional. An empty selection creates the OKE cluster without a default service load balancer subnet; no load balancer is created during cluster provisioning.
- Move disabled managed, GVA, system, and virtual worker-pool examples into the code-configurable `worker_pools` input in `node-pools.tf`. Keep this input hidden in the Resource Manager form.
- Preserve system-node cloud-init and support raw, base64, and bundled-file cloud-init content.
- Validate worker-pool modes, pool sizes, availability-domain selections, managed-node GVA, and virtual-node-only taints.
- Add OpenSearch to the optional database networking configuration. One service NSG permits TCP 9200 (API) and 5601 (Dashboards), with matching stateless return rules and existing shared/dedicated pod or worker client selection.
- Keep managed Data Prepper and OpenTelemetry ingestion outside the OKE provisioning stack.
- Correct Resource Manager policy visibility, tag compartment dependencies, and policy output types.
- Document the private-template installer in OCI Cloud Shell, immediately after the two Deploy to Oracle Cloud buttons.
- Update both deployment buttons to release `oke-rm-1.5.0`.

### Upgrade Notes

Existing LB subnet selections remain valid. If no default is configured, supply the appropriate subnet annotations on Kubernetes LoadBalancer Services when needed.

Existing `worker_pools` stack inputs take precedence over code defaults. Review pool changes carefully: disabling or removing a pool can destroy it. The supplied examples remain disabled by default.

The OpenSearch network feature does not provision OpenSearch. Attach its generated NSG to the service. Existing configurations that used the unreleased OpenTelemetry rules will remove ports 21890, 21891, and 21892 when applied.

Tenancy-injected defined tags can appear as unrelated plan drift. Review them separately; this release does not introduce a tag-ownership policy or the unrelated frontend-rule lifecycle change.

### Verification

- Terraform formatting and validation passed for both stacks. All 47 native tests passed: 14 infrastructure and 33 OKE tests.
- Functional testing in eu-amsterdam-1 created an ACTIVE public-endpoint, VCN-native OKE cluster without a default LB subnet, with managed and system worker pools.
- Resource Manager graphical checks verified the optional LB subnet and code-only worker-pool configuration.
- OpenSearch API and Dashboards connectivity succeeded from an OKE pod after removing all 12 OpenTelemetry-related rules. Both TLS certificates validated: API returned HTTP 401 without credentials; Dashboards returned HTTP 302 to login.
- The test did not validate authenticated search operations or OpenTelemetry ingestion.
- Cleanup removed the OKE cluster, both worker pools and boot volumes, all 166 infrastructure resources, and both temporary Resource Manager stacks. OpenSearch was deleted; the unused test Vault and key are pending deletion under OCI's mandatory retention period.

### SHA-256

```text
986a878cc77a9809b070e897e8bcce2068ccac26a6b7976762b1e0bcf8aba1fb  infra.zip
7359ea4b8d80fb803679285a3e3bdfa3c467e478f1de2fca59a1e221a78ed234  oke.zip
```

---

## 1.4.0

### Changes

- Accept multiple IPv4 CIDRs for control-plane API access and external egress.
- Use an empty list to omit external rules without changing internal OKE rules.

### Upgrade Notes

The existing input names remain `cp_allowed_source_cidr` and `cp_egress_cidr`, but their types change from string to list(string). Convert saved scalar values before planning:

```hcl
cp_allowed_source_cidr = ["192.0.2.10/32", "198.51.100.0/24"]
cp_egress_cidr         = ["10.10.0.0/16", "10.20.0.0/16"]
```

Keep the previous CIDR first to retain the existing rule at index zero. Append additional entries where possible; reordering can update indexed rules. Defaults remain `["0.0.0.0/0"]`; restrict access appropriately.

Review the plan before applying the upgrade.

### SHA-256

```text
3722860407945386b54f985c0acfbeab9beef593b825db2b829079305d6891a9  infra.zip
1e6a97c685e400af44b591ce983a5a1f8733b3e27f9603e90391c615ed88e5d0  oke.zip
```
