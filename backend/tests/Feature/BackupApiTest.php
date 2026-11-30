<?php

namespace Tests\Feature;

use App\Models\Transaction;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\Feature\Concerns\FinanceFixtures;
use Tests\TestCase;

class BackupApiTest extends TestCase
{
    use RefreshDatabase, FinanceFixtures;

    protected function setUp(): void
    {
        parent::setUp();
        Carbon::setTestNow('2026-11-19 12:00:00');
    }

    private function expense($account, string $name, string $amount = '100'): string
    {
        return $this->postJson('/api/transactions', [
            'type' => 'expense', 'txn_date' => '2026-11-10', 'name' => $name, 'amount' => $amount,
            'payment_method' => 'cash', 'account_id' => $account->id,
        ])->assertCreated()->json('data.id');
    }

    public function test_it_requires_authentication(): void
    {
        $this->getJson('/api/backup')->assertUnauthorized();
        $this->postJson('/api/backup/restore', [])->assertUnauthorized();
    }

    public function test_the_export_has_every_table_and_no_internal_columns(): void
    {
        $user = $this->makeUser();
        $account = $this->makeAccount($user);
        Sanctum::actingAs($user);
        $this->expense($account, 'ข้าว', '120.50');

        $response = $this->getJson('/api/backup')->assertOk()
            ->assertJsonPath('schema_version', 1)
            ->assertJsonPath('settings.currency', 'THB')
            ->assertJsonCount(1, 'tables.accounts')
            ->assertJsonCount(1, 'tables.transactions')
            ->assertJsonCount(10, 'tables.categories')
            ->assertJsonPath('tables.transactions.0.amount', '120.50');

        $this->assertStringStartsWith('sha256:', $response->json('checksum'));
        foreach (['user_id', 'version', 'server_seq', 'deleted_at'] as $internal) {
            $this->assertArrayNotHasKey($internal, $response->json('tables.transactions.0'));
        }
    }

    public function test_restore_brings_back_deleted_rows_removes_new_ones_and_stays_visible_to_sync(): void
    {
        $user = $this->makeUser();
        $account = $this->makeAccount($user);
        Sanctum::actingAs($user);
        $keptId = $this->expense($account, 'ของเดิม');
        $backup = $this->getJson('/api/backup')->json();
        $versionBefore = (int) Transaction::withoutGlobalScopes()->find($keptId)->version;
        $dataVersionBefore = (int) User::query()->find($user->id)->data_version;

        $this->deleteJson("/api/transactions/{$keptId}")->assertNoContent();
        $extraId = $this->expense($account, 'ของใหม่หลังสำรอง');

        $this->postJson('/api/backup/restore', ['backup' => $backup])
            ->assertOk()
            ->assertJsonPath('data.restored.transactions', 1)
            ->assertJsonPath('data.restored.accounts', 1);

        $kept = Transaction::withoutGlobalScopes()->find($keptId);
        $extra = Transaction::withoutGlobalScopes()->find($extraId);
        $this->assertNull($kept->deleted_at);
        $this->assertGreaterThan($versionBefore, (int) $kept->version);
        $this->assertNotNull($extra->deleted_at);                 // a tombstone, so other devices drop it
        $this->assertGreaterThan($extra->getOriginal('server_seq') - 1, (int) $extra->server_seq);
        $this->assertGreaterThan($dataVersionBefore, (int) User::query()->find($user->id)->data_version);

        $names = collect($this->getJson('/api/transactions')->json('data'))->pluck('name')->all();
        $this->assertSame(['ของเดิม'], $names);

        // another device pulling from the start sees the tombstone of the extra row and the revived row
        $changes = collect($this->getJson('/api/sync/pull?cursor=0')->json('data.changes'))->keyBy('id');
        $this->assertTrue($changes[$extraId]['deleted']);
        $this->assertFalse($changes[$keptId]['deleted']);
    }

    public function test_settings_and_scenarios_are_restored_too(): void
    {
        $user = $this->makeUser();
        $this->makeAccount($user);
        Sanctum::actingAs($user);
        $this->putJson('/api/settings', ['emergency_fund_amount' => '5000'])->assertOk();
        $scenario = $this->postJson('/api/scenarios', [
            'name' => 'ซื้อของ', 'changes' => [['type' => 'add_one_off', 'kind' => 'expense', 'name' => 'x', 'amount' => '1', 'date' => '2026-12-12']],
        ])->assertCreated()->json('data.id');
        $backup = $this->getJson('/api/backup')->json();

        $this->putJson('/api/settings', ['emergency_fund_amount' => '0'])->assertOk();
        $this->deleteJson("/api/scenarios/{$scenario}")->assertNoContent();

        $this->postJson('/api/backup/restore', ['backup' => $backup])->assertOk();

        $this->getJson('/api/settings')->assertJsonPath('data.emergency_fund_amount', '5000.00');
        $this->getJson('/api/scenarios')->assertJsonCount(1, 'data')->assertJsonPath('data.0.changes.0.type', 'add_one_off');
    }

    public function test_a_changed_or_incomplete_file_is_refused_and_nothing_changes(): void
    {
        $user = $this->makeUser();
        $account = $this->makeAccount($user);
        Sanctum::actingAs($user);
        $this->expense($account, 'ข้าว');
        $backup = $this->getJson('/api/backup')->json();

        $tampered = $backup;
        $tampered['tables']['accounts'][0]['name'] = 'แก้ไขมือ';
        $this->postJson('/api/backup/restore', ['backup' => $tampered])->assertUnprocessable()->assertJsonValidationErrors('backup');

        $missing = $backup;
        unset($missing['tables']['budgets']);
        $this->postJson('/api/backup/restore', ['backup' => $missing])->assertUnprocessable();

        $wrongVersion = $backup;
        $wrongVersion['schema_version'] = 2;
        $this->postJson('/api/backup/restore', ['backup' => $wrongVersion])->assertUnprocessable();

        $this->postJson('/api/backup/restore', [])->assertUnprocessable();
        $this->assertSame(1, Transaction::query()->count());
    }

    public function test_another_users_backup_cannot_be_restored_and_leaves_the_data_alone(): void
    {
        $alice = $this->makeUser('alice@example.com');
        $aliceAccount = $this->makeAccount($alice);
        Sanctum::actingAs($alice);
        $this->expense($aliceAccount, 'ของ Alice');
        $backup = $this->getJson('/api/backup')->assertOk()->json();

        $bob = $this->makeUser('bob@example.com');
        $bobAccount = $this->makeAccount($bob);
        Sanctum::actingAs($bob);
        $this->expense($bobAccount, 'ของ Bob');

        $this->postJson('/api/backup/restore', ['backup' => $backup])->assertUnprocessable()->assertJsonValidationErrors('backup');

        $names = collect($this->getJson('/api/transactions')->json('data'))->pluck('name')->all();
        $this->assertSame(['ของ Bob'], $names);
        $this->assertSame(1, Transaction::withoutGlobalScopes()->where('user_id', $alice->id)->whereNull('deleted_at')->count());
    }
}