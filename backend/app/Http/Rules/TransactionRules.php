<?php

namespace App\Http\Rules;

use App\Support\Rules;
use Closure;
use Illuminate\Validation\Rule;

/**
 * One rule set for the REST form request and for the sync endpoint.
 * $sync adds what only an offline client may send; $creating limits the "link to a recurring item" fields to creation.
 */
final class TransactionRules
{
    private const CARD_TYPES = ['card_purchase', 'card_refund'];

    /** @param array<string, mixed> $input @return array<string, array<int, mixed>> */
    public static function for(array $input, bool $sync = false, bool $creating = true): array
    {
        $type = $input['type'] ?? null;
        $isCard = in_array($type, self::CARD_TYPES, true);

        $rules = [
            'type' => ['required', Rule::in(['income', 'expense', 'card_purchase', 'card_refund'])],
            'txn_date' => ['required', 'date_format:Y-m-d', 'after_or_equal:2000-01-01', Rules::notFuture()],
            'name' => ['required', 'string', 'max:255'],
            'category_id' => ['nullable', 'uuid', Rules::owned('categories')],
            'amount' => ['required', Rules::MONEY, 'gt:0'],
            'note' => ['nullable', 'string', 'max:2000'],
            'payment_method' => $isCard
                ? ['nullable']
                : ['required', Rule::in(['cash', 'transfer', 'debit'])],
            // Card transactions touch a card only; cash transactions touch an account only.
            'account_id' => $isCard ? ['prohibited'] : ['required', 'uuid', Rules::owned('accounts')],
            'credit_card_id' => $isCard ? ['required', 'uuid', Rules::owned('credit_cards')] : ['prohibited'],
        ];

        if ($sync && $creating) {
            // Installment purchases are made by the server when a plan is created, never by a client.
            $rules['installment_plan_id'] = ['prohibited'];

            $rules['recurring_expense_id'] = [
                'nullable', 'uuid', Rules::owned('recurring_expenses'), 'prohibits:income_source_id',
                function (string $attribute, mixed $value, Closure $fail) use ($type): void {
                    if (! in_array($type, ['expense', 'card_purchase'], true)) {
                        $fail('รายจ่ายประจำผูกได้กับรายจ่ายหรือการซื้อด้วยบัตรเท่านั้น');
                    }
                },
            ];
            $rules['income_source_id'] = [
                'nullable', 'uuid', Rules::owned('income_sources'),
                function (string $attribute, mixed $value, Closure $fail) use ($type): void {
                    if ($type !== 'income') {
                        $fail('รายรับประจำผูกได้กับรายการประเภทรายรับเท่านั้น');
                    }
                },
            ];
            $rules['occurrence_date'] = [
                'nullable', 'date_format:Y-m-d', 'required_with:recurring_expense_id,income_source_id',
                function (string $attribute, mixed $value, Closure $fail) use ($input): void {
                    if (empty($input['recurring_expense_id']) && empty($input['income_source_id'])) {
                        $fail('ต้องระบุรายการประจำที่ผูกกับรอบนี้');
                    }
                },
            ];
        }

        return $rules;
    }
}