#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
scripts/build.sh
scripts/validate.sh
vendor/bin/phpunit tests/CustomRulesTest.php tests/DiscordTest.php
python3 tests/rules.py
node --experimental-strip-types tests/engine.mjs
node --experimental-strip-types tests/monitor.mjs
node packages/build.mjs
node tests/cli.mjs
node tests/browser.mjs
scripts/package.sh
if [[ -n "${PANEL_ROOT:-}" ]]; then
 php scripts/check-panel.php "$PANEL_ROOT" tests/host/vendor/autoload.php releases/loglens-0.3.0.fpa
else
 echo 'SKIP host contracts. Set PANEL_ROOT to a clean v1.6.0 checkout.'
fi
