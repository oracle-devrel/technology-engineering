from copy import deepcopy
import importlib.util
from pathlib import Path
import unittest


PROJECT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("nsg_verifier", PROJECT / "scripts/verify-nsg-attachments.py")
verifier = importlib.util.module_from_spec(spec)
spec.loader.exec_module(verifier)


def state_fixture():
    pools = []
    for name in ("fixed", "elastic"):
        pools.append({
            "index": name,
            "name": "tfscaled_workers" if name == "fixed" else "autoscaled_workers",
            "type": "oci_containerengine_node_pool",
            "values": {"node_config_details": [{
                "nsg_ids": [verifier.WORKER] + ([verifier.EXTRA_WORKER] if name == "fixed" else []),
                "node_pool_pod_network_option_details": [{
                    "pod_nsg_ids": [verifier.POD] + ([verifier.EXTRA_POD] if name == "fixed" else []),
                }],
            }]},
        })
    return {"root_module": {"child_modules": [{"resources": pools}]}}


class AttachmentVerifierTests(unittest.TestCase):
    def test_both_pool_types_keep_managed_and_additional_nsgs(self):
        self.assertEqual(verifier.verify(state_fixture()), ["elastic", "fixed"])

    def test_per_pool_override_must_not_drop_managed_pod_nsg(self):
        state = deepcopy(state_fixture())
        fixed = state["root_module"]["child_modules"][0]["resources"][0]
        fixed["values"]["node_config_details"][0]["node_pool_pod_network_option_details"][0]["pod_nsg_ids"] = [verifier.EXTRA_POD]
        with self.assertRaisesRegex(ValueError, "incorrect pod NSG"):
            verifier.verify(state)

    def test_swapped_worker_and_pod_nsgs_are_rejected(self):
        state = deepcopy(state_fixture())
        fixed = state["root_module"]["child_modules"][0]["resources"][0]
        fixed["values"]["node_config_details"][0]["nsg_ids"] = [verifier.POD, verifier.EXTRA_WORKER]
        with self.assertRaisesRegex(ValueError, "incorrect worker NSG"):
            verifier.verify(state)

    def test_missing_pool_is_rejected(self):
        state = state_fixture()
        state["root_module"]["child_modules"][0]["resources"].pop()
        with self.assertRaisesRegex(ValueError, "Expected fixed and elastic"):
            verifier.verify(state)


if __name__ == "__main__":
    unittest.main()
