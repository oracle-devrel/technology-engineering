variable "tenancy_ocid" {
  type = string
  validation {
    condition     = can(regex("^ocid1\\.tenancy\\.", var.tenancy_ocid))
    error_message = "tenancy_ocid must be a tenancy OCID."
  }
}


variable "region" {
  type = string
  validation {
    condition     = length(trimspace(var.region)) > 0
    error_message = "region must not be empty."
  }
}


variable "compartment_ocid" {
  type = string
  validation {
    condition     = can(regex("^ocid1\\.(compartment|tenancy)\\.", var.compartment_ocid))
    error_message = "compartment_ocid must be a compartment or tenancy OCID."
  }
}


variable "network_compartment_id" {
  type = string
  validation {
    condition     = can(regex("^ocid1\\.(compartment|tenancy)\\.", var.network_compartment_id))
    error_message = "network_compartment_id must be a compartment or tenancy OCID."
  }
}


variable "cni_type" {
  type    = string
  default = "vcn_native"
  validation {
    condition     = contains(["vcn_native", "flannel"], var.cni_type)
    error_message = "cni_type must be either vcn_native or flannel."
  }
}


variable "create_vcn" {
  type    = bool
  default = true
}


variable "vcn_id" {
  type    = string
  default = null
  validation {
    condition     = var.vcn_id == null || can(regex("^ocid1\\.vcn\\.", var.vcn_id))
    error_message = "vcn_id must be null or a VCN OCID."
  }
}


variable "vcn_name" {
  default = "vcn-oke-1"
}


variable "vcn_cidr_block" {
  type    = string
  default = "10.0.0.0/16"
  validation {
    condition = can(cidrnetmask(var.vcn_cidr_block)) && contains(
      [16, 18, 20],
      try(tonumber(split("/", var.vcn_cidr_block)[1]), -1)
    ) && try(cidrhost(var.vcn_cidr_block, 0) == split("/", var.vcn_cidr_block)[0], false)
    error_message = "vcn_cidr_block must be a canonical IPv4 /16, /18, or /20 CIDR block."
  }
}


variable "vcn_dns_label" {
  type    = string
  default = "oke1"
  validation {
    condition     = can(regex("^[A-Za-z][A-Za-z0-9]{0,14}$", var.vcn_dns_label))
    error_message = "vcn_dns_label must start with a letter and contain at most 15 alphanumeric characters."
  }
}


variable "create_cp_subnet" {
  type    = bool
  default = true
}


variable "cp_subnet_name" {
  default = "cp"
}


variable "cp_subnet_private" {
  type    = bool
  default = true
}


variable "cp_allowed_source_cidr" {
  type     = list(string)
  default  = ["0.0.0.0/0"]
  nullable = false
  validation {
    condition     = alltrue([for cidr in var.cp_allowed_source_cidr : can(cidrnetmask(cidr))])
    error_message = "Every cp_allowed_source_cidr entry must be a valid IPv4 CIDR block."
  }
}


variable "create_worker_subnet" {
  type    = bool
  default = true
}


variable "worker_subnet_name" {
  default = "worker"
}


variable "allow_worker_nat_egress" {
  type    = bool
  default = true
}


variable "create_pod_subnet" {
  type    = bool
  default = true
}


variable "pod_subnet_name" {
  default = "pod"
}


variable "allow_pod_nat_egress" {
  type    = bool
  default = true
}


variable "create_additional_pod_cidr" {
  type    = bool
  default = false
}


variable "additional_pod_cidr" {
  type    = list(string)
  default = []

  validation {
    condition     = length(var.additional_pod_cidr) <= 4 && alltrue([for cidr in var.additional_pod_cidr : can(cidrnetmask(cidr))])
    error_message = "additional_pod_cidr must contain at most four valid IPv4 CIDR blocks."
  }
}


variable "create_external_lb_subnet" {
  type    = bool
  default = true
}


variable "external_lb_subnet_name" {
  default = "lb-ext"
}


variable "create_internal_lb_subnet" {
  type    = bool
  default = true
}


variable "internal_lb_subnet_name" {
  default = "lb-int"
}


variable "create_bastion_subnet" {
  type    = bool
  default = true
}


variable "bastion_subnet_private" {
  type    = bool
  default = false
}


variable "bastion_subnet_name" {
  default = "bastion"
}


variable "create_fss" {
  type    = bool
  default = true
}


variable "fss_subnet_name" {
  default = "fss"
}


variable "create_gateways" {
  type    = bool
  default = true
}


variable "create_internet_gateway" {
  type    = bool
  default = true
}


variable "cp_external_nat" {
  type    = bool
  default = true
}


variable "allow_external_cp_traffic" {
  type    = bool
  default = true
}


variable "cp_egress_cidr" {
  type     = list(string)
  default  = ["0.0.0.0/0"]
  nullable = false
  validation {
    condition     = alltrue([for cidr in var.cp_egress_cidr : can(cidrnetmask(cidr))])
    error_message = "Every cp_egress_cidr entry must be a valid IPv4 CIDR block."
  }
}


variable "create_db_subnet" {
  type    = bool
  default = false
}


variable "db_subnet_name" {
  default = "db"
}


variable "db_service_list" {
  type    = list(string)
  default = []
  validation {
    condition     = alltrue([for service in var.db_service_list : contains(["postgres", "cache", "oracledb", "mysql", "opensearch"], service)])
    error_message = "db_service_list supports only postgres, cache, oracledb, mysql, and opensearch."
  }
}


variable "create_database_nsgs" {
  type    = bool
  default = false
}


variable "separate_db_nsg" {
  type    = bool
  default = true
}


variable "create_msg_subnet" {
  type    = bool
  default = false
}


variable "msg_subnet_name" {
  default = "msg"
}


variable "create_streaming_nsg" {
  type    = bool
  default = false
}


variable "enable_drg" {
  type    = bool
  default = false
}


variable "create_drg" {
  type    = bool
  default = true
}


variable "drg_id" {
  type    = string
  default = null
  validation {
    condition     = var.drg_id == null || can(regex("^ocid1\\.drg\\.", var.drg_id))
    error_message = "drg_id must be null or a DRG OCID."
  }
}


variable "drg_name" {
  default = null
}


variable "create_drg_attachment" {
  type    = bool
  default = true
}


variable "peer_vcns" {
  type    = list(string)
  default = []
  validation {
    condition     = alltrue([for cidr in var.peer_vcns : can(cidrnetmask(cidr))])
    error_message = "peer_vcns must contain valid IPv4 CIDR blocks."
  }
}


variable "tag_value" {
  type = object({
    freeformTags = map(string)
    definedTags  = map(string)
  })
  default = null
}


variable "existing_internal_lb_subnet_id" {
  description = "Existing private LB subnet, used only when selected as the cluster default."
  type        = string
  default     = ""
  nullable    = false
  validation {
    condition     = trimspace(var.existing_internal_lb_subnet_id) == "" || can(regex("^ocid1\\.subnet\\.", trimspace(var.existing_internal_lb_subnet_id)))
    error_message = "existing_internal_lb_subnet_id must be empty or a subnet OCID."
  }
}

variable "existing_external_lb_subnet_id" {
  description = "Existing public LB subnet, used only when selected as the cluster default."
  type        = string
  default     = ""
  nullable    = false
  validation {
    condition     = trimspace(var.existing_external_lb_subnet_id) == "" || can(regex("^ocid1\\.subnet\\.", trimspace(var.existing_external_lb_subnet_id)))
    error_message = "existing_external_lb_subnet_id must be empty or a subnet OCID."
  }
}

variable "cp_subnet_id" {
  type    = string
  default = null
  validation {
    condition     = var.cp_subnet_id == null || can(regex("^ocid1\\.subnet\\.", var.cp_subnet_id))
    error_message = "cp_subnet_id must be a subnet OCID."
  }
}


variable "worker_subnet_id" {
  type    = string
  default = null
  validation {
    condition     = var.worker_subnet_id == null || can(regex("^ocid1\\.subnet\\.", var.worker_subnet_id))
    error_message = "worker_subnet_id must be a subnet OCID."
  }
}


variable "pod_subnet_id" {
  type    = string
  default = null
  validation {
    condition     = var.pod_subnet_id == null || can(regex("^ocid1\\.subnet\\.", var.pod_subnet_id))
    error_message = "pod_subnet_id must be null or a subnet OCID."
  }
}


variable "oke_compartment_id" {
  type    = string
  default = null
  validation {
    condition     = var.oke_compartment_id == null || can(regex("^ocid1\\.(compartment|tenancy)\\.", var.oke_compartment_id))
    error_message = "oke_compartment_id must be a compartment or tenancy OCID."
  }
}


variable "cluster_name" {
  type    = string
  default = "oke-rm-quickstart"
  validation {
    condition     = length(trimspace(var.cluster_name)) > 0
    error_message = "cluster_name must not be empty."
  }
}


variable "kubernetes_version" {
  type    = string
  default = null
  validation {
    condition     = var.kubernetes_version == null || can(regex("^v?[0-9]+\\.[0-9]+(\\.[0-9]+)?$", var.kubernetes_version))
    error_message = "kubernetes_version must be a Kubernetes version such as v1.35.1."
  }
}


variable "cluster_type" {
  type    = string
  default = "enhanced"
  validation {
    condition     = contains(["enhanced", "basic"], var.cluster_type)
    error_message = "cluster_type must be either enhanced or basic."
  }
}


variable "services_cidr" {
  type    = string
  default = "10.96.0.0/16"
  validation {
    condition     = can(cidrnetmask(var.services_cidr))
    error_message = "services_cidr must be a valid IPv4 CIDR block."
  }
}


variable "pods_cidr" {
  type    = string
  default = "10.244.0.0/16"
  validation {
    condition     = can(cidrnetmask(var.pods_cidr))
    error_message = "pods_cidr must be a valid IPv4 CIDR block."
  }
}


variable "enable_cert_manager" {
  type    = bool
  default = true
}


variable "enable_metrics_server" {
  type    = bool
  default = true
}


variable "kubeproxy_mode" {
  description = "Select nftables to enable user-managed kube-proxy configuration on Enhanced clusters. A custom ConfigMap is required."
  type        = string
  default     = "iptables"
  nullable    = false
  validation {
    condition     = contains(["iptables", "nftables"], var.kubeproxy_mode)
    error_message = "kubeproxy_mode must be iptables or nftables."
  }
}

variable "kms_compartment_id" {
  type    = string
  default = null
  validation {
    condition     = var.kms_compartment_id == null || can(regex("^ocid1\\.(compartment|tenancy)\\.", var.kms_compartment_id))
    error_message = "kms_compartment_id must be null or a compartment or tenancy OCID."
  }
}


variable "oke_vault_id" {
  type    = string
  default = null
  validation {
    condition     = var.oke_vault_id == null || can(regex("^ocid1\\.vault\\.", var.oke_vault_id))
    error_message = "oke_vault_id must be null or a Vault OCID."
  }
}


variable "cluster_kms_key_id" {
  type    = string
  default = null
  validation {
    condition     = var.cluster_kms_key_id == null || can(regex("^ocid1\\.key\\.", var.cluster_kms_key_id))
    error_message = "cluster_kms_key_id must be null or a KMS key OCID."
  }
}


variable "enable_policies" {
  type    = bool
  default = false
}


variable "policies_dry_run" {
  type    = bool
  default = false
}


variable "create_karpenter_policies" {
  type    = bool
  default = false
}


variable "iam_domain_compartment_id" {
  default = null
}


variable "karpenter_iam_domain_id" {
  default = null
}


variable "karpenter_dynamic_group_name" {
  default = null
}


variable "karpenter_namespace" {
  type    = string
  default = "karpenter"
  validation {
    condition     = length(trimspace(var.karpenter_namespace)) > 0
    error_message = "karpenter_namespace must not be empty."
  }
}


variable "karpenter_service_account" {
  type    = string
  default = "karpenter"
  validation {
    condition     = length(trimspace(var.karpenter_service_account)) > 0
    error_message = "karpenter_service_account must not be empty."
  }
}


variable "create_karpenter_cluster_placement_group_policy_optional" {
  type    = bool
  default = false
}


variable "create_karpenter_tag_policy_optional" {
  type    = bool
  default = false
}


variable "tag_compartment_id" {
  default = null
}


variable "create_karpenter_capacity_reservation_policy_optional" {
  type    = bool
  default = false
}


variable "create_karpenter_compute_cluster_policy_optional" {
  type    = bool
  default = false
}


variable "create_autoscaler_policies" {
  type    = bool
  default = false
}


variable "enable_oidc_discovery" {
  type    = bool
  default = false
}


variable "enable_oidc_authentication" {
  type    = bool
  default = false
}


variable "oidc_issuer" {
  type    = string
  default = null
  validation {
    condition     = var.oidc_issuer == null || can(regex("^https://", var.oidc_issuer))
    error_message = "oidc_issuer must be null or an HTTPS URL."
  }
}


variable "oidc_client_id" {
  default = null
}


variable "oidc_username_claim" {
  default = "sub"
}


variable "oidc_username_prefix" {
  default = "oidc:"
}


variable "oidc_groups_claim" {
  default = "groups"
}


variable "oidc_groups_prefix" {
  default = "oidc:"
}


variable "worker_pools" {
  description = "Terraform-only advanced worker-pool map. Set worker_pool_configuration=advanced and leave advanced_worker_pools_json at its disabled default or empty object. Set create=true to enable a pool. Omitted settings inherit cluster defaults."
  # Pool modes accept different attributes; retain the upstream module's flexible type.
  type     = any
  nullable = false

  default = {}

  validation {
    condition = try(alltrue([
      for pool in var.worker_pools :
      lookup(pool, "mode", "node-pool") == "virtual-node-pool" || length(lookup(pool, "taints", {})) == 0
    ]), false)
    error_message = "Taints are supported only for virtual-node-pool definitions."
  }

  validation {
    condition = try(alltrue([
      for pool in var.worker_pools :
      lookup(pool, "mode", "node-pool") == "node-pool" || length(lookup(pool, "gva_secondary_vnics", {})) == 0
    ]), false)
    error_message = "GVA secondary VNIC profiles are supported only for managed node-pool definitions."
  }

  validation {
    condition = can(keys(var.worker_pools)) && try(alltrue([
      for name, pool in var.worker_pools :
      trimspace(name) != "" && can(keys(pool)) && contains([true, false], pool.create)
    ]), false)
    error_message = "worker_pools must be an object keyed by nonempty pool names. Every pool must explicitly set create to true or false."
  }

  validation {
    condition = try(alltrue([
      for pool in var.worker_pools :
      contains(["node-pool", "virtual-node-pool"], lookup(pool, "mode", "node-pool"))
    ]), false)
    error_message = "Worker pool mode must be node-pool (managed nodes) or virtual-node-pool (virtual nodes)."
  }

  validation {
    condition = try(alltrue([
      for pool in var.worker_pools :
      lookup(pool, "size", 0) >= 0 && floor(lookup(pool, "size", 0)) == lookup(pool, "size", 0)
    ]), false)
    error_message = "Worker pool size must be a nonnegative integer."
  }

  validation {
    condition = try(alltrue(flatten([
      for pool in var.worker_pools : [
        for ad in lookup(pool, "placement_ads", []) :
        can(regex("^[1-9][0-9]*$", tostring(ad)))
      ]
    ])), false)
    error_message = "placement_ads must contain positive, one-based availability-domain numbers such as 1. Omit it to inherit defaults; blank entries are not allowed."
  }
}
