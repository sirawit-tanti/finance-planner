<?php

namespace App\Http\Requests;

use App\Http\Rules\SavingsContributionRules;
use Illuminate\Foundation\Http\FormRequest;

class SavingsContributionRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return SavingsContributionRules::for($this->all());
    }
}