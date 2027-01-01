# Contributing

Start with README development setup and AGENTS.md. Use Conventional Commits, PSR-12 and strict TypeScript. Keep changes scoped. Include the tested host version and permission matrix. No real player data or customer logs.

## First contributions

- Add a sanitized counterexample for an ambiguous signature. Edit addons/loglens/rules.json. Use a unique lowercase ID, literal pattern, category, severity, platforms, explanation, likely cause, remedy and positive and negative samples. Document provenance and reuse rights. Add matching entries to diagnostics.json for pl, de, es and fr. Run python3 tests/rules.py and the complete suite.
- Improve a translated remedy. UI strings in src/locales.txt use key, English, Polish, German, Spanish and French separated by pipes. Verify mobile layout and screen reader labels.
- Extend tests/browser.mjs with a mocked network interruption. Regenerate the screenshot with SCREENSHOTS=1 node tests/browser.mjs using only synthetic data.

For a new addon, first document the native gap and verify host calls. Use a unique identifier and an independent package allowlist. Include lifecycle, authorization, retention and rollback tests. Defer implementation until the LogLens acceptance gate passes. Contributions are licensed under Apache-2.0.
