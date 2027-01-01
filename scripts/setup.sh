#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
php -r 'exit(PHP_VERSION_ID >= 80500 ? 0 : 1);'
node -e 'if (+process.versions.node.split(".")[0]<22) process.exit(1)'
composer install --no-interaction
composer install --no-interaction --working-dir=tests/host
npm ci
npx playwright install chromium --only-shell
