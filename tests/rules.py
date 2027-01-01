"""Offline regression checks for the shipped literal diagnostic catalog."""
import json
from pathlib import Path
import unittest


RULES = json.loads((Path(__file__).resolve().parents[1] /
                    "addons/loglens/rules.json").read_text(encoding="utf-8"))


class CatalogTests(unittest.TestCase):
    def test_catalog(self):
        self.assertGreaterEqual(len(RULES), 50)
        for key in ("id", "pattern"):
            self.assertEqual(len(RULES), len({rule[key].lower() for rule in RULES}))

    def test_translations(self):
        path = Path(__file__).resolve().parents[1] / "addons/loglens/diagnostics.json"
        catalog = json.loads(path.read_text(encoding="utf-8"))
        self.assertEqual(set(catalog), {"pl", "de", "fr", "es"})
        for language, translations in catalog.items():
            self.assertEqual(set(translations), {rule["id"] for rule in RULES})
            for key, fields in translations.items():
                with self.subTest(locale=language, rule=key):
                    self.assertEqual(set(fields), {"name", "description", "cause", "solution"})
                    self.assertTrue(all(value.strip() for value in fields.values()))

    def test_fixtures(self):
        for rule in RULES:
            with self.subTest(rule=rule["id"]):
                self.assertRegex(rule["id"], "^[a-z][a-z0-9-]+$")
                self.assertIn(rule["severity"], ("critical", "error", "warning", "information"))
                self.assertIsInstance(rule["platforms"], list)
                self.assertTrue(rule["platforms"])
                for key in ("name", "category", "description", "cause", "solution", "pattern"):
                    self.assertTrue(rule[key].strip())
                self.assertIn(rule["pattern"].lower(), rule["example"].lower())
                self.assertNotIn(rule["pattern"].lower(), rule["negative"].lower())
                self.assertGreaterEqual(len(rule["pattern"]), 5)


if __name__ == "__main__":
    unittest.main()
