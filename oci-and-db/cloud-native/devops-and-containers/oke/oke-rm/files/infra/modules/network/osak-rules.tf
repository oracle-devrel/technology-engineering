locals {
  osak_listener_ports = toset([9092, 9093])
  osak_client_cidrs = toset(local.is_npn ? (
    local.create_pod_subnet ? local.pod_ipv4cidr_blocks : []
    ) : (
    local.create_worker_subnet ? [var.worker_subnet_cidr] : []
  ))
}

# The messaging security list tracks return traffic; only client egress is needed here.
resource "oci_core_network_security_group_security_rule" "osak_client_egress" {
  for_each = local.create_msg_subnet && length(local.osak_client_cidrs) > 0 ? {
    for port in local.osak_listener_ports : tostring(port) => port
  } : {}

  network_security_group_id = local.is_npn ? oci_core_network_security_group.pod_nsg[0].id : oci_core_network_security_group.worker_nsg.id
  direction                 = "EGRESS"
  protocol                  = local.tcp_protocol
  destination_type          = "CIDR_BLOCK"
  destination               = var.msg_subnet_cidr
  stateless                 = false
  description               = "Allow OKE clients to reach OCI Streaming with Apache Kafka"

  tcp_options {
    destination_port_range {
      min = each.value
      max = each.value
    }
  }
}
