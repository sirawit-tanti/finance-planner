<?php

declare(strict_types=1);

namespace Tests\Unit\Finance;

use App\Domain\Finance\Installments\FeeMode;
use App\Domain\Finance\Installments\Frequency;
use App\Domain\Finance\Installments\InstallmentMethod;
use App\Domain\Finance\Installments\InstallmentTerms;
use App\Domain\Finance\Installments\PayoffCalculator;
use App\Domain\Finance\Installments\RateSolver;
use App\Domain\Finance\Installments\ScheduleBuilder;
use App\Domain\Finance\Money\MoneyMath;
use Brick\Math\BigDecimal;
use DateTimeImmutable;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

/**
 * Properties that must hold for EVERY installment plan, checked on 400 pseudo-random plans
 * (fixed seed, so a failure is reproducible: the case name shows its parameters).
 * A failure here is a real finding about an edge case, not a flaky test.
 */
class ScheduleInvariantsTest extends TestCase
{
    private const CASES = 400;

    /** @return iterable<string, array{0: InstallmentTerms}> */
    public static function randomTerms(): iterable
    {
        mt_srand(20261201);
        $methods = [InstallmentMethod::Zero, InstallmentMethod::Flat, InstallmentMethod::Reducing, InstallmentMethod::Effective];
        $frequencies = [Frequency::Monthly, Frequency::Biweekly, Frequency::Weekly, Frequency::Yearly];
        $starts = ['2026-01-31', '2026-11-19', '2027-01-30', '2028-02-29'];

        for ($i = 0; $i < self::CASES; $i++) {
            $method = $methods[mt_rand(0, 3)];
            $frequency = $frequencies[mt_rand(0, 3)];
            $termCount = mt_rand(1, match ($frequency) {
                Frequency::Yearly => 20,
                Frequency::Monthly => 120,
                default => 104,
            });

            $priceCents = mt_rand(100_000, 50_000_000);
            $price = sprintf('%d.%02d', intdiv($priceCents, 100), $priceCents % 100);

            $rate = '0';
            if ($method !== InstallmentMethod::Zero) {
                $rateHundredths = mt_rand(100, 3600);
                $rate = sprintf('%d.%02d', intdiv($rateHundredths, 100), $rateHundredths % 100);
            }

            $fee = '0';
            $feeMode = FeeMode::None;
            if (mt_rand(0, 1) === 1) {
                $feeCents = mt_rand(100, 500_000);
                $fee = sprintf('%d.%02d', intdiv($feeCents, 100), $feeCents % 100);
                $feeMode = mt_rand(0, 1) === 1 ? FeeMode::Upfront : FeeMode::Spread;
            }

            $start = new DateTimeImmutable($starts[mt_rand(0, 3)]);
            $firstDue = $start->modify('+' . mt_rand(0, 40) . ' days');

            yield sprintf('#%d %s %s n=%d fee=%s/%s', $i, $method->value, $frequency->value, $termCount, $fee, $feeMode->value) => [
                new InstallmentTerms($method, $price, $rate, $termCount, $frequency, $start, $firstDue, $fee, $feeMode),
            ];
        }
    }

    #[DataProvider('randomTerms')]
    public function test_every_schedule_is_consistent_and_ends_at_zero(InstallmentTerms $terms): void
    {
        $schedule = (new ScheduleBuilder())->build($terms);
        $items = $schedule->items;
        $n = $terms->termCount;
        $zero = BigDecimal::of('0.00');

        // Totals match the contract exactly.
        $this->assertSame((string) $terms->financedAmount, (string) $schedule->totalPrincipal());
        $this->assertSame((string) $terms->feeAmount, (string) $schedule->totalFees());
        $this->assertSame(
            (string) $terms->financedAmount->plus($schedule->totalInterest())->plus($terms->feeAmount),
            (string) $schedule->totalPayable()
        );
        $this->assertSame('0.00', (string) $items[count($items) - 1]->remainingPrincipalAfter);

        // Row shape: money has 2 decimals, nothing is negative, the row adds up, the balance falls by the principal.
        $balance = $terms->financedAmount;
        foreach ($items as $item) {
            foreach ([$item->principalPart, $item->interestPart, $item->feePart, $item->totalDue, $item->remainingPrincipalAfter] as $value) {
                $this->assertSame(2, $value->getScale());
                $this->assertTrue($value->isGreaterThanOrEqualTo($zero), "negative amount in row {$item->installmentNo}");
            }
            $this->assertTrue($item->totalDue->isEqualTo($item->principalPart->plus($item->interestPart)->plus($item->feePart)));
            $this->assertTrue($item->remainingPrincipalAfter->isEqualTo($balance->minus($item->principalPart)));
            $balance = $item->remainingPrincipalAfter;
        }

        // The right number of rows, with dates that only move forward.
        $regular = array_values(array_filter($items, fn ($i) => $i->installmentNo >= 1));
        $this->assertCount($n, $regular);
        $hasUpfront = $terms->feeMode === FeeMode::Upfront && $terms->feeAmount->isPositive();
        $this->assertCount($hasUpfront ? $n + 1 : $n, $items);
        for ($i = 1; $i < $n; $i++) {
            $this->assertGreaterThan(
                $regular[$i - 1]->dueDate->format('Y-m-d'),
                $regular[$i]->dueDate->format('Y-m-d'),
                'due dates must strictly increase'
            );
        }
    }

    #[DataProvider('randomTerms')]
    public function test_interest_follows_the_rule_of_its_method(InstallmentTerms $terms): void
    {
        $schedule = (new ScheduleBuilder())->build($terms);
        $regular = array_values(array_filter($schedule->items, fn ($i) => $i->installmentNo >= 1));
        $n = $terms->termCount;
        $perYear = $terms->frequency->periodsPerYear();

        if ($terms->method === InstallmentMethod::Zero) {
            $this->assertSame('0.00', (string) $schedule->totalInterest());

            return;
        }

        if ($terms->method === InstallmentMethod::Flat) {
            $expected = MoneyMath::round2(MoneyMath::div(
                $terms->financedAmount->multipliedBy($terms->annualRatePercent)->multipliedBy($n),
                100 * $perYear
            ));
            $this->assertSame((string) $expected, (string) $schedule->totalInterest());

            return;
        }

        // Reducing / Effective: interest of each row is round2(balance before the row x rate per period),
        // and every installment except the last one is the same level payment.
        $rate = $terms->method === InstallmentMethod::Effective
            ? RateSolver::periodicFromEffective($terms->annualRatePercent, $perYear)
            : MoneyMath::div(MoneyMath::percentToFraction($terms->annualRatePercent), $perYear);

        $balance = $terms->financedAmount;
        $payment = null;
        foreach ($regular as $index => $item) {
            $this->assertTrue(
                $item->interestPart->isEqualTo(MoneyMath::round2($balance->multipliedBy($rate))),
                "interest of installment {$item->installmentNo}"
            );
            if ($index < $n - 1) {
                $level = $item->principalPart->plus($item->interestPart);
                $payment ??= $level;
                $this->assertTrue($level->isEqualTo($payment), "level payment at installment {$item->installmentNo}");
            }
            $balance = $item->remainingPrincipalAfter;
        }
    }

    #[DataProvider('randomTerms')]
    public function test_the_payoff_quote_matches_what_is_left_on_the_schedule(InstallmentTerms $terms): void
    {
        $items = (new ScheduleBuilder())->build($terms)->items;
        $paid = intdiv(count($items), 2);
        $pending = array_slice($items, $paid);

        $quote = (new PayoffCalculator())->quote($pending);

        $totalDue = BigDecimal::of('0.00');
        foreach ($pending as $item) {
            $totalDue = $totalDue->plus($item->totalDue);
        }

        $this->assertSame((string) $totalDue, (string) $quote->scheduledRemaining);
        $this->assertSame(
            (string) $quote->scheduledRemaining,
            (string) $quote->remainingPrincipal->plus($quote->remainingInterest)->plus($quote->remainingFees)
        );
        $this->assertSame((string) $quote->scheduledRemaining, (string) $quote->payoffAmount); // no discount is ever assumed
        $this->assertSame(
            count(array_filter($pending, fn ($i) => $i->installmentNo >= 1)),
            $quote->remainingInstallments
        );
        if ($paid >= 1) {
            $this->assertSame((string) $items[$paid - 1]->remainingPrincipalAfter, (string) $quote->remainingPrincipal);
        }
    }
}