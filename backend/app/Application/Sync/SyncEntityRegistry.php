<?php

declare(strict_types=1);

namespace App\Application\Sync;

use App\Models\Account;
use App\Models\Budget;
use App\Models\Category;
use App\Models\CreditCard;
use App\Models\CreditCardPayment;
use App\Models\CreditCardStatement;
use App\Models\IncomeSource;
use App\Models\InstallmentPayment;
use App\Models\InstallmentPlan;
use App\Models\InstallmentScheduleItem;
use App\Models\PlannedItem;
use App\Models\RecurringExpense;
use App\Models\RecurringOverride;
use App\Models\SavingsContribution;
use App\Models\SavingsGoal;
use App\Models\Transaction;

/** Which entities a client may write while offline, and which it can pull. Entity name = table name. */
final class SyncEntityRegistry
{
    /** entity => actions accepted by POST /sync/push (everything else is online-only REST) */
    public const WRITABLE = [
        'transactions' => ['create', 'update', 'delete'],
        'credit_card_payments' => ['create', 'delete'],
        'savings_contributions' => ['create', 'delete'],
    ];

    /** entity => model, for GET /sync/pull */
    public const PULLABLE = [
        'accounts' => Account::class,
        'categories' => Category::class,
        'credit_cards' => CreditCard::class,
        'credit_card_statements' => CreditCardStatement::class,
        'credit_card_payments' => CreditCardPayment::class,
        'installment_plans' => InstallmentPlan::class,
        'installment_schedule_items' => InstallmentScheduleItem::class,
        'installment_payments' => InstallmentPayment::class,
        'income_sources' => IncomeSource::class,
        'recurring_expenses' => RecurringExpense::class,
        'recurring_overrides' => RecurringOverride::class,
        'planned_items' => PlannedItem::class,
        'transactions' => Transaction::class,
        'savings_goals' => SavingsGoal::class,
        'savings_contributions' => SavingsContribution::class,
        'budgets' => Budget::class,
    ];
}