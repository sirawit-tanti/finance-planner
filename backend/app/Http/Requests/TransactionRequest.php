<?php

namespace App\Http\Requests;

use App\Http\Rules\TransactionRules;
use Illuminate\Foundation\Http\FormRequest;

class TransactionRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return TransactionRules::for($this->all());
    }
}