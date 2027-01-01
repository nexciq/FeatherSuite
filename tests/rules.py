"""Offline regression checks for the shipped literal diagnostic catalog."""
import json
import re
import sys
from pathlib import Path
import unittest


RULES = json.loads((Path(__file__).resolve().parents[1] /
                    "addons/loglens/rules.json").read_text(encoding="utf-8"))


PUBLIC = Path(__file__).resolve().parents[1] / "docs/rules.html"
BLOCK = re.compile(r'(<script type="application/json" id="catalog">)(.*?)(</script>)', re.S)


def refresh():
    # Keep raw HTML terminators out of the parser, even in submitted examples.
    data = json.dumps(RULES, ensure_ascii=False, separators=(",", ":")).replace("<", r"\u003c")
    html = PUBLIC.read_text(encoding="utf-8")
    page, count = BLOCK.subn(lambda m: m[1]+data+m[3], html)
    if count != 1:
        raise ValueError("Expected one catalog block")
    PUBLIC.write_text(page, encoding="utf-8")


class CatalogTests(unittest.TestCase):
    def test_catalog(self):
        self.assertGreaterEqual(len(RULES), 150)
        for key in ("id", "pattern"):
            self.assertEqual(len(RULES), len({rule[key].lower() for rule in RULES}))

    def test_published_rules(self):
        html = PUBLIC.read_text(encoding="utf-8")
        self.assertEqual(json.loads(BLOCK.search(html)[2]), RULES,
                         "Regenerate with python3 tests/rules.py --refresh")
        linked = [r["source"] for r in RULES if "source" in r]
        self.assertGreaterEqual(len(linked), 106)
        for link in linked:
            self.assertRegex(link, r"^https://(github\.com/[^/]+/[^/]+/blob/[0-9a-f]{40}/.+#L[0-9]+|docs\.oracle\.com/en/java/javase/21/docs/api/.+\.html)$")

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
    if sys.argv[1:] == ["--refresh"]:
        refresh()
        sys.argv.pop()
    unittest.main()
