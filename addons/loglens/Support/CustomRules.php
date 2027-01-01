<?php

declare(strict_types=1);

namespace App\Addons\loglens\Support;

use InvalidArgumentException;

final class CustomRules
{
    private const PLATFORMS = [
        'Minecraft Vanilla', 'Paper', 'Spigot', 'Purpur', 'Forge',
        'Fabric', 'NeoForge', 'Velocity', 'BungeeCord', 'Waterfall',
    ];

    /** @return list<array<string,string|list<string>>> */
    public static function parse(string $json): array
    {
        if (strlen($json) > 16384) {
            throw new InvalidArgumentException('Limit configuration to 16 KiB.');
        }
        if (trim($json) === '') {
            return [];
        }
        $items = json_decode($json, false, 4);
        if (!is_array($items) || count($items) > 20) {
            throw new InvalidArgumentException('Expected an array of up to 20 objects.');
        }
        $rules = [];
        foreach ($items as $item) {
            if (!$item instanceof \stdClass) {
                throw new InvalidArgumentException('Expected a rule object.');
            }
            $rule = [];
            foreach (['name' => 80, 'pattern' => 100, 'severity' => 11, 'cause' => 256, 'solution' => 512] as $key => $max) {
                $value = $item->$key ?? null;
                if (
                    !is_string($value) || trim($value) === '' || strlen($value) > $max
                    || preg_match('/[\x00-\x1f\x7f<>]/', $value)
                ) {
                    throw new InvalidArgumentException('Invalid field: ' . $key);
                }
                $rule[$key] = trim($value);
            }
            if (!in_array($rule['severity'], ['warning', 'error', 'critical', 'information'], true)) {
                throw new InvalidArgumentException('Invalid severity.');
            }
            if (strlen($rule['pattern']) < 4) {
                throw new InvalidArgumentException('Pattern must be at least four bytes.');
            }
            $id = 'local-' . substr(hash('sha256', strtolower($rule['pattern'])), 0, 20);
            if (isset($rules[$id])) {
                throw new InvalidArgumentException('Duplicate literal.');
            }
            $rules[$id] = $rule + [
                'id' => $id,
                'category' => 'Local',
                'description' => $rule['name'],
                'platforms' => self::PLATFORMS,
            ];
        }
        return array_values($rules);
    }
}
