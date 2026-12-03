# OKE Resource Manager Quickstart

Use one OCI Resource Manager stack to set up networking and, optionally,
an Oracle Kubernetes Engine (OKE) cluster.

## Architecture

Example OKE network with VCN-native pod networking and optional subnets and services.

![Example OKE network architecture](files/images/architecture.png)

## Deploy the stack

[![Deploy to Oracle Cloud](https://oci-resourcemanager-plugin.plugins.oci.oraclecloud.com/latest/deploy-to-oracle-cloud.svg)](https://cloud.oracle.com/resourcemanager/stacks/create?zipUrl=https://github.com/oracle-devrel/technology-engineering/releases/download/oke-rm-2.0.0/oke-rm.zip)

To reuse the unified stack within your tenancy,
[install it as a private template in OCI Cloud Shell](https://cloud.oracle.com/?region=home&cs_repo_url=https%3A%2F%2Fgithub.com%2Falcampag%2Foke-rm-private-templates.git&cs_branch=main&cs_initscript_path=install-private-templates.sh&cs_readme_path=README.md&cs_open_ce=false).
The installer registers one template without deploying infrastructure. If it
doesn't start automatically, run `bash install-private-templates.sh` from the
cloned repository in Cloud Shell.

To deploy from source, build the ZIP and upload it to Resource Manager:

```sh
python3 scripts/package.py /tmp/oke-rm.zip
```

You can also run Terraform directly from `files/`.

### 1. Choose the network

Select **New VCN** to create a VCN with the subnets and gateways you need.
To reuse a VCN, select it and choose any existing subnets the cluster will use.
For NSGs only, reuse a VCN and leave cluster, gateway, and DRG creation off.
The stack does not change existing subnet route tables.

Review which subnets are public and restrict the control-plane source and
egress CIDRs to the networks you need. The defaults are `0.0.0.0/0`; an empty
list omits the corresponding external rules. See the
[network rules](files/infra/network-rules-report.md) for ports and access details.

### 2. Configure OKE

Turn on **Create OKE cluster**, or leave it off for a network-only deployment.
When reusing subnets, choose a control-plane subnet and a private worker
subnet. If you use VCN-native pod networking, choose a private pod subnet too.

In **Load Balancer Network**, the internal subnet is the default when it is
available and its box is checked. It takes precedence if both boxes are checked.
If neither checked option has a subnet, there is no default; specify a subnet
through Service annotations. Kubernetes provisions load balancers when you
create a `LoadBalancer` Service.

In **Worker Pools**, add and enable the managed pools you need. Use advanced
mode for options such as virtual nodes, labels, or cloud-init. See
[worker pool examples](files/worker-pools.md).

IAM policy creation is off by default. Use **Policy dry-run** with **Enable
policies** to review the proposed access before granting it. See
[OKE policies](files/oke/POLICIES.md).

### 3. Plan and apply

Run a plan in Resource Manager and review it before applying. Turning off
**Create OKE cluster** after deployment removes the cluster and its managed
pools. Changing the VCN mode can replace network resources.

## Optional: kube-proxy with nftables

On Enhanced clusters, kube-proxy defaults to `iptables`. Before switching,
check the [Kubernetes requirements for nftables mode](https://kubernetes.io/docs/reference/networking/virtual-ips/#nftables-proxy-mode).
Then select `nftables` under **Add-ons > Kube-proxy mode** and apply.
The stack enables ConfigMap customization but does not edit the ConfigMap or
switch the running proxy.

After applying, confirm that `kubectl` points to the intended cluster and run
the `kubeproxy_nftables_command` output with `kubectl` and `jq`. It requires
an existing `kube-system/kube-proxy` ConfigMap. Or use GitOps: set its
`config.conf` mode to `nftables` without changing the other settings, and
restart the kube-proxy DaemonSet after the change syncs.

## Next steps

- [Add Karpenter](files/oke-oci-karpenter-guide.md) for elastic worker capacity.
- [Set up application delivery with OCI DevOps](../../devops/oci-devops-rm/README.md)
  or [bootstrap GitOps with Argo CD or Flux](../oke-gitops/README.md).
- For GPU and RDMA deployments, see the
  [OCI HPC OKE Quickstart](https://github.com/oracle-quickstart/oci-hpc-oke).

## License

Copyright (c) 2026 Oracle and/or its affiliates.

Licensed under the Universal Permissive License (UPL), Version 1.0.

See [LICENSE](https://github.com/oracle-devrel/technology-engineering/blob/main/LICENSE.txt) for more details.
