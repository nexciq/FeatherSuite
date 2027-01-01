<?php

declare(strict_types=1);

use App\Addons\loglens\Support\CustomRules;
use PHPUnit\Framework\TestCase;
use PHPUnit\Framework\Attributes\DataProvider;

require_once __DIR__ . '/../addons/loglens/Support/CustomRules.php';

final class CustomRulesTest extends TestCase
{
    private const RULE = [
        'name' => 'Storage unavailable',
        'severity' => 'critical',
        'pattern' => 'cannot open file',
        'cause' => 'Wrong path',
        'solution' => 'Check server paths',
    ];

    public function testLiteralsArePreservedAndExtraFieldsIgnored(): void
    {
        $item = ['pattern' => '(a+)+$', 'id' => 'oom', 'html' => '<i>'] + self::RULE;
        $rules = CustomRules::parse(json_encode([$item], JSON_THROW_ON_ERROR));
        self::assertSame('(a+)+$', $rules[0]['pattern']);
        self::assertStringStartsWith('local-', $rules[0]['id']);
        self::assertArrayNotHasKey('html', $rules[0]);
        self::assertSame([], CustomRules::parse(''));
        self::assertSame([], CustomRules::parse('[]'));
    }

    public static function invalidRules(): iterable
    {
        yield ['{'];
        yield ['{}'];
        yield ['[null]'];
        yield [str_repeat(' ', 16385)];
        yield [json_encode(array_fill(0, 21, self::RULE))];
        yield [json_encode([self::RULE, ['pattern' => 'Cannot OPEN file'] + self::RULE])];
        foreach ([
            ['name' => []], ['severity' => 'unknown'], ['pattern' => 'abc'],
            ['pattern' => str_repeat('a', 101)], ['solution' => '<script>'], ['cause' => "a\nb"],
        ] as $override) {
            yield [json_encode([$override + self::RULE])];
        }
    }

    #[DataProvider('invalidRules')]
    public function testRejectsInvalidInput(string $json): void
    {
        $this->expectException(InvalidArgumentException::class);
        CustomRules::parse($json);
    }
}
