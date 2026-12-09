locals {
  osak_listener_ports = toset([9092, 9093])
  osak_client_cidrs = toset(local.is_npn ? (
    local.create_pod_subnet ? local.pod_ipv4cidr_blocks : []
    ) : (
    local.create_worker_subnet ? [var.worker_subnet_cidr] : []
  ))
  osak_subnet_rules = {
    for pair in setproduct(local.osak_client_cidrs, local.osak_listener_ports) :
    "${pair[0]}:${pair[1]}" => { cidr = pair[0], port = pair[1] }
  }
  osak_nsg_ports = local.create_msg_subnet && length(local.osak_client_cidrs) > 0 ? {
    for port in local.osak_listener_ports : tostring(port) => port
  } : {}
  osak_client_nsg_id = local.is_npn ? oci_core_network_security_group.pod_nsg[0].id : oci_core_network_security_group.worker_nsg.id
}

resource "oci_core_network_security_group_security_rule" "osak_client_egress" {
  for_each = local.osak_nsg_ports

  network_security_group_id = local.osak_client_nsg_id
  direction                 = "EGRESS"
  protocol                  = local.tcp_protocol
  destination_type          = "CIDR_BLOCK"
  destination               = var.msg_subnet_cidr
  stateless                 = true
  description               = "Allow OKE clients to reach OCI Streaming with Apache Kafka"

  tcp_options {
    destination_port_range {
      min = each.value
      max = each.value
    }
  }
}

resource "oci_core_network_security_group_security_rule" "osak_client_reply_ingress" {
  for_each = local.osak_nsg_ports

  network_security_group_id = local.osak_client_nsg_id
  direction                 = "INGRESS"
  protocol                  = local.tcp_protocol
  source_type               = "CIDR_BLOCK"
  source                    = var.msg_subnet_cidr
  stateless                 = true
  description               = "Allow OCI Streaming with Apache Kafka replies to OKE clients"

  tcp_options {
    source_port_range {
      min = each.value
      max = each.value
    }
  }
}
