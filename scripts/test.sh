#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
scripts/build.sh
scripts/validate.sh
vendor/bin/phpunit tests/CustomRulesTest.php
python3 tests/rules.py
node --experimental-strip-types tests/engine.mjs
node tests/browser.mjs
scripts/package.sh
if [[ -n "${PANEL_ROOT:-}" ]]; then
 php scripts/check-panel.php "$PANEL_ROOT" tests/host/vendor/autoload.php releases/loglens-0.1.1.fpa
else
 echo 'SKIP host contracts. Set PANEL_ROOT to a clean v1.6.0 checkout.'
fi
