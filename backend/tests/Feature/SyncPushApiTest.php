<?php

namespace Tests\Feature;

use App\Models\Account;
use App\Models\Transaction;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Testing\TestResponse;
use Laravel\Sanctum\Sanctum;
use Tests\Feature\Concerns\FinanceFixtures;
use Tests\TestCase;

class SyncPushApiTest extends TestCase
{
    use RefreshDatabase, FinanceFixtures;

    private User $owner;
    private Account $account;
    private string $accountId;
    private string $cardId;

    protected function setUp(): void
    {
        parent::setUp();
        Carbon::setTestNow('2026-11-19 12:00:00');

        $this->owner = $this->makeUser();
        $this->account = $this->makeAccount($this->owner);
        $this->accountId = (string) $this->account->id;
        $this->cardId = (string) $this->makeCard($this->owner, $this->account)->id;
        Sanctum::actingAs($this->owner);
    }

    /** @param array<string, mixed> $payload @return array<string, mixed> */
    private function syncOp(string $entity, string $action, string $entityId, array $payload = [], ?int $baseVersion = null, ?string $opId = null): array
    {
        $op = ['op_id' => $opId ?? (string) Str::uuid(), 'entity' => $entity, 'entity_id' => $entityId, 'action' => $action];
        if ($baseVersion !== null) {
            $op['base_version'] = $baseVersion;
        }
        if ($payload !== []) {
            $op['payload'] = $payload;
        }

        return $op;
    }

    /** @param list<array<string, mixed>> $ops */
    private function pushOps(array $ops, string $deviceId = 'phone-1'): TestResponse
    {
        return $this->postJson('/api/sync/push', ['device_id' => $deviceId, 'ops' => $ops]);
    }

    /** Pushes ONE op and returns its result. @return array<string, mixed> */
    private function pushOne(array $op): array
    {
        return $this->pushOps([$op])->assertOk()->json('data.results.0');
    }

    /** @param array<string, mixed> $override @return array<string, mixed> */
    private function expense(array $override = []): array
    {
        return array_merge([
            'type' => 'expense', 'txn_date' => '2026-11-10', 'name' => 'ข้าว', 'amount' => '120.50',
            'payment_method' => 'cash', 'account_id' => $this->accountId,
        ], $override);
    }

    private function newId(): string
    {
        return (string) Str::uuid();
    }

    // ---------------- envelope ----------------

    public function test_the_envelope_is_validated(): void
    {
        $this->postJson('/api/sync/push', ['device_id' => 'x'])->assertUnprocessable()->assertJsonValidationErrors('ops');

        // Only transactions, card payments and savings contributions can be written offline.
        $this->pushOps([$this->syncOp('accounts', 'create', $this->newId())])
            ->assertUnprocessable()->assertJsonValidationErrors('ops.0.entity');

        $opId = $this->newId();
        $this->pushOps([
            $this->syncOp('transactions', 'create', $this->newId(), $this->expense(), null, $opId),
            $this->syncOp('transactions', 'create', $this->newId(), $this->expense(), null, $opId),
        ])->assertUnprocessable();
    }

    // ---------------- create / idempotency ----------------

    public function test_creating_a_transaction_keeps_the_client_uuid_and_reduces_the_cash(): void
    {
        $id = $this->newId();

        $r = $this->pushOne($this->syncOp('transactions', 'create', $id, $this->expense()));

        $this->assertSame('applied', $r['status']);
        $this->assertSame($id, $r['server_row']['id']);
        $this->assertSame(1, $r['server_row']['version']);
        $this->assertSame('120.50', $r['server_row']['amount']);
        $this->assertArrayNotHasKey('user_id', $r['server_row']);
        $this->assertDatabaseHas('transactions', ['id' => $id, 'amount' => '120.50']);

        $this->getJson('/api/forecast?from=2026-11-19&months=1')->assertJsonPath('data.opening_cash', '9879.50');
    }

    public function test_the_same_op_sent_twice_gives_the_stored_result_and_no_duplicate(): void
    {
        $op = $this->syncOp('transactions', 'create', $this->newId(), $this->expense());

        $first = $this->pushOne($op);
        $second = $this->pushOne($op);

        $this->assertSame('applied', $second['status']);
        $this->assertTrue($second['replayed']);
        $this->assertArrayNotHasKey('replayed', $first);
        $this->assertSame(1, Transaction::query()->count());
        $this->assertDatabaseCount('sync_operations', 1);
    }

    public function test_a_create_for_an_id_that_already_exists_does_not_duplicate_it(): void
    {
        $id = $this->newId();

        $this->pushOne($this->syncOp('transactions', 'create', $id, $this->expense()));
        $r = $this->pushOne($this->syncOp('transactions', 'create', $id, $this->expense()));   // new op id, same entity

        $this->assertSame('applied', $r['status']);
        $this->assertSame(1, $r['server_row']['version']);
        $this->assertSame(1, Transaction::query()->count());
        $this->assertDatabaseCount('sync_operations', 2);
    }

    // ---------------- update / delete / conflicts ----------------

    public function test_an_update_with_the_current_version_is_applied_and_bumps_the_version(): void
    {
        $id = $this->newId();
        $this->pushOne($this->syncOp('transactions', 'create', $id, $this->expense()));

        $r = $this->pushOne($this->syncOp('transactions', 'update', $id, $this->expense(['amount' => '200']), 1));

        $this->assertSame('applied', $r['status']);
        $this->assertSame('200.00', $r['server_row']['amount']);
        $this->assertSame(2, $r['server_row']['version']);
        $this->getJson('/api/forecast?from=2026-11-19&months=1')->assertJsonPath('data.opening_cash', '9800.00');
    }

    public function test_an_update_based_on_an_old_version_is_a_conflict_and_returns_the_server_row(): void
    {
        $id = $this->newId();
        $this->pushOne($this->syncOp('transactions', 'create', $id, $this->expense()));
        $this->pushOne($this->syncOp('transactions', 'update', $id, $this->expense(['amount' => '200']), 1));

        $r = $this->pushOne($this->syncOp('transactions', 'update', $id, $this->expense(['amount' => '999']), 1));

        $this->assertSame('conflict', $r['status']);
        $this->assertSame('version_mismatch', $r['code']);
        $this->assertSame(2, $r['server_row']['version']);
        $this->assertSame('200.00', $r['server_row']['amount']);
        $this->assertDatabaseHas('transactions', ['id' => $id, 'amount' => '200.00']);
    }

    public function test_updating_a_row_that_was_deleted_on_the_server_is_a_conflict(): void
    {
        $id = $this->newId();
        $this->pushOne($this->syncOp('transactions', 'create', $id, $this->expense()));
        $this->deleteJson("/api/transactions/{$id}")->assertNoContent();

        $r = $this->pushOne($this->syncOp('transactions', 'update', $id, $this->expense(), 1));

        $this->assertSame('conflict', $r['status']);
        $this->assertSame('deleted_on_server', $r['code']);
        $this->assertNotNull($r['server_row']['deleted_at']);
    }

    public function test_delete_leaves_a_tombstone_and_deleting_again_is_harmless(): void
    {
        $id = $this->newId();
        $this->pushOne($this->syncOp('transactions', 'create', $id, $this->expense()));

        $first = $this->pushOne($this->syncOp('transactions', 'delete', $id, [], 1));
        $this->assertSame('applied', $first['status']);
        $this->assertNotNull($first['server_row']['deleted_at']);
        $this->assertSame(2, $first['server_row']['version']);

        $again = $this->pushOne($this->syncOp('transactions', 'delete', $id, [], 1));   // new op id
        $this->assertSame('applied', $again['status']);

        $this->assertSame(0, Transaction::query()->count());
        $this->assertSame(1, Transaction::withTrashed()->count());
    }

    public function test_a_delete_based_on_an_old_version_is_a_conflict(): void
    {
        $id = $this->newId();
        $this->pushOne($this->syncOp('transactions', 'create', $id, $this->expense()));
        $this->pushOne($this->syncOp('transactions', 'update', $id, $this->expense(['amount' => '200']), 1));

        $r = $this->pushOne($this->syncOp('transactions', 'delete', $id, [], 1));

        $this->assertSame('conflict', $r['status']);
        $this->assertSame(1, Transaction::query()->count());
    }

    // ---------------- rejection and blocking ----------------

    public function test_invalid_data_is_rejected_per_op_with_field_errors_and_nothing_is_saved(): void
    {
        $r = $this->pushOne($this->syncOp('transactions', 'create', $this->newId(), $this->expense(['txn_date' => '2026-11-20'])));

        $this->assertSame('rejected', $r['status']);
        $this->assertSame('validation', $r['code']);
        $this->assertArrayHasKey('txn_date', $r['errors']);
        $this->assertSame(0, Transaction::query()->count());
    }

    public function test_later_ops_on_a_failed_entity_are_blocked_but_other_entities_still_apply(): void
    {
        $x = $this->newId();
        $y = $this->newId();

        $res = $this->pushOps([
            $this->syncOp('transactions', 'create', $x, $this->expense(['txn_date' => '2026-11-20'])),
            $this->syncOp('transactions', 'update', $x, $this->expense(), 1),
            $this->syncOp('transactions', 'create', $y, $this->expense()),
        ])->assertOk();

        $this->assertSame(['rejected', 'conflict', 'applied'], array_column($res->json('data.results'), 'status'));
        $this->assertSame('blocked', $res->json('data.results.1.code'));
        $this->assertSame(1, Transaction::query()->count());
    }

    public function test_unsupported_actions_are_rejected_per_op(): void
    {
        $r = $this->pushOne($this->syncOp('credit_card_payments', 'update', $this->newId(), [], 1));

        $this->assertSame('rejected', $r['status']);
        $this->assertSame('unsupported_action', $r['code']);
    }

    // ---------------- cards ----------------

    public function test_a_card_purchase_from_sync_lands_in_the_right_statement(): void
    {
        $r = $this->pushOne($this->syncOp('transactions', 'create', $this->newId(), [
            'type' => 'card_purchase', 'txn_date' => '2026-11-03', 'name' => 'ซื้อของ',
            'amount' => '1000', 'credit_card_id' => $this->cardId,
        ]));

        $this->assertSame('applied', $r['status']);
        $this->assertSame('credit_card', $r['server_row']['payment_method']);
        $this->assertNull($r['server_row']['account_id']);
        $this->assertNotNull($r['server_row']['statement_id']);

        $this->getJson("/api/credit-cards/{$this->cardId}/statements")
            ->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('data.1.purchases_total', '1000.00')
            ->assertJsonPath('data.0.carried_over', '1000.00');
    }

    private function statementWithOneThousandOwed(): string
    {
        $this->postJson('/api/transactions', [
            'type' => 'card_purchase', 'txn_date' => '2026-11-03', 'name' => 'x',
            'amount' => '1000', 'credit_card_id' => $this->cardId,
        ])->assertCreated();

        return $this->getJson("/api/credit-cards/{$this->cardId}/statements")->json('data.1.id');
    }

    /** @return array<string, mixed> */
    private function paymentOp(string $statementId, string $amount, ?string $id = null, ?int $base = null): array
    {
        return $this->syncOp('credit_card_payments', 'create', $id ?? $this->newId(), [
            'statement_id' => $statementId, 'account_id' => $this->accountId,
            'payment_date' => '2026-11-19', 'amount' => $amount,
        ], $base);
    }

    public function test_a_card_payment_from_sync_is_applied_and_an_overpayment_is_rejected(): void
    {
        $statementId = $this->statementWithOneThousandOwed();

        $ok = $this->pushOne($this->paymentOp($statementId, '300'));
        $this->assertSame('applied', $ok['status']);
        $this->assertSame('partial', $ok['server_row']['kind']);
        $this->assertSame('300.00', $ok['server_row']['amount']);

        $over = $this->pushOne($this->paymentOp($statementId, '800'));   // only 700 is still owed
        $this->assertSame('rejected', $over['status']);
        $this->assertArrayHasKey('amount', $over['errors']);

        $this->getJson("/api/statements/{$statementId}")
            ->assertJsonPath('data.paid_amount', '300.00')
            ->assertJsonPath('data.outstanding', '700.00');
    }

    public function test_deleting_a_card_payment_from_sync_restores_the_bill(): void
    {
        $statementId = $this->statementWithOneThousandOwed();
        $paymentId = $this->newId();
        $this->pushOne($this->paymentOp($statementId, '300', $paymentId));

        $r = $this->pushOne($this->syncOp('credit_card_payments', 'delete', $paymentId, [], 1));

        $this->assertSame('applied', $r['status']);
        $this->assertNotNull($r['server_row']['deleted_at']);
        $this->getJson("/api/statements/{$statementId}")
            ->assertJsonPath('data.paid_amount', '0.00')
            ->assertJsonPath('data.status', 'unpaid');
    }

    // ---------------- recurring items ----------------

    public function test_the_same_occurrence_from_two_devices_is_recorded_once(): void
    {
        $mortgage = $this->makeMortgage($this->owner, $this->account);
        $link = ['recurring_expense_id' => $mortgage->id, 'occurrence_date' => '2026-11-20'];
        $paid = $this->expense(['txn_date' => '2026-11-19', 'amount' => '7700', 'name' => 'ค่าผ่อนบ้าน'] + $link);

        $firstId = $this->newId();
        $r1 = $this->pushOne($this->syncOp('transactions', 'create', $firstId, $paid));
        $this->assertSame('applied', $r1['status']);

        $r2 = $this->pushOps([$this->syncOp('transactions', 'create', $this->newId(), $paid)], 'tablet-1')
            ->assertOk()->json('data.results.0');

        $this->assertSame('conflict', $r2['status']);
        $this->assertSame('duplicate_occurrence', $r2['code']);
        $this->assertSame($firstId, $r2['server_row']['id']);
        $this->assertSame(1, Transaction::query()->count());

        $this->getJson('/api/forecast?from=2026-11-19&months=1')
            ->assertJsonPath('data.opening_cash', '2300.00')
            ->assertJsonPath('data.months.0.expense_recurring', '0.00');
    }

    public function test_the_recurring_link_and_its_occurrence_date_must_come_together(): void
    {
        $mortgage = $this->makeMortgage($this->owner, $this->account);

        $noDate = $this->pushOne($this->syncOp('transactions', 'create', $this->newId(), $this->expense([
            'recurring_expense_id' => $mortgage->id,
        ])));
        $this->assertSame('rejected', $noDate['status']);
        $this->assertArrayHasKey('occurrence_date', $noDate['errors']);

        $noRule = $this->pushOne($this->syncOp('transactions', 'create', $this->newId(), $this->expense([
            'occurrence_date' => '2026-11-20',
        ])));
        $this->assertSame('rejected', $noRule['status']);
        $this->assertArrayHasKey('occurrence_date', $noRule['errors']);

        $this->assertSame(0, Transaction::query()->count());
    }

    public function test_the_full_price_record_of_an_installment_purchase_cannot_be_changed_from_sync(): void
    {
        $planId = $this->postJson('/api/installments', $this->planPayload($this->account))->assertCreated()->json('data.id');
        $purchaseId = (string) Transaction::query()->where('installment_plan_id', $planId)->value('id');

        $update = $this->pushOne($this->syncOp('transactions', 'update', $purchaseId, $this->expense(), 1));
        $this->assertSame('rejected', $update['status']);
        $this->assertSame('installment_purchase', $update['code']);

        $delete = $this->pushOne($this->syncOp('transactions', 'delete', $purchaseId, [], 1));
        $this->assertSame('installment_purchase', $delete['code']);

        $create = $this->pushOne($this->syncOp('transactions', 'create', $this->newId(), $this->expense([
            'installment_plan_id' => $planId,
        ])));
        $this->assertSame('rejected', $create['status']);
        $this->assertArrayHasKey('installment_plan_id', $create['errors']);

        $this->assertSame(1, Transaction::query()->count());
    }

    // ---------------- savings ----------------

    public function test_savings_contributions_can_be_added_and_removed_from_sync(): void
    {
        $goalId = $this->postJson('/api/savings-goals', [
            'name' => 'ทริป', 'target_amount' => '60000', 'monthly_amount' => '5000', 'start_date' => '2026-11-01',
        ])->assertCreated()->json('data.id');
        $id = $this->newId();

        $r = $this->pushOne($this->syncOp('savings_contributions', 'create', $id, [
            'goal_id' => $goalId, 'contribution_date' => '2026-11-10', 'amount' => '15000', 'status' => 'actual',
        ]));
        $this->assertSame('applied', $r['status']);
        $this->assertSame('15000.00', $r['server_row']['amount']);
        $this->getJson("/api/savings-goals/{$goalId}")->assertJsonPath('data.saved_amount', '15000.00');

        $future = $this->pushOne($this->syncOp('savings_contributions', 'create', $this->newId(), [
            'goal_id' => $goalId, 'contribution_date' => '2026-12-10', 'amount' => '5000', 'status' => 'actual',
        ]));
        $this->assertSame('rejected', $future['status']);

        $deleted = $this->pushOne($this->syncOp('savings_contributions', 'delete', $id, [], 1));
        $this->assertSame('applied', $deleted['status']);
        $this->getJson("/api/savings-goals/{$goalId}")->assertJsonPath('data.saved_amount', '0.00');
    }

    // ---------------- isolation ----------------

    public function test_another_users_rows_can_neither_be_changed_nor_referenced(): void
    {
        $other = $this->makeUser('other@example.com');
        $otherAccount = $this->makeAccount($other);
        $theirs = new Transaction();
        $theirs->forceFill([
            'user_id' => $other->id, 'type' => 'expense', 'txn_date' => '2026-11-10', 'name' => 'x',
            'amount' => '50.00', 'payment_method' => 'cash', 'account_id' => $otherAccount->id,
        ])->save();

        $update = $this->pushOne($this->syncOp('transactions', 'update', (string) $theirs->id, $this->expense(), 1));
        $this->assertSame('rejected', $update['status']);
        $this->assertSame('not_found', $update['code']);

        $delete = $this->pushOne($this->syncOp('transactions', 'delete', (string) $theirs->id, [], 1));
        $this->assertSame('applied', $delete['status']);   // looks like "already gone"
        $this->assertNull($delete['server_row']);
        $this->assertNull(Transaction::withoutGlobalScopes()->find($theirs->id)->deleted_at);

        $foreign = $this->pushOne($this->syncOp('transactions', 'create', $this->newId(), $this->expense([
            'account_id' => (string) $otherAccount->id,
        ])));
        $this->assertSame('rejected', $foreign['status']);
        $this->assertArrayHasKey('account_id', $foreign['errors']);
    }

    // ---------------- housekeeping ----------------

    public function test_the_prune_command_removes_only_old_idempotency_records(): void
    {
        $oldOp = $this->newId();
        $newOp = $this->newId();
        $this->pushOne($this->syncOp('transactions', 'create', $this->newId(), $this->expense(), null, $oldOp));
        $this->pushOne($this->syncOp('transactions', 'create', $this->newId(), $this->expense(), null, $newOp));

        DB::table('sync_operations')->where('op_id', $oldOp)->update(['created_at' => now()->subDays(181)]);

        $this->artisan('sync:prune')->assertSuccessful();

        $this->assertDatabaseCount('sync_operations', 1);
        $this->assertDatabaseHas('sync_operations', ['op_id' => $newOp]);
    }
}