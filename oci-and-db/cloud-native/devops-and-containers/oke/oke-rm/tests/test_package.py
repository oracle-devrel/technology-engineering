import importlib.util
import json
from pathlib import Path
import tempfile
import unittest
from zipfile import ZipFile


PROJECT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("package", PROJECT / "scripts/package.py")
packager = importlib.util.module_from_spec(spec)
spec.loader.exec_module(packager)


class PackageTests(unittest.TestCase):
    def test_single_root_and_both_modules_are_included(self):
        with tempfile.TemporaryDirectory() as directory:
            destination = Path(directory) / "oke-rm.zip"
            entries = packager.package(destination)
            with ZipFile(destination) as archive:
                self.assertEqual(set(entries), set(archive.namelist()))
                for required in (
                    "main.tf", "schema.yaml", "provider.tf", "variables.tf",
                    "deployment.tf", "outputs.tf", "infra/main.tf",
                    "infra/modules/network/subnet.tf", "oke/oke.tf",
                    "oke/node-pools.tf", "oke/cloud-init/system.yml", "LICENSE",
                    "worker-pools.tf", "worker-pools.schema.json", "worker-pools.example.json", "worker-pools.md",
                ):
                    self.assertIn(required, entries)
                module = archive.read("oke/oke.tf").decode()
                self.assertIn('"oracle-terraform-modules/oke/oci"', module)
                self.assertRegex(module, r'version\s*=\s*"5\.5\.4"')
                examples = json.loads(archive.read("worker-pools.example.json"))
                self.assertEqual(set(examples), {"np-ad1", "np-gva", "np-system", "oke-virtual"})
                self.assertTrue(all(pool["create"] is False for pool in examples.values()))
                cloud_init = examples["np-system"]["cloud_init"][0]["content"]
                self.assertIn(cloud_init, archive.namelist())

    def test_archive_excludes_local_configuration_and_nested_archives(self):
        with tempfile.TemporaryDirectory() as directory:
            destination = Path(directory) / "oke-rm.zip"
            entries = packager.package(destination)
            self.assertFalse(any(
                any(part.startswith(".") or part == "tests" for part in Path(name).parts)
                or name.endswith((".zip", ".tfstate", ".tfvars", ".tfvars.json", ".tfstate.backup"))
                for name in entries
            ))
            self.assertEqual([name for name in entries if name.endswith("schema.yaml")], ["schema.yaml"])


if __name__ == "__main__":
    unittest.main()
