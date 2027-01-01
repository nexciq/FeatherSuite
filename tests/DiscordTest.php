<?php

declare(strict_types=1);

use App\Addons\loglens\Support\Discord;
use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/../addons/loglens/Support/Discord.php';

final class DiscordTest extends TestCase
{
    public function testDiscord(): void
    {
        $url = 'https://discord.com/api/webhooks/' . str_repeat('1', 18) . '/' . str_repeat('x', 64);
        self::assertTrue(Discord::valid($url));
        foreach (['?wait=true', '/..', '#foo', '@other.invalid', "\n"] as $suffix) {
            self::assertFalse(Discord::valid($url . $suffix));
        }
        self::assertFalse(Discord::valid(str_replace('discord.com', 'discord.com.other.invalid', $url)));
        self::assertStringContainsString('Error rate spike', Discord::payload('abc12345', 'spike'));
        $this->expectException(InvalidArgumentException::class);
        Discord::payload('abc12345', '@everyone');
    }
}
