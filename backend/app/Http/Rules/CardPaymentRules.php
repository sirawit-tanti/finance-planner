<?php

namespace App\Http\Rules;

use App\Support\Rules;

final class CardPaymentRules
{
    /** @return array<string, array<int, mixed>> */
    public static function for(bool $sync = false): array
    {
        $rules = [
            'account_id' => ['required', 'uuid', Rules::owned('accounts')],
            'payment_date' => ['required', 'date_format:Y-m-d', Rules::notFuture()],
            'amount' => ['required', Rules::MONEY, 'gt:0'],
            'note' => ['nullable', 'string', 'max:2000'],
        ];

        // Over REST the statement comes from the URL; a sync payload carries it.
        if ($sync) {
            $rules['statement_id'] = ['required', 'uuid', Rules::owned('credit_card_statements')];
        }

        return $rules;
    }
}