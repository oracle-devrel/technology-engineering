"""Check Resource Manager visibility, including retained values after toggles."""

import itertools
from pathlib import Path
import unittest

try:
    import yaml
except ModuleNotFoundError:
    yaml = None


def evaluate(expression, values):
    if isinstance(expression, bool):
        return expression
    if isinstance(expression, str):
        return values[expression[2:-1]] if expression.startswith("${") else expression
    if "eq" in expression:
        left, right = expression["eq"]
        return evaluate(left, values) == evaluate(right, values)
    if "and" in expression:
        return all(evaluate(item, values) for item in expression["and"])
    if "or" in expression:
        return any(evaluate(item, values) for item in expression["or"])
    if "not" in expression:
        return not evaluate(expression["not"][0], values)
    raise AssertionError(f"Unsupported visibility expression: {expression}")


@unittest.skipUnless(yaml, "Install tests/requirements.txt to test the form schema")
class LoadBalancerVisibilityTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        root = Path(__file__).resolve().parents[1]
        cls.variables = yaml.safe_load((root / "files/schema.yaml").read_text())["variables"]

    def visible(self, kind, values):
        return evaluate(self.variables[f"use_{kind}_lb_subnet_as_default"]["visible"], values)

    def test_controls_follow_subnet_availability_not_each_others_selection(self):
        keys = [
            "create_cluster", "create_vcn", "create_internal_lb_subnet", "create_external_lb_subnet",
            "use_internal_lb_subnet_as_default", "use_external_lb_subnet_as_default",
            "existing_internal_lb_subnet_id", "existing_external_lb_subnet_id",
        ]
        for bits in itertools.product([False, True], repeat=len(keys)):
            values = dict(zip(keys, bits))
            for kind in ("internal", "external"):
                key = f"existing_{kind}_lb_subnet_id"
                values[key] = "ocid1.subnet.test" if values[key] else ""
            with self.subTest(values=values):
                for kind in ("internal", "external"):
                    available = values[f"create_{kind}_lb_subnet"] if values["create_vcn"] else bool(values[f"existing_{kind}_lb_subnet_id"])
                    self.assertEqual(self.visible(kind, values), values["create_cluster"] and available)

    def test_reenable_internal_subnet_keeps_both_controls_accessible(self):
        values = dict(
            create_cluster=True, create_vcn=True,
            create_internal_lb_subnet=False, create_external_lb_subnet=True,
            use_internal_lb_subnet_as_default=True, use_external_lb_subnet_as_default=False,
            existing_internal_lb_subnet_id="", existing_external_lb_subnet_id="",
        )
        self.assertFalse(self.visible("internal", values))
        self.assertTrue(self.visible("external", values))
        values["use_external_lb_subnet_as_default"] = True
        values["create_internal_lb_subnet"] = True
        self.assertTrue(self.visible("internal", values))
        self.assertTrue(self.visible("external", values))
        values["use_internal_lb_subnet_as_default"] = False
        self.assertTrue(self.visible("internal", values))
        self.assertTrue(self.visible("external", values))

    def test_retained_true_values_hidden_when_both_subnets_disabled(self):
        values = dict(
            create_cluster=True, create_vcn=True,
            create_internal_lb_subnet=False, create_external_lb_subnet=False,
            use_internal_lb_subnet_as_default=True, use_external_lb_subnet_as_default=True,
            existing_internal_lb_subnet_id="", existing_external_lb_subnet_id="",
        )
        self.assertFalse(self.visible("internal", values))
        self.assertFalse(self.visible("external", values))


if __name__ == "__main__":
    unittest.main()
