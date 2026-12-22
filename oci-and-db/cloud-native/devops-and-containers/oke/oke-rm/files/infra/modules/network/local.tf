locals {
  is_npn                          = var.cni_type == "npn"
  create_pod_subnet               = var.create_pod_subnet && local.is_npn && var.create_vcn
  create_cp_subnet                = var.create_cp_subnet && var.create_vcn
  create_bastion_subnet           = var.create_bastion_subnet && var.create_vcn
  create_fss_subnet               = var.create_fss && var.create_vcn
  create_pod_fss_rules            = local.is_npn && var.create_fss
  create_worker_subnet            = var.create_worker_subnet && var.create_vcn
  create_external_lb_subnet       = var.create_external_lb_subnet && var.create_vcn
  create_internal_lb_subnet       = var.create_internal_lb_subnet && var.create_vcn
  all_subnet_private              = (var.cp_subnet_private || !local.create_cp_subnet) && (!local.create_external_lb_subnet) && (var.bastion_subnet_private || !var.create_bastion_subnet)
  vcn_id                          = var.create_vcn ? oci_core_vcn.spoke_vcn.0.id : var.vcn_id
  vcn_search_domain               = var.create_vcn ? oci_core_vcn.spoke_vcn.0.vcn_domain_name : null
  cp_nat_mode                     = local.create_cp_subnet && var.cp_subnet_private && var.cp_external_nat
  create_cp_external_traffic_rule = var.allow_external_cp_traffic && (!var.create_cp_subnet || (!var.cp_subnet_private || var.cp_external_nat))

  create_gateways         = (var.create_gateways && !var.create_vcn) || var.create_vcn
  create_nat_gateway      = (local.create_gateways && !var.create_vcn) || (var.create_vcn && (local.is_npn && (var.allow_pod_nat_egress || var.allow_worker_nat_egress || local.cp_nat_mode)) || (var.create_vcn && !local.is_npn && (var.allow_worker_nat_egress || local.cp_nat_mode)))
  create_internet_gateway = (local.create_gateways && !var.create_vcn && var.create_internet_gateway) || (var.create_vcn && !local.all_subnet_private)
  service_gateway_id      = local.create_gateways ? oci_core_service_gateway.service_gateway.0.id : null
  nat_gateway_id          = local.create_nat_gateway ? oci_core_nat_gateway.nat_gateway.0.id : null

  create_drg            = var.enable_drg && var.create_drg
  create_drg_attachment = var.enable_drg && var.create_drg_attachment && (var.create_drg || var.drg_id != null)
  drg_id                = local.create_drg ? try(oci_core_drg.vcn_drg.0.id, null) : var.drg_id

  create_db_subnet  = var.create_db_subnet && var.create_vcn
  create_db_nsg     = var.create_database_nsgs && length(var.db_service_list) > 0
  create_app_db_nsg = local.create_db_nsg && var.separate_db_nsg

  create_msg_subnet = var.create_msg_subnet && var.create_vcn

  karpenter_role_tag_key          = "karpenter-oci/role"
  karpenter_worker_role_tag_value = "worker-${var.network_resource_suffix}"
  karpenter_pod_role_tag_value    = "pod-${var.network_resource_suffix}"

  karpenter_worker_role_freeform_tag = { (local.karpenter_role_tag_key) = local.karpenter_worker_role_tag_value }
  karpenter_pod_role_freeform_tag    = { (local.karpenter_role_tag_key) = local.karpenter_pod_role_tag_value }

  fss_tcp_port_ranges = {
    portmapper = {
      min         = 111
      max         = 111
      description = "NFS portmapper"
    }
    nfs = {
      min         = 2048
      max         = 2050
      description = "NFS"
    }
    encrypted_nfs = {
      min         = 2051
      max         = 2051
      description = "NFS with in-transit encryption"
    }
  }

  fss_udp_port_ranges = {
    portmapper = {
      min         = 111
      max         = 111
      description = "NFS portmapper"
    }
    nfs = {
      min         = 2048
      max         = 2048
      description = "NFS"
    }
  }

  vcn_cidr_blocks     = var.create_additional_pod_cidr ? distinct(concat(var.vcn_cidr_blocks, var.additional_pod_cidr)) : var.vcn_cidr_blocks
  pod_ipv4cidr_blocks = var.create_additional_pod_cidr && length(var.additional_pod_cidr) > 0 ? concat([var.pod_subnet_cidr], var.additional_pod_cidr) : [var.pod_subnet_cidr]

  tcp_protocol       = "6"
  icmp_protocol      = "1"
  udp_protocol       = "17"
  postgres_service   = "postgres"
  cache_service      = "cache"
  oracledb_service   = "oracledb"
  mysql_service      = "mysql"
  service_cidr_block = lookup(data.oci_core_services.all_oci_services.services[0], "cidr_block")
}
