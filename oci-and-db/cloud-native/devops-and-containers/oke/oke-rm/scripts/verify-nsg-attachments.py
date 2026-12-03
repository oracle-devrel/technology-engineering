#!/usr/bin/env python3
"""Verify NSG attachments in verbose JSON from the mocked Terraform test suite."""

import argparse
import json
from pathlib import Path


WORKER = "ocid1.networksecuritygroup.oc1.eu-frankfurt-1.worker-created"
POD = "ocid1.networksecuritygroup.oc1.eu-frankfurt-1.pod-created"
EXTRA_WORKER = "ocid1.networksecuritygroup.oc1.eu-frankfurt-1.extra-worker"
EXTRA_POD = "ocid1.networksecuritygroup.oc1.eu-frankfurt-1.extra-pod"


def resources(module):
    yield from module.get("resources", [])
    for child in module.get("child_modules", []):
        yield from resources(child)


def verify(state):
    pools = {
        resource["index"]: resource
        for resource in resources(state["root_module"])
        if resource["type"] == "oci_containerengine_node_pool"
    }
    if set(pools) != {"fixed", "elastic"}:
        raise ValueError(f"Expected fixed and elastic node pools, found {sorted(pools)}")
    for name, resource in pools.items():
        expected_kind = "tfscaled_workers" if name == "fixed" else "autoscaled_workers"
        if resource["name"] != expected_kind:
            raise ValueError(f"{name}: expected resource {expected_kind}")
        configuration = resource["values"]["node_config_details"][0]
        worker_nsgs = set(configuration["nsg_ids"])
        pod_nsgs = set(configuration["node_pool_pod_network_option_details"][0]["pod_nsg_ids"])
        expected_workers = {WORKER, EXTRA_WORKER} if name == "fixed" else {WORKER}
        expected_pods = {POD, EXTRA_POD} if name == "fixed" else {POD}
        if worker_nsgs != expected_workers:
            raise ValueError(f"{name}: incorrect worker NSG attachments: {worker_nsgs}")
        if pod_nsgs != expected_pods:
            raise ValueError(f"{name}: incorrect pod NSG attachments: {pod_nsgs}")
    return sorted(pools)


def main(path):
    selected = None
    summary = None
    with path.open() as stream:
        for line in stream:
            event = json.loads(line)
            if event.get("type") == "test_summary":
                summary = event["test_summary"]
            if event.get("type") == "test_state" and event.get("@testrun") == "managed_node_pool_nsg_attachments":
                selected = event["test_state"]
    if selected is None:
        raise ValueError("No attachment-test state found; run terraform test -json -verbose first")
    if summary is None or summary.get("status") != "pass":
        raise ValueError("The Terraform suite did not finish successfully")
    names = verify(selected)
    print(f"Verified worker and pod NSG attachments on {', '.join(names)} pools, including per-pool extras.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("test_output", type=Path)
    main(parser.parse_args().test_output)
