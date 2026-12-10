# Add Karpenter to OKE

Run the Karpenter controller on a fixed OKE worker pool so it stays available
even when it has scaled application nodes to zero.

## 1. Prepare the Resource Manager stack

In Resource Manager, enable **Create OKE cluster** and configure:

- **Cluster type:** Enhanced cluster
- **Enable policies:** selected
- **Create Karpenter policies:** selected
- **Karpenter namespace:** `karpenter`
- **Karpenter service account:** `karpenter`
- **Policy dry-run:** cleared for the final apply
- **Karpenter identity domain** and a tenancy-unique dynamic group name

Enable optional Karpenter permissions only for features you use. See
[OKE policies](oke/POLICIES.md).

In **Worker Pools > advanced**, set `create` to `true` and `size` to `2` in
the `np-system` example. Keep its label and cloud-init settings: the Helm
values below use them to schedule the controller. After applying the stack,
check that both fixed nodes are ready before installing Karpenter:

```sh
kubectl get nodes -l node-role/system=true
```

## 2. Check KPO and networking prerequisites

Choose a Helm chart version compatible with your Kubernetes version using the
[OCI compatibility table](https://docs.oracle.com/en-us/iaas/Content/ContEng/Tasks/conteng-kpo.htm#prerequisites).
The example below assumes VCN-native pod networking with CNI 3.2.0 or later.

### Select the network resources

Record these values from the unified stack outputs after applying:

- `worker_subnet_id`;
- `worker_nsg_id`;
- `pod_subnet_id`; and
- `pod_nsg_id`.

## 3. Install KPO

Add the official Helm repository and inspect the selected chart:

```shell
: "${KPO_VERSION:?Set KPO_VERSION to the compatible chart version without the leading v}"

helm repo add karpenter-provider-oci \
  https://oracle.github.io/karpenter-provider-oci/charts
helm repo update karpenter-provider-oci
helm show values karpenter-provider-oci/karpenter \
  --version "${KPO_VERSION}"
```

Obtain the private Kubernetes API endpoint from the cluster details in OCI, or
with the OCI CLI:

```shell
oci ce cluster get \
  --cluster-id <cluster-ocid> \
  --query 'data.endpoints."private-endpoint"' \
  --raw-output | sed 's/:6443$//'
```

The Helm value requires the private endpoint IP without the `:6443` port.

Create `karpenter-values.yaml`:

```yaml
serviceAccount:
  name: karpenter

nodeSelector:
  kubernetes.io/os: linux
  node-role/system: "true"

tolerations:
  - key: CriticalAddonsOnly
    operator: Exists

settings:
  clusterCompartmentId: <oke-compartment-ocid>
  vcnCompartmentId: <network-compartment-ocid>
  apiserverEndpoint: <private-api-endpoint-ip>
  ociVcnIpNative: true
  ipFamilies:
    - IPv4
```

The namespace and service account must match the values used when the OKE stack
created the Karpenter workload identity policies.

Install and verify KPO:

```shell
helm upgrade --install karpenter karpenter-provider-oci/karpenter \
  --version "${KPO_VERSION}" \
  --namespace karpenter \
  --create-namespace \
  --values karpenter-values.yaml

kubectl --namespace karpenter rollout status deployment/karpenter \
  --timeout=180s
kubectl --namespace karpenter get pods
```

## 4. Create an OCINodeClass

Save the following as `oci-nodeclass.yaml`:

```yaml
apiVersion: oci.oraclecloud.com/v1beta1
kind: OCINodeClass
metadata:
  name: general
spec:
  shapeConfigs:
    - ocpus: 2
      memoryInGbs: 8
    - ocpus: 4
      memoryInGbs: 16
  volumeConfig:
    bootVolumeConfig:
      sizeInGBs: 100
      imageConfig:
        imageType: OKEImage
        imageFilter:
          osFilter: "Oracle Linux"
          osVersionFilter: "9"
  networkConfig:
    primaryVnicConfig:
      subnetConfig:
        subnetId: <worker-subnet-ocid>
      networkSecurityGroupConfigs:
        - networkSecurityGroupId: <worker-nsg-ocid>
    secondaryVnicConfigs:
      - subnetConfig:
          subnetId: <pod-subnet-ocid>
        networkSecurityGroupConfigs:
          - networkSecurityGroupId: <pod-nsg-ocid>
        ipCount: 32
```

Replace the subnet and NSG placeholders with the stack outputs. For other CNI
versions or IP counts, check the [OCI networking requirements](https://docs.oracle.com/en-us/iaas/Content/ContEng/Tasks/conteng-kpo.htm).

Apply the resource and wait for KPO to resolve its image and network selectors:

```shell
kubectl apply -f oci-nodeclass.yaml
kubectl wait --for=condition=Ready ocinodeclass/general --timeout=180s
kubectl describe ocinodeclass general
```

Do not continue until the `OCINodeClass` reports `Ready=True`.

## 5. Create a general NodePool

Save the following as `karpenter-nodepool.yaml`:

```yaml
apiVersion: karpenter.sh/v1
kind: NodePool
metadata:
  name: general
spec:
  template:
    metadata:
      labels:
        workload-tier: karpenter
    spec:
      nodeClassRef:
        group: oci.oraclecloud.com
        kind: OCINodeClass
        name: general
      requirements:
        - key: karpenter.sh/capacity-type
          operator: In
          values:
            - on-demand
        - key: oci.oraclecloud.com/instance-shape
          operator: In
          values:
            - VM.Standard.E5.Flex
      expireAfter: Never
      terminationGracePeriod: 120m
  disruption:
    consolidationPolicy: WhenEmpty
    consolidateAfter: 10m
    budgets:
      - nodes: 5%
  limits:
    cpu: 64
    memory: 256Gi
```

Apply and validate the pool:

```shell
kubectl apply -f karpenter-nodepool.yaml
kubectl get nodepool general
kubectl describe nodepool general
```

## 6. Test node provisioning

This deployment can schedule only on the Karpenter pool because it selects the
label defined in the `NodePool`:

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: inflate
spec:
  replicas: 1
  selector:
    matchLabels:
      app: inflate
  template:
    metadata:
      labels:
        app: inflate
    spec:
      nodeSelector:
        workload-tier: karpenter
      containers:
        - name: pause
          image: registry.k8s.io/pause:3.10
          resources:
            requests:
              cpu: 100m
              memory: 128Mi
```

Save it as `inflate.yaml`, then run:

```shell
kubectl apply -f inflate.yaml
kubectl get nodeclaims,nodes,pods -o wide
kubectl wait --for=condition=Available deployment/inflate --timeout=15m
```

If provisioning fails, inspect:

```shell
kubectl describe ocinodeclass general
kubectl describe nodepool general
kubectl get nodeclaims
kubectl --namespace karpenter logs deployment/karpenter --all-containers
```

Typical causes are unmatched network selectors, incorrect workload identity
namespace or service account values, an incompatible KPO/CNI version, OCI
service limits, or unavailable shape capacity.

## 7. Remove Karpenter safely

Delete application workloads and Karpenter `NodePool` resources while the KPO
controller is still running. This allows KPO to terminate the instances it
created:

```shell
kubectl delete -f inflate.yaml
kubectl delete -f karpenter-nodepool.yaml
kubectl wait --for=delete nodeclaim \
  --selector karpenter.sh/nodepool=general \
  --timeout=15m
```

Wait until no Karpenter `NodeClaim` resources remain, then remove the node class
and controller:

```shell
kubectl delete -f oci-nodeclass.yaml
helm uninstall karpenter --namespace karpenter
```

Complete these steps before deleting the OKE cluster to avoid leaving
Karpenter-created compute, VNIC, or boot-volume resources behind.
