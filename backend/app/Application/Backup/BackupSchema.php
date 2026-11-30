<?php

declare(strict_types=1);

namespace App\Application\Backup;

/**
 * Columns that are backed up per table, in the order rows must be restored (parents first).
 * user_id, version, server_seq, created_at, updated_at and deleted_at are NOT part of a backup:
 * a restore sets them itself.
 */
final class BackupSchema
{
    public const TABLES = [
        'accounts' => ['id', 'name', 'type', 'opening_balance', 'opening_date', 'is_active'],
        'categories' => ['id', 'name', 'kind', 'is_default', 'sort_order', 'is_active'],
        'credit_cards' => ['id', 'name', 'bank', 'credit_limit', 'statement_day', 'due_day', 'pay_account_id', 'opening_balance', 'status'],
        'credit_card_statements' => ['id', 'credit_card_id', 'cycle_start', 'statement_date', 'due_date', 'purchases_total', 'installments_total', 'interest_charged', 'fees_charged', 'refunds_total', 'carried_over', 'statement_amount', 'min_payment', 'paid_amount', 'status'],
        'installment_plans' => ['id', 'name', 'note', 'interest_method', 'annual_rate_percent', 'price', 'down_payment', 'financed_amount', 'term_count', 'frequency', 'start_date', 'first_due_date', 'fee_amount', 'fee_mode', 'funding_type', 'credit_card_id', 'account_id', 'total_interest', 'total_payable', 'status'],
        'installment_schedule_items' => ['id', 'plan_id', 'installment_no', 'due_date', 'principal_part', 'interest_part', 'fee_part', 'total_due', 'remaining_principal_after', 'status', 'paid_date', 'statement_id'],
        'installment_payments' => ['id', 'plan_id', 'schedule_item_id', 'payment_date', 'amount', 'kind', 'early_fee', 'interest_discount', 'note'],
        'income_sources' => ['id', 'name', 'amount', 'frequency', 'pay_day', 'weekday', 'start_date', 'end_date', 'shift_rule', 'account_id', 'is_active'],
        'recurring_expenses' => ['id', 'name', 'category_id', 'amount', 'is_variable', 'frequency', 'due_day', 'weekday', 'start_date', 'end_date', 'is_active', 'payment_method', 'account_id', 'credit_card_id', 'shift_rule', 'note'],
        'recurring_overrides' => ['id', 'source_type', 'source_id', 'occurrence_date', 'override_amount', 'override_date', 'is_skipped'],
        'planned_items' => ['id', 'kind', 'name', 'amount', 'planned_date', 'category_id', 'account_id', 'status'],
        'transactions' => ['id', 'type', 'txn_date', 'name', 'category_id', 'amount', 'note', 'payment_method', 'account_id', 'credit_card_id', 'statement_id', 'installment_plan_id', 'recurring_expense_id', 'income_source_id', 'occurrence_date'],
        'credit_card_payments' => ['id', 'statement_id', 'account_id', 'payment_date', 'amount', 'kind', 'note'],
        'savings_goals' => ['id', 'name', 'target_amount', 'monthly_amount', 'start_date', 'target_date', 'is_active'],
        'savings_contributions' => ['id', 'goal_id', 'contribution_date', 'amount', 'status'],
        'budgets' => ['id', 'category_id', 'month', 'amount', 'warn_percent'],
    ];

    public const SETTINGS = ['currency', 'month_start_day', 'default_salary_day', 'emergency_fund_amount', 'forecast_default_months', 'locale_year'];
}