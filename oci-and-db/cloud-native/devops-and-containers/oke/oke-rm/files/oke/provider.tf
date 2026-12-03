terraform {
  required_version = ">=1.5.0"
  required_providers {
    oci = {
      source                = "oracle/oci"
      version               = "9.2.0"
      configuration_aliases = [oci.home]
    }
    time = {
      source  = "hashicorp/time"
      version = "0.14.0"
    }
  }
}
