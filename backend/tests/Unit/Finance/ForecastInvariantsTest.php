<?php

declare(strict_types=1);

namespace Tests\Unit\Finance;

use App\Domain\Finance\Forecast\CashEvent;
use App\Domain\Finance\Forecast\Direction;
use App\Domain\Finance\Forecast\EventKind;
use App\Domain\Finance\Forecast\ForecastEngine;
use App\Domain\Finance\Forecast\MonthForecast;
use App\Domain\Finance\Forecast\PeriodCalendar;
use Brick\Math\BigDecimal;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

class ForecastInvariantsTest extends TestCase
{
    /** @return iterable<string, array{0: int}> */
    public static function seeds(): iterable
    {
        foreach (range(1, 10) as $seed) {
            yield "seed {$seed}" => [$seed];
        }
    }

    /** @return list<CashEvent> */
    private function randomEvents(): array
    {
        $from = ForecastFixtures::d('2026-11-19');
        $events = [];
        for ($i = 0; $i < 250; $i++) {
            $cents = mt_rand(1, 500_000);
            $direction = [Direction::In, Direction::Out, Direction::Out, Direction::Reserve][mt_rand(0, 3)];
            $kind = match ($direction) {
                Direction::In => EventKind::IncomeRecurring,
                Direction::Out => EventKind::ExpenseRecurring,
                Direction::Reserve => EventKind::SavingsReserve,
            };
            $events[] = new CashEvent(
                $from->modify('-20 days')->modify('+' . mt_rand(0, 240) . ' days'),
                sprintf('%d.%02d', intdiv($cents, 100), $cents % 100),
                $direction,
                $kind,
                "e{$i}",
            );
        }

        return $events;
    }

    #[DataProvider('seeds')]
    public function test_balances_chain_from_month_to_month_and_match_an_independent_sum(int $seed): void
    {
        mt_srand($seed);
        $from = ForecastFixtures::d('2026-11-19');
        $events = $this->randomEvents();
        $openingCents = mt_rand(0, 5_000_000);
        $opening = sprintf('%d.%02d', intdiv($openingCents, 100), $openingCents % 100);
        $emergency = '3000.00';

        $result = (new ForecastEngine())->run($from, 6, new PeriodCalendar(mt_rand(1, 28)), $opening, $events, $emergency);
        $months = $result->months;
        $lastEnd = $months[count($months) - 1]->end->format('Y-m-d');

        // The expected answer, worked out separately from the engine.
        $closing = BigDecimal::of($opening);
        $reserved = BigDecimal::of('0.00');
        $inRange = 0;
        foreach ($events as $event) {
            $day = $event->date->format('Y-m-d');
            if ($day < $from->format('Y-m-d') || $day > $lastEnd) {
                continue;
            }
            $inRange++;
            match ($event->direction) {
                Direction::In => $closing = $closing->plus($event->amount),
                Direction::Out => $closing = $closing->minus($event->amount),
                Direction::Reserve => $reserved = $reserved->plus($event->amount),
            };
        }

        $this->assertSame((string) $closing, (string) $result->finalClosing());
        $this->assertSame((string) $reserved, (string) $months[count($months) - 1]->reservedCumulative);
        $this->assertSame($inRange, array_sum(array_map(fn (MonthForecast $m) => count($m->events), $months)));

        $previousReserved = BigDecimal::of('0.00');
        foreach ($months as $i => $month) {
            if ($i > 0) {
                $this->assertSame((string) $months[$i - 1]->closingCash, (string) $month->openingCash, "chain at {$month->key}");
            }
            $this->assertSame(
                (string) $month->openingCash->plus($month->totalIn)->minus($month->totalOut),
                (string) $month->closingCash,
                "closing of {$month->key}"
            );
            $this->assertTrue($month->minBalance->isLessThanOrEqualTo($month->openingCash));
            $this->assertTrue($month->minBalance->isLessThanOrEqualTo($month->closingCash));
            $this->assertTrue($month->reservedCumulative->isGreaterThanOrEqualTo($previousReserved));
            $this->assertSame(
                (string) $month->closingCash->minus($month->reservedCumulative)->minus($emergency),
                (string) $month->freeCash
            );
            $this->assertSame(
                match (true) {
                    $month->minBalance->isNegative() => MonthForecast::RISK_NEGATIVE,
                    $month->minBalance->isLessThan($emergency) => MonthForecast::RISK_LOW,
                    default => MonthForecast::RISK_OK,
                },
                $month->risk,
                "risk of {$month->key}"
            );
            $previousReserved = $month->reservedCumulative;
        }
    }

    #[DataProvider('seeds')]
    public function test_the_order_of_the_events_never_changes_the_answer(int $seed): void
    {
        mt_srand($seed);
        $from = ForecastFixtures::d('2026-11-19');
        $events = $this->randomEvents();
        $shuffled = $events;
        shuffle($shuffled);
        $calendar = new PeriodCalendar(1);

        $a = (new ForecastEngine())->run($from, 6, $calendar, '10000.00', $events, '3000.00');
        $b = (new ForecastEngine())->run($from, 6, $calendar, '10000.00', $shuffled, '3000.00');

        foreach ($a->months as $i => $month) {
            $this->assertSame((string) $month->closingCash, (string) $b->months[$i]->closingCash);
            $this->assertSame((string) $month->minBalance, (string) $b->months[$i]->minBalance);
            $this->assertSame($month->risk, $b->months[$i]->risk);
        }
    }
}