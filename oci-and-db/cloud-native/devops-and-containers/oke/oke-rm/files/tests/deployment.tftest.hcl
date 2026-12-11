mock_provider "oci" {
  mock_data "oci_containerengine_node_pool_option" {
    defaults = {
      sources = [{ image_id = "ocid1.image.oc1.eu-frankfurt-1.test", source_name = "Oracle-Linux-9.8-2026.10.16-0-OKE-1.36.4-2067" }]
    }
  }
  mock_data "oci_core_services" {
    defaults = { services = [{ cidr_block = "all-fra-services-in-oracle-services-network" }] }
  }
  mock_data "oci_identity_region_subscriptions" {
    defaults = { region_subscriptions = [{ region_name = "eu-frankfurt-1" }] }
  }
  mock_data "oci_identity_availability_domains" {
    defaults = { availability_domains = [{ name = "test:EU-FRANKFURT-1-AD-1" }] }
  }
  mock_data "oci_core_vcn" {
    defaults = { cidr_block = "10.0.0.0/16", cidr_blocks = ["10.0.0.0/16"] }
  }
  mock_data "oci_core_subnet" {
    defaults = {
      vcn_id                     = "ocid1.vcn.oc1.eu-frankfurt-1.existing"
      prohibit_public_ip_on_vnic = true
    }
  }
  mock_resource "oci_core_vcn" {
    defaults = { id = "ocid1.vcn.oc1.eu-frankfurt-1.created" }
  }
  mock_resource "oci_core_subnet" {
    defaults = { id = "ocid1.subnet.oc1.eu-frankfurt-1.created" }
  }
  mock_resource "oci_core_network_security_group" {
    defaults = { id = "ocid1.networksecuritygroup.oc1.eu-frankfurt-1.created" }
  }
  mock_resource "oci_containerengine_cluster" {
    defaults = {
      id = "ocid1.cluster.oc1.eu-frankfurt-1.created"
      endpoints = [{
        private_endpoint = "10.0.163.10:6443"
        public_endpoint  = "203.0.113.10:6443"
      }]
    }
  }
}
mock_provider "oci" {
  alias = "home"
}
mock_provider "random" {}
mock_provider "time" {}
mock_provider "http" {}
mock_provider "helm" {}
mock_provider "null" {}
mock_provider "cloudinit" {}

override_resource {
  target = module.network.module.network.oci_core_network_security_group.worker_nsg
  values = { id = "ocid1.networksecuritygroup.oc1.eu-frankfurt-1.worker-created" }
}

override_resource {
  target = module.network.module.network.oci_core_network_security_group.pod_nsg[0]
  values = { id = "ocid1.networksecuritygroup.oc1.eu-frankfurt-1.pod-created" }
}

variables {
  tenancy_ocid              = "ocid1.tenancy.oc1..test"
  compartment_ocid          = "ocid1.compartment.oc1..test"
  network_compartment_id    = "ocid1.compartment.oc1..test"
  oke_compartment_id        = "ocid1.compartment.oc1..test"
  region                    = "eu-frankfurt-1"
  kubernetes_version        = "v1.36.4"
  worker_pools              = {}
  worker_pool_configuration = "advanced"
}

run "graphical_worker_pools_normalize" {
  command = plan
  variables {
    worker_pool_configuration = "graphical"
    worker_pool_list = [
      { name = "general", create = false },
      { name = "arm", create = false, shape = "VM.Standard.A1.Flex", ocpus = 2, memory = 12, availability_domain = "test:EU-FRANKFURT-1-AD-1" }
    ]
  }
  assert {
    condition = (
      local.effective_worker_pools.general.mode == "node-pool" &&
      local.effective_worker_pools.general.boot_volume_size == 70 &&
      !contains(keys(local.effective_worker_pools.general), "placement_ads") &&
      local.effective_worker_pools.arm.placement_ads == ["1"] &&
      local.effective_worker_pools.arm.shape == "VM.Standard.A1.Flex"
    )
    error_message = "Flat pools must normalize defaults and explicit ADs without injecting AUTO."
  }
}

run "default_advanced_example_is_disabled" {
  command = plan
  assert {
    condition = local.advanced_worker_pool_is_example && length(local.effective_worker_pools) == 4 && alltrue([
      for pool in local.effective_worker_pools : !pool.create
    ])
    error_message = "The advanced default must contain all four disabled pool examples."
  }
}

run "foreign_availability_domain_rejected" {
  command = plan
  variables {
    worker_pool_configuration = "graphical"
    worker_pool_list          = [{ name = "bad-ad", create = false, availability_domain = "other:EU-AMSTERDAM-1-AD-1" }]
  }
  expect_failures = [terraform_data.worker_pool_configuration]
}

run "graphical_enabled_pool_first_plan" {
  command = plan
  variables {
    worker_pool_configuration = "graphical"
    worker_pool_list          = [{ name = "general", create = true, shape = "VM.Standard.E6.Flex", ocpus = 2, memory = 16 }]
  }
  assert {
    condition = (
      length(module.cluster) == 1 && local.effective_worker_pools.general.create
    )
    error_message = "Enabled graphical pools must plan through the real cluster module."
  }
}

run "advanced_json_enabled_pool_first_plan" {
  command = plan
  variables {
    advanced_worker_pools_json = "{\"general\":{\"create\":true,\"shape\":\"VM.Standard.E6.Flex\",\"ocpus\":2,\"memory\":16}}"
  }
}

run "advanced_json_preserves_complex_attributes" {
  command = plan
  variables {
    advanced_worker_pools_json = "{\"general\":{\"create\":false,\"node_labels\":{\"workload\":\"system\"},\"pod_nsg_ids\":[\"extra-pod-nsg\"]}}"
    worker_pool_list           = [{ name = "ignored", create = false }]
  }
  assert {
    condition = (
      local.effective_worker_pools.general.node_labels.workload == "system" &&
      local.effective_worker_pools.general.pod_nsg_ids == ["extra-pod-nsg"] &&
      !contains(keys(local.effective_worker_pools), "ignored")
    )
    error_message = "Advanced JSON must preserve nested attributes and ignore the inactive graphical list."
  }
}

run "graphical_ignores_inactive_json" {
  command = plan
  variables {
    worker_pool_configuration  = "graphical"
    advanced_worker_pools_json = "{\"old\":{\"create\":false}}"
  }
  assert {
    condition     = length(local.effective_worker_pools) == 0
    error_message = "Inactive advanced values must not create pools."
  }
}

run "duplicate_graphical_names_rejected" {
  command = plan
  variables {
    worker_pool_list = [{ name = "same" }, { name = "same" }]
  }
  expect_failures = [var.worker_pool_list]
}

run "invalid_graphical_sizes_rejected" {
  command = plan
  variables {
    worker_pool_list = [{ name = "bad", size = 1.5, ocpus = 0, boot_volume_size = 20 }]
  }
  expect_failures = [var.worker_pool_list]
}

run "malformed_advanced_json_rejected" {
  command = plan
  variables { advanced_worker_pools_json = "not-json" }
  expect_failures = [var.advanced_worker_pools_json]
}

run "nonobject_advanced_json_rejected" {
  command = plan
  variables { advanced_worker_pools_json = "[]" }
  expect_failures = [var.advanced_worker_pools_json]
}

run "conflicting_advanced_inputs_rejected" {
  command = plan
  variables {
    worker_pools               = { direct = { create = false } }
    advanced_worker_pools_json = "{\"json\":{\"create\":false}}"
  }
  expect_failures = [terraform_data.worker_pool_configuration]
}

run "new_vcn_and_cluster_first_plan" {
  command = plan
  assert {
    condition     = length(module.cluster) == 1 && length(data.oci_core_subnet.existing) == 0
    error_message = "New VCN mode must plan the real OKE module without reading back new subnets."
  }
  assert {
    condition     = module.cluster[0].subnet_lookup_counts.control_plane == 0 && module.cluster[0].subnet_lookup_counts.load_balancer == 0
    error_message = "Generated subnet IDs must not control lookup counts in the cluster wrapper."
  }
}

run "existing_vcn_and_cluster" {
  command = plan
  variables {
    create_vcn       = false
    create_gateways  = false
    vcn_id           = "ocid1.vcn.oc1.eu-frankfurt-1.existing"
    cp_subnet_id     = "ocid1.subnet.oc1.eu-frankfurt-1.cp"
    worker_subnet_id = "ocid1.subnet.oc1.eu-frankfurt-1.worker"
    pod_subnet_id    = "ocid1.subnet.oc1.eu-frankfurt-1.pod"
  }
  assert {
    condition     = length(module.cluster) == 1 && length(data.oci_core_subnet.existing) == 3
    error_message = "Existing VCN cluster mode must use the three selected native-CNI subnets."
  }
}

run "new_vcn_without_cluster" {
  command = plan
  variables {
    create_cluster     = false
    oke_compartment_id = null
    kubernetes_version = null
    enable_policies    = true
  }
  assert {
    condition     = length(module.cluster) == 0 && output.cluster_id == null && length(data.oci_identity_region_subscriptions.home) == 0
    error_message = "Network-only mode must not instantiate cluster resources or require cluster inputs/home-region discovery."
  }
}

run "existing_vcn_nsg_only" {
  command = plan
  variables {
    create_vcn         = false
    create_cluster     = false
    create_gateways    = false
    enable_drg         = false
    vcn_id             = "ocid1.vcn.oc1.eu-frankfurt-1.existing"
    oke_compartment_id = null
    kubernetes_version = null
  }
  assert {
    condition     = length(module.cluster) == 0 && length(data.oci_core_subnet.existing) == 0 && length(module.network.gateway_names) == 0
    error_message = "Existing VCN mode must support NSGs only without subnet or cluster inputs."
  }
}

run "existing_vcn_with_optional_infrastructure" {
  command = plan
  variables {
    create_vcn      = false
    create_cluster  = false
    create_gateways = true
    enable_drg      = true
    vcn_id          = "ocid1.vcn.oc1.eu-frankfurt-1.existing"
  }
  assert {
    condition     = length(module.network.gateway_names) == 3
    error_message = "Existing VCN mode must retain optional gateway creation."
  }
}

run "no_lb_default_without_flags" {
  command = plan
  variables { use_internal_lb_subnet_as_default = false }
  assert {
    condition     = local.lb_subnet_type == "none" && local.lb_subnet_id == ""
    error_message = "Without default flags, the cluster must have no default LB subnet."
  }
}

run "internal_precedes_external_default_with_new_vcn" {
  command = plan
  variables {
    use_internal_lb_subnet_as_default = true
    use_external_lb_subnet_as_default = true
  }
  assert {
    condition     = local.lb_subnet_type == "internal" && local.internal_lb_default_active && !local.external_lb_default_active
    error_message = "Internal must take precedence when both available subnets are selected as default."
  }
}

run "internal_precedes_external_default_with_existing_vcn" {
  command = plan
  variables {
    create_vcn                        = false
    create_gateways                   = false
    vcn_id                            = "ocid1.vcn.oc1.eu-frankfurt-1.existing"
    cp_subnet_id                      = "ocid1.subnet.oc1.eu-frankfurt-1.cp"
    worker_subnet_id                  = "ocid1.subnet.oc1.eu-frankfurt-1.worker"
    pod_subnet_id                     = "ocid1.subnet.oc1.eu-frankfurt-1.pod"
    existing_internal_lb_subnet_id    = "ocid1.subnet.oc1.eu-frankfurt-1.internal"
    use_internal_lb_subnet_as_default = true
    existing_external_lb_subnet_id    = "ocid1.subnet.oc1.eu-frankfurt-1.external"
    use_external_lb_subnet_as_default = true
  }
  assert {
    condition     = local.lb_subnet_type == "internal" && local.lb_subnet_id == var.existing_internal_lb_subnet_id && length(data.oci_core_subnet.existing) == 4 && !local.external_lb_default_active
    error_message = "Internal must take precedence and only its selected subnet must be read and validated."
  }
}

run "existing_external_lb_default" {
  command = plan
  variables {
    create_vcn                        = false
    create_gateways                   = false
    vcn_id                            = "ocid1.vcn.oc1.eu-frankfurt-1.existing"
    cp_subnet_id                      = "ocid1.subnet.oc1.eu-frankfurt-1.cp"
    worker_subnet_id                  = "ocid1.subnet.oc1.eu-frankfurt-1.worker"
    pod_subnet_id                     = "ocid1.subnet.oc1.eu-frankfurt-1.pod"
    existing_external_lb_subnet_id    = "ocid1.subnet.oc1.eu-frankfurt-1.external"
    use_external_lb_subnet_as_default = true
  }
  override_data {
    target = data.oci_core_subnet.existing["lb"]
    values = { vcn_id = "ocid1.vcn.oc1.eu-frankfurt-1.existing", prohibit_public_ip_on_vnic = false }
  }
  assert {
    condition     = local.lb_subnet_type == "external" && local.lb_subnet_id == var.existing_external_lb_subnet_id
    error_message = "An external default must use the selected public subnet."
  }
}

run "existing_lb_subnet_ignored_without_flag" {
  command = plan
  variables {
    create_vcn                        = false
    create_gateways                   = false
    vcn_id                            = "ocid1.vcn.oc1.eu-frankfurt-1.existing"
    cp_subnet_id                      = "ocid1.subnet.oc1.eu-frankfurt-1.cp"
    worker_subnet_id                  = "ocid1.subnet.oc1.eu-frankfurt-1.worker"
    pod_subnet_id                     = "ocid1.subnet.oc1.eu-frankfurt-1.pod"
    existing_internal_lb_subnet_id    = "ocid1.subnet.oc1.eu-frankfurt-1.internal"
    use_internal_lb_subnet_as_default = false
  }
  assert {
    condition     = local.lb_subnet_type == "none" && local.lb_subnet_id == "" && length(data.oci_core_subnet.existing) == 3
    error_message = "Selecting a subnet without a default flag must not make it the cluster default."
  }
}

run "existing_external_default_rejects_private_subnet" {
  command = plan
  variables {
    create_vcn                        = false
    create_gateways                   = false
    vcn_id                            = "ocid1.vcn.oc1.eu-frankfurt-1.existing"
    cp_subnet_id                      = "ocid1.subnet.oc1.eu-frankfurt-1.cp"
    worker_subnet_id                  = "ocid1.subnet.oc1.eu-frankfurt-1.worker"
    pod_subnet_id                     = "ocid1.subnet.oc1.eu-frankfurt-1.pod"
    existing_external_lb_subnet_id    = "ocid1.subnet.oc1.eu-frankfurt-1.private"
    use_external_lb_subnet_as_default = true
  }
  expect_failures = [terraform_data.configuration]
}

run "existing_internal_default_without_subnet_is_none" {
  command = plan
  variables {
    create_vcn                        = false
    create_gateways                   = false
    vcn_id                            = "ocid1.vcn.oc1.eu-frankfurt-1.existing"
    cp_subnet_id                      = "ocid1.subnet.oc1.eu-frankfurt-1.cp"
    worker_subnet_id                  = "ocid1.subnet.oc1.eu-frankfurt-1.worker"
    pod_subnet_id                     = "ocid1.subnet.oc1.eu-frankfurt-1.pod"
    use_internal_lb_subnet_as_default = true
  }
  assert {
    condition     = local.lb_subnet_type == "none" && local.lb_subnet_id == ""
    error_message = "An unselected existing internal subnet must not become the default."
  }
}

run "new_vcn_internal_default_lb_first_plan" {
  command = plan
  assert {
    condition     = local.lb_subnet_type == "internal" && module.cluster[0].subnet_lookup_counts.load_balancer == 0
    error_message = "An unknown new internal LB subnet ID must not cause an unknown lookup count."
  }
}

run "new_vcn_public_endpoint_and_external_lb" {
  command = plan
  variables {
    cp_subnet_private                 = false
    use_external_lb_subnet_as_default = true
    use_internal_lb_subnet_as_default = false
  }
  assert {
    condition     = !local.cp_subnet_is_private && local.lb_subnet_type == "external"
    error_message = "Public placement must come from configuration, not newly created subnet lookups."
  }
}

run "flannel_without_pod_subnet" {
  command = plan
  variables {
    cni_type          = "flannel"
    create_pod_subnet = false
  }
  assert {
    condition     = local.pod_subnet_id == null
    error_message = "Flannel must not require a pod subnet."
  }
}

run "mismatched_existing_subnet_is_rejected" {
  command = plan
  variables {
    create_vcn       = false
    create_gateways  = false
    vcn_id           = "ocid1.vcn.oc1.eu-frankfurt-1.wrong"
    cp_subnet_id     = "ocid1.subnet.oc1.eu-frankfurt-1.cp"
    worker_subnet_id = "ocid1.subnet.oc1.eu-frankfurt-1.worker"
    pod_subnet_id    = "ocid1.subnet.oc1.eu-frankfurt-1.pod"
  }
  expect_failures = [terraform_data.configuration]
}

run "network_only_ignores_default_lb_selection" {
  command = plan
  variables {
    create_cluster                    = false
    create_internal_lb_subnet         = false
    use_internal_lb_subnet_as_default = true
  }
  # A hidden cluster setting must not prevent a network-only deployment.
  assert {
    condition     = length(module.cluster) == 0
    error_message = "Network-only mode must ignore cluster-only LB selection."
  }
}

run "worker_pool_with_new_network_first_plan" {
  command = plan
  variables {
    worker_pools = {
      workers = {
        create     = true
        mode       = "node-pool"
        shape      = "VM.Standard.E6.Flex"
        size       = 1
        ocpus      = 2
        memory     = 16
        image_type = "custom"
        image_id   = "ocid1.image.oc1.eu-frankfurt-1.test"
      }
    }
  }
}

run "public_existing_worker_subnet_is_rejected" {
  command = plan
  variables {
    create_vcn       = false
    create_gateways  = false
    vcn_id           = "ocid1.vcn.oc1.eu-frankfurt-1.existing"
    cp_subnet_id     = "ocid1.subnet.oc1.eu-frankfurt-1.cp"
    worker_subnet_id = "ocid1.subnet.oc1.eu-frankfurt-1.worker"
    pod_subnet_id    = "ocid1.subnet.oc1.eu-frankfurt-1.pod"
  }
  override_data {
    target = data.oci_core_subnet.existing["workers"]
    values = {
      vcn_id                     = "ocid1.vcn.oc1.eu-frankfurt-1.existing"
      prohibit_public_ip_on_vnic = false
    }
  }
  expect_failures = [terraform_data.configuration]
}

run "missing_new_subnet_is_rejected" {
  command = plan
  variables {
    create_worker_subnet = false
  }
  override_module {
    target  = module.cluster[0]
    outputs = { cluster_id = "ocid1.cluster.oc1.eu-frankfurt-1.test" }
  }
  expect_failures = [terraform_data.configuration]
}

run "disabled_internal_lb_subnet_clears_default" {
  command = plan
  variables {
    create_internal_lb_subnet         = false
    use_internal_lb_subnet_as_default = true
  }
  assert {
    condition     = local.lb_subnet_type == "none" && local.lb_subnet_id == ""
    error_message = "Disabling internal subnet creation must clear its default without selecting external implicitly."
  }
}

run "unavailable_internal_does_not_block_external" {
  command = plan
  variables {
    create_internal_lb_subnet         = false
    use_external_lb_subnet_as_default = true
  }
  assert {
    condition     = local.lb_subnet_type == "external"
    error_message = "A stale internal default must not block an available external default."
  }
}

run "graphical_pools_default_disabled_unless_enabled" {
  command = plan
  variables {
    worker_pool_configuration = "graphical"
    worker_pool_list          = [{}, { name = "" }, { name = "explicit", create = true }]
  }
  assert {
    condition = length(local.effective_worker_pools) == 3 && alltrue([
      for name in slice(local.graphical_worker_pool_names, 0, 2) : (
        !local.effective_worker_pools[name].create && can(regex("^np-[0-9a-f]{12}$", name))
      )
    ]) && local.effective_worker_pools["explicit"].create
    error_message = "Unnamed pools must default to disabled while honoring explicit creation."
  }
}

run "unnamed_enabled_pool_first_plan" {
  command = plan
  variables {
    worker_pool_configuration = "graphical"
    worker_pool_list          = [{ create = true, size = 2, ocpus = 2, memory = 16 }]
  }
  assert {
    condition     = local.graphical_worker_pool_names[0] == "np-${substr(sha256(jsonencode([var.region, var.oke_compartment_id, var.cluster_name, 0])), 0, 12)}"
    error_message = "Generated names must be known on the first plan and depend on cluster identity and list position, not sizing."
  }
}

run "network_only_mock_apply" {
  command = apply
  variables {
    create_cluster     = false
    oke_compartment_id = null
    kubernetes_version = null
  }
  assert {
    condition     = output.cluster_id == null && output.vcn_id != null
    error_message = "Applying network-only mode must return network outputs without creating a cluster."
  }
}

run "enable_cluster_on_managed_network" {
  command = plan
  assert {
    condition     = output.vcn_id == run.network_only_mock_apply.vcn_id && output.network_resource_suffix == run.network_only_mock_apply.network_resource_suffix
    error_message = "Enabling the cluster must reuse the managed VCN and its persistent network suffix."
  }
}

run "merged_schema_has_unique_inputs" {
  command = plan
  variables {
    create_cluster = false
  }
  assert {
    condition = length(flatten([
      for group in yamldecode(file("${path.module}/schema.yaml")).variableGroups : group.variables
      ])) == length(distinct(flatten([
        for group in yamldecode(file("${path.module}/schema.yaml")).variableGroups : group.variables
    ])))
    error_message = "Every merged form input must appear in exactly one section."
  }
  assert {
    condition = alltrue([
      for variable in values(yamldecode(file("${path.module}/schema.yaml")).variables) :
      contains([true, false], try(variable.required, false))
    ])
    error_message = "Resource Manager requires required to be a boolean, not a visibility expression."
  }
  assert {
    condition = alltrue([
      for name in ["cp_nsg_id", "worker_nsg_id", "pod_nsg_id", "cp_allowed_cidr_list"] :
      !contains(keys(yamldecode(file("${path.module}/schema.yaml")).variables), name)
    ])
    error_message = "NSG pickers and duplicate control-plane CIDR inputs must not appear in the unified form."
  }
  assert {
    condition = (
      yamldecode(file("${path.module}/schema.yaml")).variables.worker_pool_entry.attributes[0] == "pool_create" &&
      yamldecode(file("${path.module}/schema.yaml")).variables.pool_create.default == false &&
      yamldecode(file("${path.module}/schema.yaml")).variables.pool_boot_volume.default == 70 &&
      length(jsondecode(yamldecode(file("${path.module}/schema.yaml")).variables.worker_pool_list.default)) == 0
    )
    error_message = "The graphical list must start empty, with Create pool first and unchecked and a 70 GB boot volume."
  }
}

run "cross_compartment_policies_with_new_network" {
  command = plan
  variables {
    enable_policies            = true
    oke_compartment_id         = "ocid1.compartment.oc1..cluster"
    create_autoscaler_policies = true
  }
}

run "full_stack_mock_apply" {
  command = apply
  assert {
    condition     = output.cluster_id != null && output.cp_nsg_id != null && output.worker_nsg_id != null
    error_message = "The combined stack must apply and expose cluster and network resources together."
  }
}

run "invalid_kubeproxy_mode_is_rejected" {
  command = plan
  variables {
    kubeproxy_mode = "invalid"
  }
  expect_failures = [var.kubeproxy_mode]
}

run "basic_cluster_rejects_nftables_addon_configuration" {
  command = plan
  variables {
    cluster_type   = "basic"
    kubeproxy_mode = "nftables"
  }
  expect_failures = [terraform_data.configuration]
}

run "managed_node_pool_nsg_attachments" {
  command = apply
  variables {
    kubeproxy_mode = "nftables"
    worker_pools = {
      fixed = {
        create      = true
        mode        = "node-pool"
        shape       = "VM.Standard.E6.Flex"
        size        = 1
        ocpus       = 2
        memory      = 16
        image_type  = "custom"
        image_id    = "ocid1.image.oc1.eu-frankfurt-1.test"
        nsg_ids     = ["ocid1.networksecuritygroup.oc1.eu-frankfurt-1.extra-worker"]
        pod_nsg_ids = ["ocid1.networksecuritygroup.oc1.eu-frankfurt-1.extra-pod"]
      }
      elastic = {
        create                   = true
        mode                     = "node-pool"
        shape                    = "VM.Standard.E6.Flex"
        size                     = 1
        ocpus                    = 2
        memory                   = 16
        image_type               = "custom"
        image_id                 = "ocid1.image.oc1.eu-frankfurt-1.test"
        ignore_initial_pool_size = true
      }
    }
  }
  assert {
    condition     = strcontains(output.kubeproxy_nftables_command, "patch configmap kube-proxy") && strcontains(output.kubeproxy_nftables_command, "rollout restart daemonset/kube-proxy")
    error_message = "nftables must provide the operator-managed ConfigMap command."
  }
  assert {
    condition     = !strcontains(output.kubeproxy_nftables_command, "OKE_CONTEXT") && !strcontains(output.kubeproxy_nftables_command, "--context")
    error_message = "The nftables command must use kubectl's active context."
  }
  # scripts/verify-nsg-attachments.py checks the actual nested provider resources
  # in this run's verbose JSON state; upstream output_detail=false hides them from outputs.
}
