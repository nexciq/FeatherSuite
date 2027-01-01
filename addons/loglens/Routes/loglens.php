<?php

declare(strict_types=1);

use App\Addons\loglens\Support\CustomRules;
use App\App;
use App\Addons\loglens\Support\Discord;
use App\Helpers\ApiResponse;
use App\Plugins\PluginSettings;
use App\SubuserPermissions;
use RateLimit\Rate;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Routing\RouteCollection;

return static function (RouteCollection $routes): void {
    App::getInstance(true)->registerServerRoute(
        $routes,
        'loglens-server-rules',
        '/api/user/servers/{uuidShort}/loglens/rules',
        static function (Request $request): Response {
            $id = (int) ($request->attributes->get('user')['id'] ?? 0);
            if ($id < 1) {
                return ApiResponse::error('Authentication required', 'NOT_AUTHENTICATED', 401);
            }
            try {
                $rules = CustomRules::parse(PluginSettings::getSetting('loglens', 'custom_rules') ?? '[]');
            } catch (InvalidArgumentException $exception) {
                return ApiResponse::error('Invalid diagnostic rule configuration', 'LOGLENS_RULES_INVALID', 422);
            } catch (Throwable $exception) {
                return ApiResponse::error('Rules unavailable', 'LOGLENS_RULES_UNAVAILABLE', 503);
            }
            $owner = (int) ($request->attributes->get('resolved_server')['owner_id'] ?? 0);
            $enabled = $owner === $id && Discord::valid(PluginSettings::getSetting('loglens', 'discord_hook') ?? '');
            $response = ApiResponse::success(['rules' => $rules, 'userId' => (string) $id, 'alerts' => $enabled]);
            $response->headers->set('Cache-Control', 'private, no-store');
            return $response;
        },
        'uuidShort',
        ['GET'],
        Rate::perMinute(20),
        'loglens',
        SubuserPermissions::FILE_READ_CONTENT
    );

    App::getInstance(true)->registerServerRoute(
        $routes,
        'loglens-owner-alert',
        '/api/user/servers/{uuidShort}/loglens/alert',
        static function (Request $request): Response {
            $id = (int) ($request->attributes->get('user')['id'] ?? 0);
            $server = $request->attributes->get('resolved_server');
            if ($id < 1 || $id !== (int) ($server['owner_id'] ?? 0)
                || $request->headers->get('Sec-Fetch-Site') !== 'same-origin'
                || $request->headers->get('X-Requested-With') !== 'XMLHttpRequest') {
                return ApiResponse::error('Owner access required', 'DENIED', 403);
            }
            try {
                $kind = $request->query->getString('kind');
                $short = (string) $server['uuidShort'];
                $payload = Discord::payload($short, $kind);
                $hook = PluginSettings::getSetting('loglens', 'discord_hook') ?? '';
                if (Discord::send($hook, $payload)) {
                    error_log("LogLens alert $kind for $short by user $id");
                    return ApiResponse::success(['sent' => true]);
                }
            } catch (InvalidArgumentException $exception) {
                return ApiResponse::error('Invalid alert', 'LOGLENS_ALERT', 422);
            } catch (Throwable $exception) {
                // Transport details may contain the secret.
            }
            return ApiResponse::error('Delivery unavailable', 'LOGLENS_DELIVERY', 503);
        },
        'uuidShort',
        ['POST'],
        Rate::perMinute(1),
        'loglens-alert',
        SubuserPermissions::WEBSOCKET_CONNECT
    );
};
