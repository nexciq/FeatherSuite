<?php

declare(strict_types=1);

namespace App\Addons\loglens;

use App\Plugins\AppPlugin;
use App\Plugins\PluginEvents;
use App\Plugins\PluginSettings;

final class LogLens implements AppPlugin
{
    // Required by AppPlugin. The read-only integration does not subscribe to events.
    public static function processEvents(PluginEvents $event): void
    {
    }

    public static function pluginInstall(): void
    {
        PluginSettings::applyDefaults('loglens');
    }

    public static function pluginUpdate(?string $oldVersion, ?string $newVersion): void
    {
        PluginSettings::applyDefaults('loglens');
    }

    public static function pluginUninstall(): void
    {
        // Preserve administrator rules for reinstall. Panel clean uninstall owns erasure.
    }
}
