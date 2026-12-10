variable "worker_pool_configuration" {
  description = "Configure managed pools graphically, or supply advanced pool definitions."
  type        = string
  default     = "graphical"
  nullable    = false
  validation {
    condition     = contains(["graphical", "advanced"], var.worker_pool_configuration)
    error_message = "worker_pool_configuration must be graphical or advanced."
  }
}

variable "worker_pool_list" {
  description = "Flat graphical list of managed node pools. Advanced attributes belong in advanced mode."
  type = list(object({
    create              = optional(bool, true)
    name                = optional(string, "")
    shape               = optional(string, "VM.Standard.E5.Flex")
    size                = optional(number, 1)
    ocpus               = optional(number, 1)
    memory              = optional(number, 8)
    boot_volume_size    = optional(number, 100)
    availability_domain = optional(string, "")
  }))
  default  = []
  nullable = false
  validation {
    condition = alltrue([for pool in var.worker_pool_list :
      (trimspace(pool.name) == "" || trimspace(pool.name) == pool.name) && trimspace(pool.shape) != ""
    ]) && length(distinct([for pool in var.worker_pool_list : pool.name if trimspace(pool.name) != ""])) == length([for pool in var.worker_pool_list : pool.name if trimspace(pool.name) != ""])
    error_message = "Explicit worker pool names must be unique and have no surrounding whitespace. Shape must not be blank. Leave name empty for a generated name."
  }
  validation {
    condition = alltrue([for pool in var.worker_pool_list :
      pool.size >= 0 && floor(pool.size) == pool.size && pool.ocpus > 0 && pool.memory > 0 &&
      pool.boot_volume_size >= 50 && floor(pool.boot_volume_size) == pool.boot_volume_size &&
      (contains(["", "AUTO"], pool.availability_domain) || can(regex("AD-[1-3]$", pool.availability_domain)))
    ])
    error_message = "Node count must be a nonnegative integer, OCPUs and memory positive, boot volume an integer of at least 50 GB, and availability_domain a regional AD name or empty for automatic placement."
  }
}

variable "advanced_worker_pools_json" {
  description = "Advanced pool map as JSON. See worker-pools.schema.json and worker-pools.md in the stack archive."
  type        = string
  default     = <<-JSON
    {
      "np-ad1": {
        "create": false,
        "mode": "node-pool",
        "shape": "VM.Standard.E5.Flex",
        "size": 1,
        "ocpus": 1,
        "memory": 8,
        "boot_volume_size": 100
      },
      "np-gva": {
        "create": false,
        "mode": "node-pool",
        "shape": "VM.Standard.E5.Flex",
        "size": 1,
        "placement_ads": [
          "1"
        ],
        "ocpus": 1,
        "memory": 8,
        "boot_volume_size": 100,
        "network_launch_type": "PARAVIRTUALIZED",
        "gva_secondary_vnics": {
          "frontend": {
            "display_name": "gva-frontend",
            "subnet_key": "pods",
            "ip_count": 16,
            "application_resources": [
              "frontend"
            ],
            "assign_public_ip": false,
            "skip_source_dest_check": false
          }
        }
      },
      "np-system": {
        "create": false,
        "mode": "node-pool",
        "shape": "VM.Standard.E5.Flex",
        "size": 1,
        "ocpus": 1,
        "memory": 8,
        "boot_volume_size": 100,
        "node_labels": {
          "node-role/system": "true"
        },
        "disable_default_cloud_init": true,
        "cloud_init": [
          {
            "content_type": "text/cloud-config",
            "content": "oke/cloud-init/system.yml"
          }
        ]
      },
      "oke-virtual": {
        "create": false,
        "mode": "virtual-node-pool",
        "shape": "Pod.Standard.E4.Flex",
        "size": 1,
        "taints": {
          "virtual-node-workload": {
            "value": "true",
            "effect": "NoSchedule"
          }
        }
      }
    }
  JSON
  nullable    = false
  validation {
    condition = can(keys(jsondecode(var.advanced_worker_pools_json))) && try(alltrue([
      for name, pool in jsondecode(var.advanced_worker_pools_json) :
      trimspace(name) != "" && can(keys(pool)) && contains([true, false], pool.create)
    ]), false)
    error_message = "Supply a JSON object keyed by pool name. Each pool must be an object with an explicit boolean create attribute."
  }
}

data "oci_identity_availability_domains" "worker_pool_placement" {
  count = var.create_cluster && var.worker_pool_configuration == "graphical" && anytrue([
    for pool in var.worker_pool_list : !contains(["", "AUTO"], pool.availability_domain)
  ]) ? 1 : 0
  compartment_id = var.tenancy_ocid
}

locals {
  automatic_worker_placement = ["", "AUTO"]
  available_worker_domains = toset(flatten([
    for result in data.oci_identity_availability_domains.worker_pool_placement : result.availability_domains[*].name
  ]))
  advanced_worker_pool_example = jsondecode(file("${path.module}/worker-pools.example.json"))
  # Keep unnamed pool keys known on the first plan and independent of sizing changes.
  graphical_worker_pool_names = [for index, pool in var.worker_pool_list : trimspace(pool.name) != "" ? pool.name : "np-${substr(sha256(jsonencode([
    var.region, var.oke_compartment_id, var.cluster_name, index
  ])), 0, 12)}"]
  graphical_worker_pools = { for index, pool in var.worker_pool_list : local.graphical_worker_pool_names[index] => merge({
    create           = pool.create
    mode             = "node-pool"
    shape            = pool.shape
    size             = pool.size
    ocpus            = pool.ocpus
    memory           = pool.memory
    boot_volume_size = pool.boot_volume_size
    }, contains(local.automatic_worker_placement, pool.availability_domain) ? {} : {
    placement_ads = [try(regex("[1-3]$", pool.availability_domain), "1")]
  })... }
  # Group first so duplicate names produce the variable's actionable validation error.
  graphical_worker_pool_map       = { for name, pools in local.graphical_worker_pools : name => pools[0] }
  advanced_worker_pool_map        = try({ for name, pool in jsondecode(var.advanced_worker_pools_json) : name => pool }, {})
  advanced_worker_pool_is_example = jsonencode(local.advanced_worker_pool_map) == jsonencode(local.advanced_worker_pool_example)
  effective_worker_pools = merge(
    { for name, pool in local.graphical_worker_pool_map : name => pool if var.worker_pool_configuration == "graphical" },
    { for name, pool in var.worker_pools : name => pool if var.worker_pool_configuration == "advanced" },
    { for name, pool in local.advanced_worker_pool_map : name => pool if var.worker_pool_configuration == "advanced" && length(var.worker_pools) == 0 }
  )
}

resource "terraform_data" "worker_pool_configuration" {
  lifecycle {
    precondition {
      condition = alltrue([for index, pool in var.worker_pool_list :
        trimspace(pool.name) != "" || length(local.graphical_worker_pools[local.graphical_worker_pool_names[index]]) == 1
      ])
      error_message = "An explicit pool name conflicts with another pool's generated name. Choose a different explicit name."
    }
    precondition {
      condition     = !var.create_cluster || var.worker_pool_configuration == "advanced" || length(var.worker_pools) == 0
      error_message = "Set worker_pool_configuration=advanced when supplying the Terraform worker_pools map."
    }
    precondition {
      condition     = !var.create_cluster || var.worker_pool_configuration != "advanced" || length(var.worker_pools) == 0 || length(local.advanced_worker_pool_map) == 0 || local.advanced_worker_pool_is_example
      error_message = "Use either worker_pools or advanced_worker_pools_json, not both."
    }
    precondition {
      condition = !var.create_cluster || var.worker_pool_configuration != "graphical" || alltrue([
        for pool in var.worker_pool_list : contains(local.automatic_worker_placement, pool.availability_domain) || contains(local.available_worker_domains, pool.availability_domain)
      ])
      error_message = "Select an availability domain from the current tenancy and region, or leave it empty for automatic placement."
    }
  }
}
