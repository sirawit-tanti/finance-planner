<?php

declare(strict_types=1);

namespace App\Application\Sync;

use App\Application\Payments\CardPaymentService;
use App\Application\Transactions\TransactionService;
use App\Http\Resources\ModelResource;
use App\Http\Rules\CardPaymentRules;
use App\Http\Rules\SavingsContributionRules;
use App\Http\Rules\TransactionRules;
use App\Models\CreditCardPayment;
use App\Models\CreditCardStatement;
use App\Models\SavingsContribution;
use App\Models\Transaction;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Validator;

/**
 * Applies ONE sync operation through the same services the REST API uses, so card statements
 * are recalculated exactly as for an online request. Runs inside the caller's DB transaction.
 *
 * Returns the row as the server now has it (null when there is nothing to return).
 * Throws SyncOutcome (conflict / rejected) or ValidationException (rejected) otherwise.
 */
final class SyncOpHandler
{
    public function __construct(
        private readonly TransactionService $transactions,
        private readonly CardPaymentService $cardPayments,
    ) {
    }

    /**
     * @param array<string, mixed> $op
     * @return array<string, mixed>|null
     */
    public function handle(array $op): ?array
    {
        $entity = (string) $op['entity'];
        $action = (string) $op['action'];
        $id = (string) $op['entity_id'];
        $payload = is_array($op['payload'] ?? null) ? $op['payload'] : [];
        $base = isset($op['base_version']) ? (int) $op['base_version'] : null;

        if (! in_array($action, SyncEntityRegistry::WRITABLE[$entity] ?? [], true)) {
            throw SyncOutcome::rejected('unsupported_action', "ไม่รองรับการ {$action} กับ {$entity} ผ่าน Sync");
        }

        try {
            $row = match ("{$entity}.{$action}") {
                'transactions.create' => $this->createTransaction($id, $payload),
                'transactions.update' => $this->updateTransaction($id, $payload, $base),
                'transactions.delete' => $this->deleteTransaction($id, $base),
                'credit_card_payments.create' => $this->createCardPayment($id, $payload),
                'credit_card_payments.delete' => $this->deleteCardPayment($id, $base),
                'savings_contributions.create' => $this->createContribution($id, $payload),
                'savings_contributions.delete' => $this->deleteContribution($id, $base),
            };
        } catch (UniqueConstraintViolationException) {
            // The partial unique index on (rule, occurrence) or an id already used by someone else.
            throw ! empty($payload['occurrence_date'])
                ? SyncOutcome::conflict('duplicate_occurrence', 'รอบนี้ถูกบันทึกไปแล้ว')
                : SyncOutcome::rejected('id_taken', 'รหัสรายการนี้ถูกใช้แล้ว');
        }

        return $row === null ? null : $this->row($row);
    }

    // ---------------- transactions ----------------

    /** @param array<string, mixed> $payload */
    private function createTransaction(string $id, array $payload): Model
    {
        $existing = Transaction::withTrashed()->find($id);
        if ($existing !== null) {
            return $existing; // the same create arriving again with a new op id: nothing to do
        }

        $data = $this->validated(TransactionRules::for($payload, true, true), $payload);

        $duplicate = $this->findOccurrence($data);
        if ($duplicate !== null) {
            throw SyncOutcome::conflict('duplicate_occurrence', 'รอบนี้ถูกบันทึกไปแล้วจากอุปกรณ์อื่น', $this->row($duplicate));
        }

        return $this->transactions->create($data, $id);
    }

    /** @param array<string, mixed> $payload */
    private function updateTransaction(string $id, array $payload, ?int $base): Model
    {
        $row = Transaction::withTrashed()->find($id);
        if ($row === null) {
            throw SyncOutcome::rejected('not_found', 'ไม่พบรายการนี้');
        }
        if ($row->trashed()) {
            throw SyncOutcome::conflict('deleted_on_server', 'รายการนี้ถูกลบบน Server แล้ว', $this->row($row));
        }
        $this->assertNotInstallmentPurchase($row);
        $this->assertVersion($row, $base);

        $data = $this->validated(TransactionRules::for($payload, true, false), $payload);

        return $this->transactions->update($row, $data);
    }

    private function deleteTransaction(string $id, ?int $base): ?Model
    {
        $row = Transaction::withTrashed()->find($id);
        if ($row === null || $row->trashed()) {
            return $row; // already gone: deleting again changes nothing
        }
        $this->assertNotInstallmentPurchase($row);
        $this->assertVersion($row, $base);

        $this->transactions->delete($row);

        return Transaction::withTrashed()->findOrFail($id);
    }

    // ---------------- card payments ----------------

    /** @param array<string, mixed> $payload */
    private function createCardPayment(string $id, array $payload): Model
    {
        $existing = CreditCardPayment::withTrashed()->find($id);
        if ($existing !== null) {
            return $existing;
        }

        $data = $this->validated(CardPaymentRules::for(true), $payload);
        $statement = CreditCardStatement::query()->findOrFail($data['statement_id']);

        return $this->cardPayments->pay($statement, Arr::except($data, ['statement_id']), $id)->refresh();
    }

    private function deleteCardPayment(string $id, ?int $base): ?Model
    {
        $row = CreditCardPayment::withTrashed()->find($id);
        if ($row === null || $row->trashed()) {
            return $row;
        }
        $this->assertVersion($row, $base);

        $this->cardPayments->delete($row);

        return CreditCardPayment::withTrashed()->findOrFail($id);
    }

    // ---------------- savings contributions ----------------

    /** @param array<string, mixed> $payload */
    private function createContribution(string $id, array $payload): Model
    {
        $existing = SavingsContribution::withTrashed()->find($id);
        if ($existing !== null) {
            return $existing;
        }

        $data = $this->validated(SavingsContributionRules::for($payload, true), $payload);

        $contribution = new SavingsContribution();
        $contribution->fill($data);
        $contribution->id = $id;
        $contribution->save();

        return $contribution->refresh();
    }

    private function deleteContribution(string $id, ?int $base): ?Model
    {
        $row = SavingsContribution::withTrashed()->find($id);
        if ($row === null || $row->trashed()) {
            return $row;
        }
        $this->assertVersion($row, $base);

        $row->delete();

        return SavingsContribution::withTrashed()->findOrFail($id);
    }

    // ---------------- helpers ----------------

    /**
     * @param array<string, array<int, mixed>> $rules
     * @param array<string, mixed>             $payload
     * @return array<string, mixed>
     */
    private function validated(array $rules, array $payload): array
    {
        return Validator::make($payload, $rules)->validate();
    }

    /** An occurrence of a recurring item can be recorded once (the unique index is the last line of defence). */
    private function findOccurrence(array $data): ?Transaction
    {
        if (empty($data['occurrence_date'])) {
            return null;
        }

        $query = Transaction::query()->whereDate('occurrence_date', $data['occurrence_date']);

        return ! empty($data['recurring_expense_id'])
            ? $query->where('recurring_expense_id', $data['recurring_expense_id'])->first()
            : $query->where('income_source_id', $data['income_source_id'])->first();
    }

    private function assertVersion(Model $row, ?int $base): void
    {
        if ($base === null) {
            throw SyncOutcome::rejected('base_version_required', 'ต้องระบุ base_version');
        }
        if ((int) $row->version !== $base) {
            throw SyncOutcome::conflict('version_mismatch', 'ข้อมูลบน Server ถูกแก้ไขไปแล้ว', $this->row($row));
        }
    }

    private function assertNotInstallmentPurchase(Transaction $row): void
    {
        if ($row->installment_plan_id !== null) {
            throw SyncOutcome::rejected('installment_purchase', 'รายการซื้อแบบผ่อนแก้หรือลบได้เฉพาะตอน Online ผ่านแผนผ่อน');
        }
    }

    /** @return array<string, mixed> */
    private function row(Model $model): array
    {
        return (new ModelResource($model))->resolve();
    }
}