output "vcn_id" {
  value = module.network.vcn_id
}

output "cp_subnet_id" {
  value = local.cp_subnet_id
}

output "worker_subnet_id" {
  value = local.worker_subnet_id
}

output "pod_subnet_id" {
  value = local.pod_subnet_id
}

output "external_lb_subnet_id" {
  value = module.network.external_lb_subnet_id
}

output "internal_lb_subnet_id" {
  value = module.network.internal_lb_subnet_id
}

output "bastion_subnet_id" {
  value = module.network.bastion_subnet_id
}

output "db_subnet_id" {
  value = module.network.db_subnet_id
}

output "msg_subnet_id" {
  value = module.network.msg_subnet_id
}

output "cp_nsg_id" {
  value = module.network.cp_nsg_id
}

output "worker_nsg_id" {
  value = module.network.worker_nsg_id
}

output "pod_nsg_id" {
  value = module.network.pod_nsg_id
}

output "lb_nsg_id" {
  value = module.network.lb_nsg_id
}

output "fss_nsg_id" {
  value = module.network.fss_nsg_id
}

output "database_nsg_ids" {
  value = module.network.database_nsg_ids
}

output "database_client_nsg_ids" {
  value = module.network.database_client_nsg_ids
}

output "streaming_nsg_id" {
  value = module.network.streaming_nsg_id
}

output "network_resource_suffix" {
  value = module.network.network_resource_suffix
}

output "karpenter_worker_role_tag_value" {
  value = module.network.karpenter_worker_role_tag_value
}

output "karpenter_pod_role_tag_value" {
  value = module.network.karpenter_pod_role_tag_value
}

output "nsg_names" {
  value = module.network.nsg_names
}

output "cluster_id" {
  value = var.create_cluster ? module.cluster[0].cluster_id : null
}

output "worker_pools" {
  value = var.create_cluster ? module.cluster[0].worker_pools : null
}

locals {
  kubeproxy_nftables_command = <<-COMMAND
    configmap="$(kubectl -n kube-system get configmap kube-proxy -o json)" &&
    patch="$(printf '%s\n' "$configmap" | jq -ce '{metadata:{resourceVersion:.metadata.resourceVersion},data:{"config.conf":(.data["config.conf"] | fromjson | .mode="nftables" | tojson)}}')" &&
    kubectl -n kube-system patch configmap kube-proxy --type=merge --patch "$patch" &&
    kubectl -n kube-system rollout restart daemonset/kube-proxy &&
    kubectl -n kube-system rollout status daemonset/kube-proxy --timeout=5m
  COMMAND
}

output "kubeproxy_nftables_command" {
  description = "Optional command to configure and restart kube-proxy on the cluster selected by kubectl."
  value       = var.create_cluster && var.kubeproxy_mode == "nftables" ? local.kubeproxy_nftables_command : null
}

output "oidc_discovery_endpoint" {
  value = var.create_cluster ? module.cluster[0].oidc_discovery_endpoint : null
}

output "policy_statements" {
  value = var.create_cluster ? module.cluster[0].policy_statements : null
}

output "policy_statements_by_feature" {
  value = var.create_cluster ? module.cluster[0].policy_statements_by_feature : null
}

output "policy_resources" {
  value = var.create_cluster ? module.cluster[0].policy_resources : null
}
