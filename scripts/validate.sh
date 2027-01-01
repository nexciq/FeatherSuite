#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
for file in scripts/*.sh; do bash -n "$file"; done
find addons scripts tests -name vendor -prune -o -name '*.php' -exec php -l {} +
php <<'PHP'
<?php
require 'tests/host/vendor/autoload.php';
$manifest = Symfony\Component\Yaml\Yaml::parseFile('addons/loglens/conf.yml');
$p = $manifest['plugin'];
if ($p['identifier'] !== 'loglens' || $p['target'] !== 'v2' || !preg_match('/^\d+\.\d+\.\d+$/D', $p['version'])) {
    throw new RuntimeException('Invalid manifest');
}
$sidebar = json_decode(file_get_contents('addons/loglens/Frontend/sidebar.json'), true, flags: JSON_THROW_ON_ERROR);
if (!is_file('addons/loglens/Frontend/Components'.$sidebar['server']['/loglens']['component'])) {
    throw new RuntimeException('Build missing');
}
foreach (glob('.github/workflows/*.yml') as $path) {
    Symfony\Component\Yaml\Yaml::parseFile($path);
}
PHP
vendor/bin/phpstan analyse --no-progress --level=max addons/loglens/Support/CustomRules.php
npx --no-install eslint addons/loglens/src
