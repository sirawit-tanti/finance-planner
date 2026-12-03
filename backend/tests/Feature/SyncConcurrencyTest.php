<?php

namespace Tests\Feature;

use App\Models\Account;
use App\Models\Transaction;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\Feature\Concerns\FinanceFixtures;
use Tests\TestCase;

/** Two devices of the same user working on the same data. Each "device" is just a different device_id. */
class SyncConcurrencyTest extends TestCase
{
    use RefreshDatabase, FinanceFixtures;

    private User $user;
    private Account $account;

    protected function setUp(): void
    {
        parent::setUp();
        Carbon::setTestNow('2026-11-19 12:00:00');
        $this->user = $this->makeUser();
        $this->account = $this->makeAccount($this->user);
        Sanctum::actingAs($this->user);
    }

    /** @param array<string, mixed> $override @return array<string, mixed> */
    private function expense(array $override = []): array
    {
        return array_merge([
            'type' => 'expense', 'txn_date' => '2026-11-10', 'name' => 'ข้าว', 'amount' => '120.50',
            'payment_method' => 'cash', 'account_id' => (string) $this->account->id,
        ], $override);
    }

    /** @param array<string, mixed> $payload @return array<string, mixed> */
    private function op(string $action, string $id, array $payload = [], ?int $base = null, string $entity = 'transactions', ?string $opId = null): array
    {
        $op = ['op_id' => $opId ?? (string) Str::uuid(), 'entity' => $entity, 'entity_id' => $id, 'action' => $action];
        if ($base !== null) {
            $op['base_version'] = $base;
        }
        if ($payload !== []) {
            $op['payload'] = $payload;
        }

        return $op;
    }

    /** @param list<array<string, mixed>> $ops @return list<array<string, mixed>> */
    private function pushFrom(string $device, array $ops): array
    {
        return $this->postJson('/api/sync/push', ['device_id' => $device, 'ops' => $ops])->assertOk()->json('data.results');
    }

    /** What a device that starts from scratch would receive. @return array<string, array<string, mixed>> */
    private function pullEverything(): array
    {
        Carbon::setTestNow(now()->addMinute()); // so the safe cursor can move past the newest rows
        $changes = $this->getJson('/api/sync/pull?cursor=0&limit=1000')->assertOk()->json('data.changes');

        return collect($changes)->keyBy('id')->all();
    }

    public function test_two_devices_creating_at_the_same_time_both_end_up_everywhere(): void
    {
        $a = (string) Str::uuid();
        $b = (string) Str::uuid();

        $fromPhone = $this->pushFrom('phone', [$this->op('create', $a, $this->expense(['name' => 'A']))]);
        $fromTablet = $this->pushFrom('tablet', [$this->op('create', $b, $this->expense(['name' => 'B']))]);

        $this->assertSame('applied', $fromPhone[0]['status']);
        $this->assertSame('applied', $fromTablet[0]['status']);
        $changes = $this->pullEverything();
        $this->assertArrayHasKey($a, $changes);
        $this->assertArrayHasKey($b, $changes);
    }

    public function test_a_stale_edit_is_a_conflict_and_the_resend_on_the_new_version_wins(): void
    {
        $id = (string) Str::uuid();
        $this->pushFrom('phone', [$this->op('create', $id, $this->expense())]);

        $first = $this->pushFrom('phone', [$this->op('update', $id, $this->expense(['amount' => '200']), 1)]);
        $stale = $this->pushFrom('tablet', [$this->op('update', $id, $this->expense(['amount' => '300']), 1)]);

        $this->assertSame('applied', $first[0]['status']);
        $this->assertSame('conflict', $stale[0]['status']);
        $this->assertSame('version_mismatch', $stale[0]['code']);
        $this->assertSame(2, $stale[0]['server_row']['version']);
        $this->assertSame('200.00', $stale[0]['server_row']['amount']);

        // The tablet's user chose "send my edit again": a new op on top of the server's version.
        $resend = $this->pushFrom('tablet', [$this->op('update', $id, $this->expense(['amount' => '300']), 2)]);

        $this->assertSame('applied', $resend[0]['status']);
        $this->getJson("/api/transactions/{$id}")->assertJsonPath('data.amount', '300.00')->assertJsonPath('data.version', 3);
        $this->assertSame(3, $this->pullEverything()[$id]['version']);
    }

    public function test_the_same_operation_arriving_from_two_devices_is_applied_once(): void
    {
        $id = (string) Str::uuid();
        $opId = (string) Str::uuid();
        $op = $this->op('create', $id, $this->expense(), null, 'transactions', $opId);

        $first = $this->pushFrom('phone', [$op]);
        $second = $this->pushFrom('tablet', [$op]);

        $this->assertSame('applied', $first[0]['status']);
        $this->assertSame('applied', $second[0]['status']);
        $this->assertTrue($second[0]['replayed']);
        $this->assertSame(1, Transaction::query()->count());
    }

    public function test_an_edit_of_a_row_the_other_device_deleted_is_a_conflict_and_the_delete_reaches_everyone(): void
    {
        $id = (string) Str::uuid();
        $this->pushFrom('phone', [$this->op('create', $id, $this->expense())]);

        $deleted = $this->pushFrom('phone', [$this->op('delete', $id, [], 1)]);
        $edit = $this->pushFrom('tablet', [$this->op('update', $id, $this->expense(['amount' => '999']), 1)]);

        $this->assertSame('applied', $deleted[0]['status']);
        $this->assertSame('conflict', $edit[0]['status']);
        $this->assertSame('deleted_on_server', $edit[0]['code']);
        $this->assertTrue($this->pullEverything()[$id]['deleted']);
        $this->assertSame(0, Transaction::query()->count());
    }

    public function test_two_devices_paying_the_same_bill_cannot_pay_more_than_is_owed(): void
    {
        $card = $this->makeCard($this->user, $this->account);
        $this->postJson('/api/transactions', [
            'type' => 'card_purchase', 'txn_date' => '2026-11-03', 'name' => 'x', 'amount' => '1000', 'credit_card_id' => $card->id,
        ])->assertCreated();
        $statementId = $this->getJson("/api/credit-cards/{$card->id}/statements")->json('data.1.id');
        $payment = fn () => [
            'statement_id' => $statementId, 'account_id' => (string) $this->account->id, 'payment_date' => '2026-11-19', 'amount' => '700',
        ];

        $phone = $this->pushFrom('phone', [$this->op('create', (string) Str::uuid(), $payment(), null, 'credit_card_payments')]);
        $tablet = $this->pushFrom('tablet', [$this->op('create', (string) Str::uuid(), $payment(), null, 'credit_card_payments')]);

        $this->assertSame('applied', $phone[0]['status']);
        $this->assertSame('rejected', $tablet[0]['status']);   // only 300 is still owed
        $this->assertArrayHasKey('amount', $tablet[0]['errors']);
        $this->getJson("/api/statements/{$statementId}")
            ->assertJsonPath('data.paid_amount', '700.00')
            ->assertJsonPath('data.outstanding', '300.00');
    }

    public function test_resending_a_whole_batch_after_a_dropped_connection_changes_nothing(): void
    {
        $good = $this->op('create', (string) Str::uuid(), $this->expense());
        $bad = $this->op('create', (string) Str::uuid(), $this->expense(['txn_date' => '2026-11-20'])); // future date
        $batch = [$good, $bad];

        $first = $this->pushFrom('phone', $batch);
        $again = $this->pushFrom('phone', $batch);

        $this->assertSame(['applied', 'rejected'], array_column($first, 'status'));
        $this->assertSame(['applied', 'rejected'], array_column($again, 'status'));
        $this->assertSame([true, true], array_column($again, 'replayed'));
        $this->assertSame(1, Transaction::query()->count());
    }
}