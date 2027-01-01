#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
npx --no-install tsc
npm run build
