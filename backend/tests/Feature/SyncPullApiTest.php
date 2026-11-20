<?php

namespace Tests\Feature;

use App\Models\Account;
use App\Models\Transaction;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\Feature\Concerns\FinanceFixtures;
use Tests\TestCase;

class SyncPullApiTest extends TestCase
{
    use RefreshDatabase, FinanceFixtures;

    protected function setUp(): void
    {
        parent::setUp();
        Carbon::setTestNow('2026-11-19 12:00:00');
    }

    /** @param array<string, mixed> $override @return array<string, mixed> */
    private function payload(Account $account, array $override = []): array
    {
        return array_merge([
            'type' => 'expense', 'txn_date' => '2026-11-10', 'name' => 'ข้าว', 'amount' => '100',
            'payment_method' => 'cash', 'account_id' => $account->id,
        ], $override);
    }

    // ---------------- authentication ----------------

    public function test_both_endpoints_require_authentication(): void
    {
        $this->getJson('/api/sync/pull')->assertUnauthorized();
        $this->postJson('/api/sync/push', [])->assertUnauthorized();
    }

    public function test_an_expired_token_is_a_401(): void
    {
        $token = $this->postJson('/api/auth/register', [
            'name' => 'T', 'email' => 'exp@example.com', 'password' => 'password123',
        ])->assertCreated()->json('token');

        DB::table('personal_access_tokens')->update(['expires_at' => now()->subMinute()]);

        $this->withToken($token)->getJson('/api/sync/pull')->assertUnauthorized();
    }

    public function test_the_parameters_are_validated(): void
    {
        Sanctum::actingAs($this->makeUser());

        $this->getJson('/api/sync/pull?limit=0')->assertUnprocessable()->assertJsonValidationErrors('limit');
        $this->getJson('/api/sync/pull?limit=1001')->assertUnprocessable()->assertJsonValidationErrors('limit');
        $this->getJson('/api/sync/pull?cursor=-1')->assertUnprocessable()->assertJsonValidationErrors('cursor');
    }

    // ---------------- content ----------------

    public function test_the_first_pull_returns_everything_in_order_with_tombstones_and_settings(): void
    {
        $user = $this->makeUser();
        $account = $this->makeAccount($user);
        Sanctum::actingAs($user);

        $kept = $this->postJson('/api/transactions', $this->payload($account))->assertCreated()->json('data.id');
        $gone = $this->postJson('/api/transactions', $this->payload($account, ['name' => 'ลบ']))->assertCreated()->json('data.id');
        $this->deleteJson("/api/transactions/{$gone}")->assertNoContent();

        Carbon::setTestNow('2026-11-19 12:05:00');   // everything is old now, so the cursor can advance fully
        $res = $this->getJson('/api/sync/pull?cursor=0')->assertOk()
            ->assertJsonPath('data.has_more', false)
            ->assertJsonPath('data.settings.currency', 'THB');
        $changes = $res->json('data.changes');

        $seqs = array_column($changes, 'server_seq');
        $sorted = $seqs;
        sort($sorted);
        $this->assertSame($sorted, $seqs);
        $this->assertSame(max($seqs), $res->json('data.next_cursor'));

        $counts = array_count_values(array_column($changes, 'entity'));
        $this->assertSame(10, $counts['categories']);
        $this->assertSame(1, $counts['accounts']);
        $this->assertSame(2, $counts['transactions']);

        $byId = array_column($changes, null, 'id');
        $this->assertTrue($byId[$gone]['deleted']);
        $this->assertNotNull($byId[$gone]['data']['deleted_at']);
        $this->assertFalse($byId[$kept]['deleted']);
        $this->assertArrayNotHasKey('user_id', $byId[$kept]['data']);
    }

    public function test_a_pull_with_a_cursor_returns_only_newer_changes_and_keeps_fresh_rows_in_reach(): void
    {
        $user = $this->makeUser();
        $account = $this->makeAccount($user);
        Sanctum::actingAs($user);
        $this->postJson('/api/transactions', $this->payload($account))->assertCreated();

        Carbon::setTestNow('2026-11-19 12:01:00');
        $first = $this->getJson('/api/sync/pull?cursor=0')->assertOk();
        $cursor = $first->json('data.next_cursor');
        $this->assertSame(max(array_column($first->json('data.changes'), 'server_seq')), $cursor);

        $newId = $this->postJson('/api/transactions', $this->payload($account, ['name' => 'B']))->assertCreated()->json('data.id');

        $second = $this->getJson("/api/sync/pull?cursor={$cursor}")->assertOk();
        $changes = $second->json('data.changes');
        $this->assertCount(1, $changes);
        $this->assertSame($newId, $changes[0]['id']);
        // The row was written seconds ago, so the cursor stays below it: it will be sent again.
        $this->assertSame($cursor, $second->json('data.next_cursor'));

        Carbon::setTestNow('2026-11-19 12:01:11');
        $third = $this->getJson("/api/sync/pull?cursor={$cursor}")->assertOk();
        $this->assertSame($changes[0]['server_seq'], $third->json('data.next_cursor'));
    }

    public function test_paging_visits_every_row_exactly_once(): void
    {
        $user = $this->makeUser();
        $account = $this->makeAccount($user);
        Sanctum::actingAs($user);
        for ($i = 1; $i <= 5; $i++) {
            $this->postJson('/api/transactions', $this->payload($account, ['name' => "รายการ {$i}"]))->assertCreated();
        }

        Carbon::setTestNow('2026-11-19 12:05:00');
        $cursor = 0;
        $seen = [];
        $pages = 0;
        do {
            $res = $this->getJson("/api/sync/pull?cursor={$cursor}&limit=5")->assertOk();
            foreach ($res->json('data.changes') as $change) {
                $seen[] = $change['id'];
            }
            $cursor = $res->json('data.next_cursor');
            $pages++;
        } while ($res->json('data.has_more') && $pages < 20);

        // 10 default categories + 1 account + 5 transactions
        $this->assertCount(16, $seen);
        $this->assertCount(16, array_unique($seen));
        $this->assertSame(4, $pages);
    }

    public function test_statements_recalculated_by_the_server_reach_the_client(): void
    {
        $user = $this->makeUser();
        $account = $this->makeAccount($user);
        $card = $this->makeCard($user, $account);
        Sanctum::actingAs($user);

        $buy = fn (string $date, string $amount) => $this->postJson('/api/transactions', [
            'type' => 'card_purchase', 'txn_date' => $date, 'name' => 'x', 'amount' => $amount, 'credit_card_id' => $card->id,
        ])->assertCreated();

        $buy('2026-11-03', '1000');
        Carbon::setTestNow('2026-11-19 12:01:00');
        $first = $this->getJson('/api/sync/pull?cursor=0')->assertOk();
        $statement1 = collect($first->json('data.changes'))->firstWhere('entity', 'credit_card_statements');
        $this->assertSame('1000.00', $statement1['data']['statement_amount']);

        $buy('2026-11-04', '500');   // same billing cycle
        $second = $this->getJson('/api/sync/pull?cursor=' . $first->json('data.next_cursor'))->assertOk();
        $statement2 = collect($second->json('data.changes'))->firstWhere('entity', 'credit_card_statements');

        $this->assertSame($statement1['id'], $statement2['id']);
        $this->assertSame('1500.00', $statement2['data']['statement_amount']);
        $this->assertGreaterThan($statement1['version'], $statement2['version']);
    }

    public function test_another_users_rows_never_appear(): void
    {
        $alice = $this->makeUser('alice@example.com');
        $this->makeAccount($alice);
        $bob = $this->makeUser('bob@example.com');
        $bobAccount = $this->makeAccount($bob);

        Sanctum::actingAs($alice);
        $changes = $this->getJson('/api/sync/pull?cursor=0')->assertOk()->json('data.changes');

        $this->assertNotContains((string) $bobAccount->id, array_column($changes, 'id'));
        $this->assertSame(1, array_count_values(array_column($changes, 'entity'))['accounts']);
    }

    // ---------------- the safe cursor ----------------

    public function test_a_row_that_commits_late_is_not_skipped(): void
    {
        $user = $this->makeUser();
        $account = $this->makeAccount($user);
        Sanctum::actingAs($user);
        $this->postJson('/api/transactions', $this->payload($account, ['name' => 'A']))->assertCreated();

        Carbon::setTestNow('2026-11-19 12:01:00');
        // Writer 1 takes its sequence number first but has not committed yet...
        $lateSeq = Transaction::nextServerSeq();
        // ...writer 2 takes a larger number and commits first.
        $b = $this->postJson('/api/transactions', $this->payload($account, ['name' => 'B']))->assertCreated()->json('data.id');

        $first = $this->getJson('/api/sync/pull?cursor=0')->assertOk();
        $this->assertContains($b, array_column($first->json('data.changes'), 'id'));
        $cursor = $first->json('data.next_cursor');
        $this->assertLessThan($lateSeq, $cursor);   // the cursor did not jump past the number that is still in flight

        // ...now writer 1 commits.
        $lateId = (string) Str::uuid();
        DB::table('transactions')->insert([
            'id' => $lateId, 'user_id' => $user->id, 'version' => 1, 'server_seq' => $lateSeq,
            'created_at' => now(), 'updated_at' => now(),
            'type' => 'expense', 'txn_date' => '2026-11-10', 'name' => 'late', 'amount' => '10.00',
            'payment_method' => 'cash', 'account_id' => $account->id,
        ]);

        $second = $this->getJson("/api/sync/pull?cursor={$cursor}")->assertOk();
        $this->assertContains($lateId, array_column($second->json('data.changes'), 'id'));
    }
}