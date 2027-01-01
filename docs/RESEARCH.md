# FeatherPanel integration review

Reviewed 2027-01-01. The [latest stable release](https://github.com/MythicalLTD/FeatherPanel/releases/tag/v1.6.0) returned by GitHub was v1.6.0, published 2026-12-17. All paths below refer to [a9093fb](https://github.com/MythicalLTD/FeatherPanel/tree/a9093fbdd5e1fbdf3848eec14bbe2d55c18c25a7). The [API index](https://www.featherpanel.com/docs/api/reference/) was generated from a newer revision (fc9e16e), so the tag takes precedence. This is source verification, not certification on a running panel.

## Host contract

- [Plugin layout](https://www.featherpanel.com/docs/plugins/) and [quick start](https://www.featherpanel.com/docs/plugins/quick-start/) agree with [official demos](https://github.com/MythicalLTD/FeatherPanel/tree/v1.6.0/deploy/demo/example-plugins). Use one lowercase folder matching the identifier, a root conf.yml, v2 target and an AppPlugin entry class under App\Addons. DemoTools advertises PHP 8.3, but backend/composer.json requires ^8.5. Target PHP 8.5.
- [Frontend guide](https://www.featherpanel.com/docs/plugins/frontend/) and [SDK types](https://github.com/MythicalLTD/FeatherPanel/blob/v1.6.0/backend/app/Plugins/Sdk/featherpanel-plugin.d.ts) distinguish the parent Power SDK from the iframe helper. A server sidebar page can ship a static bundle in Frontend/Components. The host script /components/_sdk/featherpanel-plugin.js exposes FeatherPanelPlugin.context(), getTheme(), onThemeChange(), ready(), toast and confirm. The [host page](https://github.com/MythicalLTD/FeatherPanel/blob/v1.6.0/frontendv2/src/components/dashboard/PluginPage.tsx) sets serverUuid and __theme query parameters and posts featherpanel-theme messages to the same origin. Check both origin and sender. Treat context IDs as hints. Visibility and spell restrictions do not authorize a read.
- [Plugin runtime](https://github.com/MythicalLTD/FeatherPanel/tree/v1.6.0/backend/app/Plugins) defines processEvents, pluginInstall and pluginUninstall. PluginEvents::on registers listeners. ConsoleEvent covers commands, system info and console errors, with no guaranteed per-line console feed. No event subscription is needed for read-only file diagnostics. An update can invoke pluginUpdate with old and new versions.
- [Packaging](https://www.featherpanel.com/docs/plugins/packaging-and-publishing/) and [upload controller](https://github.com/MythicalLTD/FeatherPanel/blob/v1.6.0/backend/app/Controllers/Admin/PluginsController.php) require a .fpa suffix. The version may be included in the filename. AddonPackageHelper validates ZIP paths, symlinks, entry count and expansion limits. CloudPluginsController::performAddonInstall reads conf.yml directly at archive root, stages the tree, handles Storage on update and applies missing defaults. Test upgrades separately from first install. Publishing a listing is managed outside the panel by FeatherCloud.
- [Database migrations](https://github.com/MythicalLTD/FeatherPanel/tree/v1.6.0/backend/storage/migrations) define featherpanel_addons, featherpanel_addons_settings and featherpanel_installed_plugins (unique identifier, version and install/uninstall times). Servers have distinct unique uuid and uuidShort. PluginSettings::getSetting and applyDefaults avoid direct database access. No log table is necessary. A future plugin needing tables should use PluginMigrations, declare its own tables for cleanup and test upgrades against retained data.

## Access and data flow

Use [session API](https://www.featherpanel.com/docs/api/) calls relative to the panel origin. [App::registerServerRoute](https://github.com/MythicalLTD/FeatherPanel/blob/v1.6.0/backend/app/App.php#L615) adds AuthMiddleware and ServerMiddleware and accepts a ninth subuser permission parameter. LogLens adds its own GET /api/user/servers/{uuidShort}/loglens/rules using file.read-content, a rate limit and ApiResponse::success/error. It is not a native route. The host [admin routes](https://github.com/MythicalLTD/FeatherPanel/blob/v1.6.0/backend/app/routes/admin/plugins.php) distinguish admin.plugins.view from admin.plugins.manage for settings changes. Global rules are visible to eligible users and must never contain credentials.

Native GET paths below follow /api/user/servers/{uuidShort}. See [routes](https://github.com/MythicalLTD/FeatherPanel/tree/v1.6.0/backend/app/routes/user/server), [file controller](https://github.com/MythicalLTD/FeatherPanel/blob/v1.6.0/backend/app/Controllers/User/Server/Files/ServerFilesController.php) and [log controller](https://github.com/MythicalLTD/FeatherPanel/blob/v1.6.0/backend/app/Controllers/User/Server/Logs/ServerLogsController.php).

| Path | Permission | Contract and limits |
| --- | --- | --- |
| /files?path=… | file.read | Wings listDirectory, normalized data.contents with limited, limit and total. Default listing limit of 60 requests/minute. |
| /file?path=… | file.read-content | Wings getFileContentsRaw, raw body, file_viewed activity. Host buffers the file. Check size before retrieval and cap reads. A changing file can outgrow its listing. |
| /logs | activity.read | Wings getServerLogs snapshot in data.response. Default 30 requests/minute, operator configurable. Repeated snapshots may overlap or miss messages. |

Keep Wings credentials on the panel. Never call log upload routes. Avoid downloading an arbitrary path supplied in a query parameter. A local file stream can avoid the panel buffer entirely. A genuine push integration would need separate websocket.connect checks and a tested reconnect and deduplication strategy. The iframe SDK does not expose a typed console stream.

## Existing work and priorities

- Native crash.php already has crash records, dismissal and automatic restart controls. Minecraft crash-report files are a separate source of evidence. Focus on repeated signatures, line context, offline diagnosis and private export. Native resource-history, players, schedules, lifecycle-hooks, backups, power and private-networks routes warrant a gap review before developing later modules. Review [spell versioning and rollback](https://featherpanel.com/features/) before designing templates.
- [Marketplace listings](https://market.mythicalsystems.org/) include ConsolePrivacy by Lukasbeppi's Team (visual IP obscuring), Minecraft Utils and DiscordPlus. Export redaction must actually remove values. Review account linking overlap before DiscordBridge. This sample does not establish that no competing analyzer exists.
- Open issues [#600](https://github.com/MythicalLTD/FeatherPanel/issues/600), [#599](https://github.com/MythicalLTD/FeatherPanel/issues/599) and [#598](https://github.com/MythicalLTD/FeatherPanel/issues/598) report restart problems, tablet editing and mobile archive extraction respectively. Test diagnosis without power actions, touch-friendly paste and direct .txt/.log selection. These reports do not establish crash causes.
- The [suggestions board](https://www.mythicalsystems.org/suggestions/featherpanel) showed pending server queue, dedicated server and resource reduction requests. Benchmark bounded scans on modest machines before adding continuous monitoring. Historical [IP visibility request #366](https://github.com/MythicalLTD/FeatherPanel/issues/366) supports privacy review. None of these is a direct endorsement of LogLens.

## Isolated verification lab

The [upstream stack](https://github.com/MythicalLTD/FeatherPanel/blob/v1.6.0/docker-compose.yml) uses fixed container names. Here the Compose project is derived from random lab credentials stored with restrictive permissions under XDG_STATE_HOME (default ~/.local/state) per checkout. Do not copy production settings or pair production nodes. The panel images are pinned to GHCR v1.6.0 manifest digests. The lab includes only the panel, MariaDB and Redis for plugin testing. It omits the updater, MCP, asynchronous runner and node. It has no host filesystem binds or Docker socket.

On Ubuntu with Docker Compose v2, OpenSSL and Bash, run from the repository root:

```sh
scripts/dev.sh config
scripts/dev.sh up
scripts/dev.sh ps
# After testing
scripts/dev.sh stop
```

Open http://127.0.0.1:14831 and complete initial panel setup with disposable credentials. For a remote lab use SSH local forwarding. If occupied, prefix up with FS_PANEL_PORT=14832. Only loopback is published. Stop retains volumes. Protect the lab state file and Docker logs like credentials. Moving the checkout creates a new lab identity.

Before publication, install the package in Admin → Plugins, check menu visibility and theme switching, and pair a disposable FeatherWings node with synthetic fixtures. Compare owner, unrelated account, and subuser with each permission individually revoked. Verify malformed rules, node outage, oversized input, repeated snapshots, history isolation, redaction and mobile export. Upgrade with custom settings present, verify persistence, uninstall, check route and asset removal and reinstall. Save panel version and results without real logs. Compose configuration validation alone cannot establish these outcomes.

## Implemented live contract

[Core routes](https://github.com/MythicalLTD/FeatherPanel/blob/v1.6.0/backend/app/routes/user/server/core.php) and ServerUserController::generateServerJwt require websocket.connect for subusers. The [native client](https://github.com/MythicalLTD/FeatherPanel/blob/v1.6.0/frontendv2/src/hooks/useWingsWebSocket.ts) posts to /api/user/servers/{uuidShort}/jwt, reads data.token and data.connection_string, sends auth with a single token argument and receives console output in args[0]. LogLens uses this opt-in session flow over WSS only. Node daemon credentials stay on the panel. Token expiry ends the view. A new connection starts a fresh window. Validate this behavior with a paired node.

## Additional target
Reviewed [v1.5.7](https://github.com/MythicalLTD/FeatherPanel/tree/a29457b1c58ea4eb99912090e24153c99f382345). The host requires PHP 8.5. The same file permissions, query parameters, JWT route and iframe contract are present. Access follows each host version's native file policy. Test each exact tag separately.
