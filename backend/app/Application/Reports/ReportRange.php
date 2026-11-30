<?php

declare(strict_types=1);

namespace App\Application\Reports;

use DateTimeImmutable;
use Illuminate\Validation\ValidationException;

/** A span of calendar months "YYYY-MM" .. "YYYY-MM" (inclusive), at most 36 months. */
final class ReportRange
{
    public const MAX_MONTHS = 36;

    private function __construct(public readonly string $from, public readonly string $to)
    {
    }

    public static function make(string $from, string $to): self
    {
        foreach (['from' => $from, 'to' => $to] as $field => $value) {
            if (! preg_match('/^\d{4}-(0[1-9]|1[0-2])$/', $value)) {
                throw ValidationException::withMessages([$field => ['รูปแบบเดือนต้องเป็น YYYY-MM']]);
            }
        }
        if ($from > $to) {
            throw ValidationException::withMessages(['to' => ['เดือนสิ้นสุดต้องไม่ก่อนเดือนเริ่มต้น']]);
        }

        $range = new self($from, $to);
        if (count($range->months()) > self::MAX_MONTHS) {
            throw ValidationException::withMessages(['to' => ['เลือกได้ไม่เกิน ' . self::MAX_MONTHS . ' เดือน']]);
        }

        return $range;
    }

    /** "2026-11" shifted by $n months (negative = earlier). */
    public static function shift(string $month, int $n): string
    {
        return self::key(self::index($month) + $n);
    }

    /** @return list<string> */
    public function months(): array
    {
        $months = [];
        for ($i = self::index($this->from); $i <= self::index($this->to); $i++) {
            $months[] = self::key($i);
        }

        return $months;
    }

    public function start(): string
    {
        return $this->from . '-01';
    }

    public function end(): string
    {
        return (new DateTimeImmutable($this->to . '-01'))->format('Y-m-t');
    }

    /** The range of the same length that ends the month before this one starts. */
    public function previous(): self
    {
        $length = count($this->months());
        $end = self::index($this->from) - 1;

        return new self(self::key($end - $length + 1), self::key($end));
    }

    private static function index(string $month): int
    {
        return ((int) substr($month, 0, 4)) * 12 + ((int) substr($month, 5, 2)) - 1;
    }

    private static function key(int $index): string
    {
        return sprintf('%04d-%02d', intdiv($index, 12), $index % 12 + 1);
    }
}