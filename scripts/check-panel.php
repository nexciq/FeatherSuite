<?php

declare(strict_types=1);

use App\Addons\loglens\LogLens;
use App\App;
use App\Chat\Database;
use App\Helpers\AddonPackageHelper;
use App\Plugins\PluginEntryValidator;
use App\Plugins\PluginSettings;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\Routing\RouteCollection;

if (PHP_SAPI !== 'cli' || $argc !== 4) {
    exit("Usage: php scripts/check-panel.php TRUSTED_PANEL_ROOT AUTOLOAD_PHP TRUSTED_FPA\n");
}

function checkPanel(bool $condition, string $step): void
{
    if (!$condition) {
        throw new RuntimeException("Failed: $step");
    }
    echo "PASS $step\n";
}

$temp = sys_get_temp_dir() . '/loglens-' . bin2hex(random_bytes(12));
mkdir($temp, 0700);
try {
    define('APP_ADDONS_DIR', $temp . '/storage/addons');
    $dir = APP_ADDONS_DIR . '/loglens';
    mkdir($temp . '/storage/logs', 0700, true);
    mkdir($temp . '/storage/config', 0700);
    $loader = require $argv[2];
    // Isolate rate limit and logger writes. Never load a live panel .env.
    foreach (['App.php', 'Helpers/RateLimitConfig.php', 'Logger/LoggerFactory.php'] as $file) {
        $path = "$temp/app/$file";
        if (!is_dir(dirname($path))) {
            mkdir(dirname($path), 0700, true);
        }
        copy($argv[1] . "/backend/app/$file", $path);
    }
    $loader->addPsr4('App\\', [$temp . '/app', $argv[1] . '/backend/app'], true);
    $loader->addPsr4('App\\Addons\\', APP_ADDONS_DIR, true);
    $reflection = new ReflectionClass(App::class);
    $reflection->getProperty('instance')->setValue(null, $reflection->newInstanceWithoutConstructor());
    $db = new PDO('sqlite::memory:');
    $db->exec('CREATE TABLE featherpanel_addons_settings (
        id INTEGER PRIMARY KEY, identifier TEXT, key TEXT, value TEXT, locked TEXT, deleted TEXT, date TEXT
    )');
    (new ReflectionProperty(Database::class, 'sharedPdo'))->setValue(null, $db);
    checkPanel(AddonPackageHelper::extract($argv[3], $dir, 'nonempty-test-value'), 'FPA extraction');
    $result = PluginEntryValidator::validatePackage($dir, 'loglens');
    checkPanel($result['valid'], 'entry validation ' . implode(', ', $result['errors']));
    $sidebar = json_decode(file_get_contents("$dir/Frontend/sidebar.json"), true, 16, JSON_THROW_ON_ERROR);
    $component = $sidebar['server']['/loglens']['component'];
    checkPanel(is_file("$dir/Frontend/Components$component"), 'server component');
    $language = $sidebar['client']['/language'];
    checkPanel($language['group'] === 'account' && $language['redirect'] === '/preferences?section=language', 'account language shortcut');
    LogLens::pluginInstall();
    checkPanel(PluginSettings::getSetting('loglens', 'custom_rules') === '[]', 'install hook');
    $rules = '[{"name":"Network","severity":"error","pattern":"no route","cause":"Offline","solution":"Check LAN"}]';
    PluginSettings::setSetting('loglens', 'custom_rules', $rules);
    LogLens::pluginUpdate('0.0.1', '0.1.0');
    checkPanel(PluginSettings::getSetting('loglens', 'custom_rules') === $rules, 'update preserves settings');
    $routes = new RouteCollection();
    (require "$dir/Routes/loglens.php")($routes);
    $route = $routes->get('loglens-server-rules');
    checkPanel(
        $route->getDefault('_subuser_permission') === 'file.read-content'
        && in_array(\App\Middleware\ServerMiddleware::class, $route->getDefault('_middleware'), true)
        && $route->getMethods() === ['GET'],
        'route permission metadata'
    );
    $controller = $route->getDefault('_controller');
    $request = new Request();
    checkPanel($controller($request)->getStatusCode() === 401, 'missing user');
    $request->attributes->set('user', ['id' => 42]);
    $response = $controller($request);
    $data = json_decode($response->getContent(), true, 16, JSON_THROW_ON_ERROR)['data'];
    checkPanel($data['userId'] === '42' && $data['rules'][0]['pattern'] === 'no route', 'rule retrieval');
    $alert = $routes->get('loglens-owner-alert');
    checkPanel($alert->getMethods() === ['POST'] && $alert->getDefault('_subuser_permission') === 'websocket.connect', 'alert ACL');
    $notify = $alert->getDefault('_controller');
    checkPanel($notify($request)->getStatusCode() === 403, 'non-owner alert blocked');
    $request->attributes->set('resolved_server', ['owner_id' => 42, 'uuidShort' => 'abc12345']);
    checkPanel($notify($request)->getStatusCode() === 403, 'cross-site alert blocked');
    $request->headers->set('Sec-Fetch-Site', 'same-origin');
    $request->headers->set('X-Requested-With', 'XMLHttpRequest');
    $request->query->set('kind', 'new');
    checkPanel($notify($request)->getStatusCode() === 503, 'no webhook configured');
    PluginSettings::setSetting('loglens', 'custom_rules', '{');
    checkPanel($controller($request)->getStatusCode() === 422, 'invalid configuration');
    LogLens::pluginUninstall();
    checkPanel(PluginSettings::getSetting('loglens', 'custom_rules') === '{', 'non-destructive uninstall hook');
} finally {
    $iterator = new RecursiveDirectoryIterator($temp, FilesystemIterator::SKIP_DOTS);
    foreach (new RecursiveIteratorIterator($iterator, RecursiveIteratorIterator::CHILD_FIRST) as $entry) {
        $entry->isDir() && !$entry->isLink() ? rmdir($entry->getPathname()) : unlink($entry->getPathname());
    }
    rmdir($temp);
}
