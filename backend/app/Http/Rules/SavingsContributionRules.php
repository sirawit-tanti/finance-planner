<?php

namespace App\Http\Rules;

use App\Support\Rules;
use Illuminate\Validation\Rule;

final class SavingsContributionRules
{
    /** @param array<string, mixed> $input @return array<string, array<int, mixed>> */
    public static function for(array $input, bool $sync = false): array
    {
        $rules = [
            'contribution_date' => [
                'required', 'date_format:Y-m-d',
                ...(($input['status'] ?? null) === 'actual' ? [Rules::notFuture()] : []),
            ],
            'amount' => ['required', Rules::MONEY, 'gt:0'],
            'status' => ['sometimes', Rule::in(['planned', 'actual'])],
        ];

        if ($sync) {
            $rules['goal_id'] = ['required', 'uuid', Rules::owned('savings_goals')];
        }

        return $rules;
    }
}