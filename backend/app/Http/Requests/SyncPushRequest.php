<?php

namespace App\Http\Requests;

use App\Application\Sync\SyncEntityRegistry;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/** The envelope only. What each payload must contain is checked per operation, so one bad op never blocks the rest. */
class SyncPushRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'device_id' => ['required', 'string', 'max:64'],
            'ops' => ['required', 'array', 'min:1', 'max:100'],
            'ops.*.op_id' => ['required', 'uuid', 'distinct'],
            'ops.*.entity' => ['required', Rule::in(array_keys(SyncEntityRegistry::WRITABLE))],
            'ops.*.entity_id' => ['required', 'uuid'],
            'ops.*.action' => ['required', Rule::in(['create', 'update', 'delete'])],
            'ops.*.base_version' => ['nullable', 'integer', 'min:1'],
            'ops.*.payload' => ['nullable', 'array'],
        ];
    }
}