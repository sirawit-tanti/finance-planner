<?php

declare(strict_types=1);

namespace Tests\Unit\Finance;

use FilesystemIterator;
use PHPUnit\Framework\TestCase;
use RecursiveDirectoryIterator;
use RecursiveIteratorIterator;

/**
 * Architecture rule: money never touches floating point. Scans the real code (tokens, so comments and
 * strings are ignored) for float casts and for PHP's float maths helpers.
 */
class NoFloatMoneyTest extends TestCase
{
    private const BANNED_CALLS = ['floatval', 'doubleval', 'round', 'floor', 'ceil', 'number_format', 'is_float'];

    public function test_app_code_never_uses_floating_point(): void
    {
        $found = [];
        $root = dirname(__DIR__, 3) . '/app';
        $files = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($root, FilesystemIterator::SKIP_DOTS));

        foreach ($files as $file) {
            if ($file->getExtension() !== 'php') {
                continue;
            }
            foreach ($this->violations((string) file_get_contents($file->getPathname())) as [$line, $what]) {
                $found[] = substr($file->getPathname(), strlen($root) + 1) . ":{$line} uses {$what}";
            }
        }

        $this->assertSame([], $found, "Floating point found in money code:\n" . implode("\n", $found));
    }

    /** @return list<array{0: int, 1: string}> */
    private function violations(string $source): array
    {
        $tokens = array_values(array_filter(
            token_get_all($source),
            static fn ($t): bool => ! (is_array($t) && in_array($t[0], [T_WHITESPACE, T_COMMENT, T_DOC_COMMENT], true))
        ));
        $skipBefore = [T_OBJECT_OPERATOR, T_NULLSAFE_OBJECT_OPERATOR, T_DOUBLE_COLON, T_FUNCTION, T_NEW];
        $out = [];

        foreach ($tokens as $i => $token) {
            if (! is_array($token)) {
                continue;
            }
            if ($token[0] === T_DOUBLE_CAST) {
                $out[] = [$token[2], $token[1]];
                continue;
            }
            if (! in_array($token[0], [T_STRING, T_NAME_FULLY_QUALIFIED], true)) {
                continue;
            }

            $name = ltrim($token[1], '\\');
            $before = $tokens[$i - 1] ?? null;
            $after = $tokens[$i + 1] ?? null;
            $isCall = $after === '(';
            $isMember = is_array($before) && in_array($before[0], $skipBefore, true);

            if ($isCall && ! $isMember && in_array(strtolower($name), self::BANNED_CALLS, true)) {
                $out[] = [$token[2], "{$name}()"];
            }
        }

        return $out;
    }
}