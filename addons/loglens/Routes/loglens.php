<?php

declare(strict_types=1);

use App\Addons\loglens\Support\CustomRules;
use App\App;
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
            $response = ApiResponse::success(['rules' => $rules, 'userId' => (string) $id]);
            $response->headers->set('Cache-Control', 'private, no-store');
            return $response;
        },
        'uuidShort',
        ['GET'],
        Rate::perMinute(20),
        'loglens',
        SubuserPermissions::FILE_READ_CONTENT
    );
};
