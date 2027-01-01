# Handoff

## 0.3.0

Native 0.2.1 upgrade, two-server scans, comparisons and live output worked on 1.5.7. The new shortcut targets `/dashboard/preferences?section=language` on both supported tags. Check language selection with an unlocked panel and both locale files. Live subuser isolation, restore and Discord delivery remain unverified. Treat Discord as experimental.

## 0.2.1 cache correction

Native 0.2.0 upgrade preserved custom rules on 1.5.7. The new HTML referenced an older cached app.js. A versioned request returned the expected bundle. Check the loaded asset URLs and API response after deploying an update. Discord remains unavailable when the running rules endpoint omits the alerts field.

## 0.2.0 preview

Local checks passed: PHP lint, scoped static analysis, TypeScript, ESLint, 14 PHPUnit tests (26 assertions), four catalog tests, 168 positive and negative pairs, monitor, CLI, SDK and mocked Chromium flows including two readable servers, one denied server, local comparisons and reconnect. Engine-only Node coverage: lines 100%, branches 92.67%, functions 90.48%. The FPA passed 14 host checks each on 1.5.7 and 1.6.0. Native upgrade, live permissions, Discord delivery, rollback and marketplace review remain separate gates. Earlier notes below describe prior releases.
1. Pinned FeatherPanel v1.6.0 a9093fb. Reviewed plugin loading, server iframe, files and Wings JWT flow. PHP 8.5 and Node 22 available via local runtime. Docker unavailable. Catalog fixture tests are offline only.
2. LogLens preview implemented. 13 PHPUnit tests (17 assertions), three Python catalog tests, 62 positive and negative TypeScript pairs and engine boundary tests passed. Chromium passed using mock HTTP and WSS. Fixed a double slash in root discovery found by that test. Screenshot uses synthetic data. PHP lint, scoped PHPStan max (CustomRules), ESLint, TypeScript and npm and both Composer audits passed. Static PHP cannot load optional PHPStan Turbo acceleration.
3. FPA creation and SHA256 verification passed. Ten checks against pinned host classes passed, including extraction, entry, component path, lifecycle hooks, authorization metadata and settings. The harness uses an isolated SQLite table and an unbooted App instance. It does not exercise the HTTP middleware chain. Compose v2 configuration checked, no running Docker daemon here. GitHub workflows have not run remotely. No publication or deployment.

Next session should run scripts/setup.sh then PANEL_ROOT=/absolute/path/to/clean/v1.6.0 scripts/test.sh. Use scripts/dev.sh up only in a lab with Docker. Follow docs/RESEARCH.md acceptance checks, record a real HTTP upload and upgrade, verify auth and ignored paths with separate users, node behavior, memory, theme, print and uninstall. Verify marketplace acceptance of the unencrypted ZIP container. Keep all other addons deferred.

## 0.1.1 verification
Native admin upload on FeatherPanel 1.5.7 showed Active. The server sidebar and iframe worked on two servers. Automatic file analysis, grouped synthetic errors, WSS authentication, incoming live output and manual disconnect were exercised as administrator. No customer data is included. Both pinned tags passed host class tests. Still pending are live subuser isolation, upgrade, cleanup and restoration in a disposable environment, token expiry, accessibility review and cross-platform fixture collection. No stable release yet.
