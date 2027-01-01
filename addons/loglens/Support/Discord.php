<?php

declare(strict_types=1);

namespace App\Addons\loglens\Support;

final class Discord
{
    public static function valid(string $url): bool
    {
        return preg_match('~\Ahttps://discord\.com/api/webhooks/[0-9]{15,22}/[A-Za-z0-9_-]{32,160}\z~', $url) === 1;
    }

    public static function payload(string $server, string $kind): string
    {
        if (!preg_match('/\A[a-z0-9-]{1,64}\z/i', $server)
            || !in_array($kind, ['spike', 'loop', 'new'], true)) {
            throw new \InvalidArgumentException('Invalid alert');
        }
        return json_encode([
            'content' => "LogLens · $server · " . match ($kind) {
                'loop' => 'Possible crash loop',
                'spike' => 'Error rate spike',
                'new' => 'New error signature',
            },
            'allowed_mentions' => ['parse' => []],
        ], JSON_THROW_ON_ERROR);
    }

    public static function send(string $url, string $payload): bool
    {
        if (!self::valid($url)) {
            return false;
        }
        $curl = curl_init($url);
        if (!$curl) {
            return false;
        }
        curl_setopt_array($curl, [
            CURLOPT_PROTOCOLS => CURLPROTO_HTTPS,
            CURLOPT_FOLLOWLOCATION => false,
            CURLOPT_POST => true,
            CURLOPT_HTTPHEADER => ['Content-Type: application/json'],
            CURLOPT_POSTFIELDS => $payload,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_CONNECTTIMEOUT => 2,
            CURLOPT_TIMEOUT => 4,
        ]);
        return curl_exec($curl) !== false && curl_getinfo($curl, CURLINFO_RESPONSE_CODE) === 204;
    }
}
