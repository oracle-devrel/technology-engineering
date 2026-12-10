data "oci_identity_region_subscriptions" "home" {
  tenancy_id = var.tenancy_ocid
  filter {
    name   = "is_home_region"
    values = [true]
  }
}

data "oci_core_subnet" "lb_subnet_data" {
  count     = var.lb_subnet_type == "auto" ? (local.lb_subnet_id == "" ? 0 : 1) : 0
  subnet_id = local.lb_subnet_id
}

data "oci_core_subnet" "cp_subnet_data" {
  count     = var.cp_subnet_is_private == null ? 1 : 0
  subnet_id = var.cp_subnet_id
}
