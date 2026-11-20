<?php

namespace App\Http\Requests;

use App\Http\Rules\CardPaymentRules;
use Illuminate\Foundation\Http\FormRequest;

class CardPaymentRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return CardPaymentRules::for();
    }
}