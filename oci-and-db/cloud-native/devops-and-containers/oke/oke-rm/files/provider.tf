terraform {
  required_version = ">= 1.5.0"
  required_providers {
    oci = {
      source  = "oracle/oci"
      version = "9.2.0"
    }
    random = {
      source  = "hashicorp/random"
      version = "3.9.0"
    }
    time = {
      source  = "hashicorp/time"
      version = "0.14.0"
    }
  }
}

provider "oci" {
  region = var.region
}

provider "oci" {
  alias  = "home"
  region = var.create_cluster ? one(data.oci_identity_region_subscriptions.home[0].region_subscriptions[*].region_name) : var.region
}

data "oci_identity_region_subscriptions" "home" {
  count      = var.create_cluster ? 1 : 0
  tenancy_id = var.tenancy_ocid
  filter {
    name   = "is_home_region"
    values = [true]
  }
}
