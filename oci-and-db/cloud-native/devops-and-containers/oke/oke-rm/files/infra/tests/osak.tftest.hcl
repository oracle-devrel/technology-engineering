mock_provider "oci" {
  override_during = plan

  mock_data "oci_core_services" {
    defaults = {
      services = [{ cidr_block = "all-fra-services-in-oracle-services-network" }]
    }
  }

  mock_resource "oci_core_network_security_group" {
    defaults = { id = "ocid1.networksecuritygroup.oc1.eu-frankfurt-1.default" }
  }
}

override_resource {
  target          = module.network.oci_core_network_security_group.pod_nsg[0]
  override_during = plan
  values          = { id = "ocid1.networksecuritygroup.oc1.eu-frankfurt-1.pods" }
}

override_resource {
  target          = module.network.oci_core_network_security_group.worker_nsg
  override_during = plan
  values          = { id = "ocid1.networksecuritygroup.oc1.eu-frankfurt-1.workers" }
}

mock_provider "random" {
  override_during = plan

  mock_resource "random_uuid" {
    defaults = { result = "123e4567-e89b-42d3-a456-426614174000" }
  }
}

variables {
  tenancy_ocid           = "ocid1.tenancy.oc1..test"
  region                 = "eu-frankfurt-1"
  compartment_ocid       = "ocid1.compartment.oc1..test"
  network_compartment_id = "ocid1.compartment.oc1..network"
  create_vcn             = true
  create_msg_subnet      = true
  vcn_cidr_block         = "10.0.0.0/16"
}

run "vcn_native_allows_only_pod_cidrs_on_both_ports" {
  command = plan
  variables {
    cni_type                   = "vcn_native"
    create_additional_pod_cidr = true
    additional_pod_cidr        = ["10.1.0.0/24"]
    create_streaming_nsg       = true
    allow_pod_nat_egress       = false
  }
  assert {
    condition = toset([
      for r in module.network.osak_rules.ingress : "${r.cidr}:${r.min}:${r.max}:${r.protocol}:${r.stateless}"
      ]) == toset([
      "10.0.0.0/17:9092:9092:6:true", "10.0.0.0/17:9093:9093:6:true",
      "10.1.0.0/24:9092:9092:6:true", "10.1.0.0/24:9093:9093:6:true"
    ])
    error_message = "Native pod access must use both pod CIDRs and only the two stateless listener ports."
  }
  assert {
    condition = toset([
      for r in module.network.osak_rules.egress : "${r.cidr}:${r.min}:${r.max}:${r.protocol}:${r.stateless}"
      ]) == toset(["10.0.165.0/24:9092:9092:6:true", "10.0.165.0/24:9093:9093:6:true"]) && alltrue([
      for r in module.network.osak_rules.egress : r.nsg == module.network.pod_nsg_id
    ]) && module.network.streaming_nsg_id != null
    error_message = "Only the pod NSG should get OSAK egress; the OCI Streaming NSG must still exist."
  }
  assert {
    condition = (
      toset(module.network.osak_rules.subnet_replies) == toset(module.network.osak_rules.ingress) &&
      toset(module.network.osak_rules.nsg_replies) == toset(module.network.osak_rules.egress)
    )
    error_message = "Each stateless listener rule must have a matching reply rule scoped to the same CIDR, NSG, and Kafka source port."
  }
}

run "flannel_allows_only_workers_on_both_ports" {
  command = plan
  variables {
    cni_type                = "flannel"
    allow_worker_nat_egress = false
  }
  assert {
    condition = toset([
      for r in module.network.osak_rules.ingress : "${r.cidr}:${r.min}:${r.max}:${r.protocol}:${r.stateless}"
    ]) == toset(["10.0.128.0/19:9092:9092:6:true", "10.0.128.0/19:9093:9093:6:true"])
    error_message = "Flannel ingress must be limited to the worker CIDR and both configured listener ports."
  }
  assert {
    condition = toset([
      for r in module.network.osak_rules.egress : "${r.cidr}:${r.min}:${r.max}:${r.protocol}:${r.stateless}"
      ]) == toset(["10.0.165.0/24:9092:9092:6:true", "10.0.165.0/24:9093:9093:6:true"]) && alltrue([
      for r in module.network.osak_rules.egress : r.nsg == module.network.worker_nsg_id
    ])
    error_message = "Only the worker NSG should get the two OSAK egress rules."
  }
  assert {
    condition = (
      toset(module.network.osak_rules.subnet_replies) == toset(module.network.osak_rules.ingress) &&
      toset(module.network.osak_rules.nsg_replies) == toset(module.network.osak_rules.egress)
    )
    error_message = "Each stateless listener rule must have a matching reply rule scoped to the same CIDR, NSG, and Kafka source port."
  }
}

run "no_rules_without_stack_managed_messaging_subnet" {
  command = plan
  variables { create_msg_subnet = false }
  assert {
    condition     = alltrue([for rules in values(module.network.osak_rules) : length(rules) == 0])
    error_message = "No OSAK rules should be created when the messaging subnet is disabled."
  }
}

run "no_rules_for_reused_vcn" {
  command = plan
  variables {
    create_vcn = false
    vcn_id     = "ocid1.vcn.oc1.eu-frankfurt-1.test"
  }
  assert {
    condition     = alltrue([for rules in values(module.network.osak_rules) : length(rules) == 0])
    error_message = "No OSAK rules should be created for an existing VCN."
  }
}

run "no_rules_without_client_subnet" {
  command = plan
  variables {
    cni_type          = "vcn_native"
    create_pod_subnet = false
  }
  assert {
    condition     = alltrue([for rules in values(module.network.osak_rules) : length(rules) == 0])
    error_message = "A missing pod subnet must not fall back to workers or the whole VCN."
  }
}
