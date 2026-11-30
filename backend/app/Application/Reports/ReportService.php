<?php

declare(strict_types=1);

namespace App\Application\Reports;

use App\Domain\Finance\Money\MoneyMath;
use App\Models\Category;
use App\Models\CreditCard;
use App\Models\CreditCardPayment;
use App\Models\CreditCardStatement;
use App\Models\InstallmentPayment;
use App\Models\InstallmentPlan;
use App\Models\InstallmentScheduleItem;
use App\Models\SavingsContribution;
use App\Models\SavingsGoal;
use App\Models\Transaction;
use Brick\Math\BigDecimal;
use DateTimeImmutable;
use Illuminate\Database\Eloquent\Builder;

/**
 * Report figures. Sums are done by PostgreSQL and returned as text; the few derived numbers
 * (net, percentages, running totals) use brick/math. Never a float.
 *
 * Basis: "spending" counts purchases on the day they are made (full price of an installment
 * purchase included); the cash-flow columns count money that really left an account.
 */
final class ReportService
{
    private const SUM_KEYS = [
        'income', 'spending', 'net', 'installment_interest', 'card_interest', 'savings_added',
        'cash_expense', 'card_payments', 'installment_payments', 'cash_out', 'cash_net',
    ];

    /** @return array<string, mixed> */
    public function build(ReportRange $range, DateTimeImmutable $today): array
    {
        $rows = $this->monthlyRows($range);
        $previous = $range->previous();
        $current = $this->totals($rows);
        $before = $this->totals($this->monthlyRows($previous));

        return [
            'range' => [
                'from' => $range->from,
                'to' => $range->to,
                'months' => $range->months(),
                'previous_from' => $previous->from,
                'previous_to' => $previous->to,
            ],
            'monthly' => ['rows' => $rows, 'totals' => $current],
            'categories' => $this->categories($range),
            'debt' => [
                'cards' => $this->cards(),
                'installments' => $this->installments(),
                'projection' => $this->projection($today),
            ],
            'savings' => $this->savings($range),
            'comparison' => [
                'current' => $this->pick($current),
                'previous' => $this->pick($before),
                'delta' => [
                    'income' => (string) MoneyMath::exact2($current['income'])->minus($before['income']),
                    'spending' => (string) MoneyMath::exact2($current['spending'])->minus($before['spending']),
                    'net' => (string) MoneyMath::exact2($current['net'])->minus($before['net']),
                ],
            ],
        ];
    }

    /** @param array<string, string> $totals @return array<string, string> */
    private function pick(array $totals): array
    {
        return ['income' => $totals['income'], 'spending' => $totals['spending'], 'net' => $totals['net']];
    }

    /** @return list<array<string, string>> */
    private function monthlyRows(ReportRange $range): array
    {
        $income = $this->byMonth(Transaction::query()->where('type', 'income'), 'txn_date', $range);
        $spend = $this->byMonth(Transaction::query()->whereIn('type', ['expense', 'card_purchase']), 'txn_date', $range);
        $refund = $this->byMonth(Transaction::query()->where('type', 'card_refund'), 'txn_date', $range);
        $cashExpense = $this->byMonth(Transaction::query()->where('type', 'expense')->whereNull('installment_plan_id'), 'txn_date', $range);
        $cardPay = $this->byMonth(CreditCardPayment::query(), 'payment_date', $range);
        $instPay = $this->byMonth(InstallmentPayment::query(), 'payment_date', $range);
        $instInterest = $this->byMonth(InstallmentScheduleItem::query()->where('status', 'paid'), 'paid_date', $range, 'interest_part');
        $cardInterest = $this->byMonth(CreditCardStatement::query(), 'statement_date', $range, 'interest_charged');
        $saved = $this->byMonth(SavingsContribution::query()->where('status', 'actual'), 'contribution_date', $range);

        $rows = [];
        foreach ($range->months() as $m) {
            $in = $this->val($income, $m);
            $spending = $this->val($spend, $m)->minus($this->val($refund, $m));
            $out = $this->val($cashExpense, $m)->plus($this->val($cardPay, $m))->plus($this->val($instPay, $m));

            $rows[] = [
                'month' => $m,
                'income' => (string) $in,
                'spending' => (string) $spending,
                'net' => (string) $in->minus($spending),
                'installment_interest' => (string) $this->val($instInterest, $m),
                'card_interest' => (string) $this->val($cardInterest, $m),
                'savings_added' => (string) $this->val($saved, $m),
                'cash_expense' => (string) $this->val($cashExpense, $m),
                'card_payments' => (string) $this->val($cardPay, $m),
                'installment_payments' => (string) $this->val($instPay, $m),
                'cash_out' => (string) $out,
                'cash_net' => (string) $in->minus($out),
            ];
        }

        return $rows;
    }

    /** @param list<array<string, string>> $rows @return array<string, string> */
    private function totals(array $rows): array
    {
        $totals = [];
        foreach (self::SUM_KEYS as $key) {
            $sum = BigDecimal::of('0.00');
            foreach ($rows as $row) {
                $sum = $sum->plus($row[$key]);
            }
            $totals[$key] = (string) $sum;
        }

        return $totals;
    }

    /** @return array<string, string> month => sum (text) */
    private function byMonth(Builder $query, string $dateColumn, ReportRange $range, string $sumColumn = 'amount'): array
    {
        return $query->toBase()
            ->whereBetween($dateColumn, [$range->start(), $range->end()])
            ->selectRaw("to_char({$dateColumn}, 'YYYY-MM') AS m, COALESCE(SUM({$sumColumn}), 0)::text AS total")
            ->groupByRaw("to_char({$dateColumn}, 'YYYY-MM')")
            ->pluck('total', 'm')
            ->all();
    }

    /** @param array<string, string> $map */
    private function val(array $map, string $month): BigDecimal
    {
        return MoneyMath::exact2($map[$month] ?? '0');
    }

    /** @return array<string, mixed> */
    private function categories(ReportRange $range): array
    {
        $rows = Transaction::query()->toBase()
            ->whereIn('type', ['expense', 'card_purchase', 'card_refund'])
            ->whereBetween('txn_date', [$range->start(), $range->end()])
            ->selectRaw("category_id, COALESCE(SUM(CASE WHEN type = 'card_refund' THEN -amount ELSE amount END), 0)::text AS total")
            ->groupBy('category_id')
            ->get();

        $names = Category::withTrashed()->pluck('name', 'id');
        $total = BigDecimal::of('0.00');
        $items = [];
        foreach ($rows as $row) {
            $amount = MoneyMath::exact2((string) $row->total);
            $total = $total->plus($amount);
            $items[] = [
                'category_id' => $row->category_id,
                'name' => $row->category_id === null ? 'ไม่ระบุหมวดหมู่' : ($names[$row->category_id] ?? 'หมวดที่ถูกลบ'),
                'amount' => $amount,
            ];
        }
        usort($items, static fn (array $a, array $b): int => $b['amount']->compareTo($a['amount']));

        return [
            'total' => (string) $total,
            'items' => array_map(static fn (array $i): array => [
                'category_id' => $i['category_id'],
                'name' => $i['name'],
                'amount' => (string) $i['amount'],
                'percent' => $total->isPositive()
                    ? (string) MoneyMath::round2(MoneyMath::div($i['amount']->multipliedBy(100), $total))
                    : null,
            ], $items),
        ];
    }

    /** @return list<array<string, mixed>> */
    private function cards(): array
    {
        $zero = BigDecimal::of('0.00');
        $out = [];

        foreach (CreditCard::query()->where('status', 'active')->orderBy('name')->get() as $card) {
            $latest = CreditCardStatement::query()->where('credit_card_id', $card->id)->orderByDesc('statement_date')->first();
            $owed = $latest === null
                ? $zero
                : MoneyMath::exact2((string) $latest->statement_amount)->minus(MoneyMath::exact2((string) $latest->paid_amount));
            $owed = $owed->isNegative() ? $zero : $owed;
            $limit = MoneyMath::exact2((string) $card->credit_limit);

            $out[] = [
                'id' => $card->id,
                'name' => $card->name,
                'bank' => $card->bank,
                'credit_limit' => (string) $limit,
                'total_owed' => (string) $owed,
                'utilization_percent' => $limit->isPositive()
                    ? (string) MoneyMath::round2(MoneyMath::div($owed->multipliedBy(100), $limit))
                    : null,
            ];
        }

        return $out;
    }

    /** @return array<string, mixed> */
    private function installments(): array
    {
        $zero = BigDecimal::of('0.00');
        $plans = InstallmentPlan::query()->whereIn('status', ['active', 'completed', 'closed_early'])->orderBy('name')->get();
        $ids = $plans->pluck('id')->all();
        $sums = [];
        $discounts = [];

        if ($ids !== []) {
            $rows = InstallmentScheduleItem::query()->toBase()
                ->whereIn('plan_id', $ids)->whereIn('status', ['pending', 'paid'])
                ->selectRaw('plan_id, status, SUM(principal_part)::text AS p, SUM(interest_part)::text AS i, SUM(fee_part)::text AS f, COUNT(*) FILTER (WHERE installment_no >= 1) AS cnt')
                ->groupBy('plan_id', 'status')->get();
            foreach ($rows as $row) {
                $sums[$row->plan_id][$row->status] = $row;
            }
            $discounts = InstallmentPayment::query()->toBase()
                ->whereIn('plan_id', $ids)
                ->selectRaw('plan_id, COALESCE(SUM(interest_discount), 0)::text AS d')
                ->groupBy('plan_id')->pluck('d', 'plan_id')->all();
        }

        $totalPrincipal = $totalInterest = $totalFees = $totalPaidInterest = $zero;
        $items = [];

        foreach ($plans as $plan) {
            $pending = $sums[$plan->id]['pending'] ?? null;
            $paid = $sums[$plan->id]['paid'] ?? null;
            $remainingPrincipal = MoneyMath::exact2((string) ($pending->p ?? '0'));
            $remainingInterest = MoneyMath::exact2((string) ($pending->i ?? '0'));
            $remainingFees = MoneyMath::exact2((string) ($pending->f ?? '0'));
            $paidInterest = MoneyMath::exact2((string) ($paid->i ?? '0'))->minus(MoneyMath::exact2((string) ($discounts[$plan->id] ?? '0')));

            $totalPrincipal = $totalPrincipal->plus($remainingPrincipal);
            $totalInterest = $totalInterest->plus($remainingInterest);
            $totalFees = $totalFees->plus($remainingFees);
            $totalPaidInterest = $totalPaidInterest->plus($paidInterest);

            $items[] = [
                'id' => $plan->id,
                'name' => $plan->name,
                'status' => $plan->status,
                'remaining_installments' => (int) ($pending->cnt ?? 0),
                'paid_installments' => (int) ($paid->cnt ?? 0),
                'remaining_principal' => (string) $remainingPrincipal,
                'remaining_interest' => (string) $remainingInterest,
                'remaining_fees' => (string) $remainingFees,
                'interest_paid' => (string) $paidInterest,
            ];
        }

        return [
            'remaining_principal' => (string) $totalPrincipal,
            'remaining_interest' => (string) $totalInterest,
            'remaining_fees' => (string) $totalFees,
            'interest_paid' => (string) $totalPaidInterest,
            'plans' => $items,
        ];
    }

    /**
     * Principal still owed at the end of each of the next 24 months (pending rows of active plans).
     * A row that is already overdue counts in the current month.
     *
     * @return list<array{month: string, remaining_principal: string}>
     */
    private function projection(DateTimeImmutable $today): array
    {
        $zero = BigDecimal::of('0.00');
        $current = $today->format('Y-m');
        $activeIds = InstallmentPlan::query()->where('status', 'active')->pluck('id')->all();

        $keys = [];
        for ($i = 0; $i < 24; $i++) {
            $keys[] = ReportRange::shift($current, $i);
        }
        $dueIn = array_fill_keys($keys, $zero);
        $total = $zero;

        if ($activeIds !== []) {
            $pending = InstallmentScheduleItem::query()->toBase()
                ->whereIn('plan_id', $activeIds)->where('status', 'pending')
                ->get(['due_date', 'principal_part']);

            foreach ($pending as $row) {
                $principal = MoneyMath::exact2((string) $row->principal_part);
                $total = $total->plus($principal);
                $dueMonth = substr((string) $row->due_date, 0, 7);
                $key = $dueMonth < $current ? $current : $dueMonth;
                if (isset($dueIn[$key])) {
                    $dueIn[$key] = $dueIn[$key]->plus($principal);
                }
            }
        }

        $projection = [];
        $remaining = $total;
        foreach ($keys as $key) {
            $remaining = $remaining->minus($dueIn[$key]);
            $projection[] = ['month' => $key, 'remaining_principal' => (string) $remaining];
        }

        return $projection;
    }

    /** @return array<string, mixed> */
    private function savings(ReportRange $range): array
    {
        $saved = SavingsContribution::query()->toBase()->where('status', 'actual')
            ->selectRaw('goal_id, COALESCE(SUM(amount), 0)::text AS s')->groupBy('goal_id')->pluck('s', 'goal_id')->all();

        $goals = [];
        foreach (SavingsGoal::query()->orderBy('name')->get() as $goal) {
            $amount = MoneyMath::exact2((string) ($saved[$goal->id] ?? '0'));
            $target = MoneyMath::exact2((string) $goal->target_amount);
            $percent = $target->isPositive() ? MoneyMath::round2(MoneyMath::div($amount->multipliedBy(100), $target)) : BigDecimal::of('0.00');

            $goals[] = [
                'id' => $goal->id,
                'name' => $goal->name,
                'target_amount' => (string) $target,
                'saved_amount' => (string) $amount,
                'percent' => (string) ($percent->isGreaterThan(100) ? BigDecimal::of('100.00') : $percent),
            ];
        }

        $before = MoneyMath::exact2((string) SavingsContribution::query()->toBase()
            ->where('status', 'actual')->where('contribution_date', '<', $range->start())
            ->selectRaw('COALESCE(SUM(amount), 0)::text AS s')->value('s'));
        $added = $this->byMonth(SavingsContribution::query()->where('status', 'actual'), 'contribution_date', $range);

        $monthly = [];
        $cumulative = $before;
        foreach ($range->months() as $m) {
            $amount = $this->val($added, $m);
            $cumulative = $cumulative->plus($amount);
            $monthly[] = ['month' => $m, 'added' => (string) $amount, 'cumulative' => (string) $cumulative];
        }

        return ['goals' => $goals, 'monthly' => $monthly];
    }
}