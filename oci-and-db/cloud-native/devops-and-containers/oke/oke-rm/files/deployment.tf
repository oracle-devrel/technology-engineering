variable "create_cluster" {
  description = "Create the OKE cluster and its configured node pools, add-ons and IAM resources."
  type        = bool
  default     = true
  nullable    = false
}

variable "use_internal_lb_subnet_as_default" {
  description = "Use the created or selected internal LB subnet as the cluster default. If both are selected, internal takes precedence."
  type        = bool
  default     = true
  nullable    = false
}

variable "use_external_lb_subnet_as_default" {
  description = "Use the created or selected external LB subnet as the cluster default. If both are selected, internal takes precedence."
  type        = bool
  default     = false
  nullable    = false
}

locals {
  internal_lb_subnet_available = var.create_vcn ? var.create_internal_lb_subnet : trimspace(var.existing_internal_lb_subnet_id) != ""
  external_lb_subnet_available = var.create_vcn ? var.create_external_lb_subnet : trimspace(var.existing_external_lb_subnet_id) != ""
  internal_lb_default_active   = var.use_internal_lb_subnet_as_default && local.internal_lb_subnet_available
  external_lb_default_active   = var.use_external_lb_subnet_as_default && local.external_lb_subnet_available && !local.internal_lb_default_active
  cp_subnet_id                 = var.create_vcn ? module.network.cp_subnet_id : var.cp_subnet_id
  worker_subnet_id             = var.create_vcn ? module.network.worker_subnet_id : var.worker_subnet_id
  pod_subnet_id                = var.cni_type == "flannel" ? null : (var.create_vcn ? module.network.pod_subnet_id : var.pod_subnet_id)
  lb_subnet_id = var.create_vcn ? (
    local.lb_subnet_type == "internal" ? module.network.internal_lb_subnet_id : (
      local.lb_subnet_type == "external" ? module.network.external_lb_subnet_id : ""
    )
  ) : local.selected_existing_lb_subnet_id
  selected_existing_lb_subnet_id = local.lb_subnet_type == "internal" ? trimspace(var.existing_internal_lb_subnet_id) : (
    local.lb_subnet_type == "external" ? trimspace(var.existing_external_lb_subnet_id) : ""
  )
  cp_subnet_is_private = var.create_vcn ? var.cp_subnet_private : try(data.oci_core_subnet.existing["cp"].prohibit_public_ip_on_vnic, var.cp_subnet_private)
  lb_subnet_type       = local.internal_lb_default_active ? "internal" : (local.external_lb_default_active ? "external" : "none")
  existing_subnets = var.create_cluster && !var.create_vcn ? merge(
    var.cp_subnet_id != null ? { cp = var.cp_subnet_id } : {},
    var.worker_subnet_id != null ? { workers = var.worker_subnet_id } : {},
    var.cni_type == "vcn_native" && var.pod_subnet_id != null ? { pods = var.pod_subnet_id } : {},
    local.lb_subnet_type != "none" && local.selected_existing_lb_subnet_id != "" ? { lb = local.selected_existing_lb_subnet_id } : {}
  ) : {}
}

data "oci_core_subnet" "existing" {
  for_each  = local.existing_subnets
  subnet_id = each.value
}

resource "terraform_data" "configuration" {
  input = { create_vcn = var.create_vcn, create_cluster = var.create_cluster }

  lifecycle {
    precondition {
      condition     = !var.create_cluster || var.kubeproxy_mode != "nftables" || var.cluster_type == "enhanced"
      error_message = "The nftables option requires an Enhanced cluster to configure the OKE KubeProxy add-on."
    }
    precondition {
      condition     = !var.create_cluster || (var.oke_compartment_id != null && var.kubernetes_version != null)
      error_message = "oke_compartment_id and kubernetes_version are required when creating a cluster."
    }
    precondition {
      condition = !var.create_cluster || (var.create_vcn ? (
        var.create_cp_subnet && var.create_worker_subnet && (var.cni_type == "flannel" || var.create_pod_subnet)
        ) : (
        var.cp_subnet_id != null && var.worker_subnet_id != null && (var.cni_type == "flannel" || var.pod_subnet_id != null)
      ))
      error_message = "Cluster creation requires control-plane and worker subnets, plus a pod subnet for VCN-native CNI. Create them in New VCN mode or select them in Existing VCN mode."
    }
    precondition {
      condition = !var.create_cluster || !var.create_vcn || (
        local.lb_subnet_type == "none" ||
        (local.lb_subnet_type == "internal" && var.create_internal_lb_subnet) ||
        (local.lb_subnet_type == "external" && var.create_external_lb_subnet)
      )
      error_message = "The selected default load balancer subnet must be enabled for creation."
    }
    precondition {
      condition     = !var.create_cluster || var.create_vcn || local.lb_subnet_type == "none" || local.lb_subnet_id != ""
      error_message = "Select an existing subnet for the chosen default load balancer type."
    }
    precondition {
      condition = !var.create_cluster || var.create_vcn || local.lb_subnet_type == "none" || try(
        data.oci_core_subnet.existing["lb"].prohibit_public_ip_on_vnic == (local.lb_subnet_type == "internal"), true
      )
      error_message = "The internal default requires a private subnet; the external default requires a public subnet."
    }
    precondition {
      condition     = alltrue([for subnet in data.oci_core_subnet.existing : subnet.vcn_id == var.vcn_id])
      error_message = "All selected existing subnets must belong to the selected VCN."
    }
    precondition {
      condition     = alltrue([for name, subnet in data.oci_core_subnet.existing : subnet.prohibit_public_ip_on_vnic if contains(["workers", "pods"], name)])
      error_message = "Existing worker and pod subnets must be private."
    }
  }
}
