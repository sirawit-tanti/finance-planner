<?php

namespace Tests\Feature;

use App\Models\Category;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\Feature\Concerns\FinanceFixtures;
use Tests\TestCase;

class ReportApiTest extends TestCase
{
    use RefreshDatabase, FinanceFixtures;

    protected function setUp(): void
    {
        parent::setUp();
        Carbon::setTestNow('2026-11-19 12:00:00');
    }

    private function categoryId($user, string $name): string
    {
        return (string) Category::withoutGlobalScopes()->where('user_id', $user->id)->where('name', $name)->value('id');
    }

    private function tx(array $override): void
    {
        $this->postJson('/api/transactions', $override)->assertCreated();
    }

    public function test_it_requires_authentication_and_a_valid_range(): void
    {
        $this->getJson('/api/reports?from=2026-10&to=2026-11')->assertUnauthorized();

        Sanctum::actingAs($this->makeUser());
        $this->getJson('/api/reports?from=2026-11&to=2026-10')->assertUnprocessable()->assertJsonValidationErrors('to');
        $this->getJson('/api/reports?from=2026-1&to=2026-10')->assertUnprocessable()->assertJsonValidationErrors('from');
        $this->getJson('/api/reports?from=2023-01&to=2026-10')->assertUnprocessable()->assertJsonValidationErrors('to'); // 46 months
        $this->getJson('/api/reports')->assertUnprocessable();
    }

    public function test_monthly_figures_use_two_bases_and_categories_add_up(): void
    {
        $user = $this->makeUser();
        $account = $this->makeAccount($user);
        $card = $this->makeCard($user, $account);
        $food = $this->categoryId($user, 'อาหาร');
        $travel = $this->categoryId($user, 'เดินทาง');
        Sanctum::actingAs($user);

        $cash = ['payment_method' => 'cash', 'account_id' => $account->id];
        $this->tx(['type' => 'income', 'txn_date' => '2026-11-05', 'name' => 'เงินเดือน', 'amount' => '32000', 'payment_method' => 'transfer', 'account_id' => $account->id]);
        $this->tx(['type' => 'expense', 'txn_date' => '2026-11-10', 'name' => 'ข้าว', 'amount' => '600', 'category_id' => $food] + $cash);
        $this->tx(['type' => 'expense', 'txn_date' => '2026-10-10', 'name' => 'ข้าว', 'amount' => '500', 'category_id' => $food] + $cash);
        $this->tx(['type' => 'card_purchase', 'txn_date' => '2026-11-03', 'name' => 'แท็กซี่', 'amount' => '1000', 'category_id' => $travel, 'credit_card_id' => $card->id]);
        $this->tx(['type' => 'card_refund', 'txn_date' => '2026-11-04', 'name' => 'คืน', 'amount' => '200', 'category_id' => $travel, 'credit_card_id' => $card->id]);

        $response = $this->getJson('/api/reports?from=2026-10&to=2026-11')->assertOk();

        $response->assertJsonPath('data.monthly.rows.0.month', '2026-10')
            ->assertJsonPath('data.monthly.rows.0.spending', '500.00')
            ->assertJsonPath('data.monthly.rows.0.net', '-500.00')
            ->assertJsonPath('data.monthly.rows.1.income', '32000.00')
            ->assertJsonPath('data.monthly.rows.1.spending', '1400.00')      // 600 + 1,000 card - 200 refund
            ->assertJsonPath('data.monthly.rows.1.net', '30600.00')
            ->assertJsonPath('data.monthly.rows.1.cash_expense', '600.00')   // card purchases are not cash yet
            ->assertJsonPath('data.monthly.rows.1.cash_out', '600.00')
            ->assertJsonPath('data.monthly.rows.1.cash_net', '31400.00')
            ->assertJsonPath('data.monthly.totals.spending', '1900.00')
            ->assertJsonPath('data.monthly.totals.net', '30100.00');

        $response->assertJsonPath('data.categories.total', '1900.00')
            ->assertJsonPath('data.categories.items.0.name', 'อาหาร')
            ->assertJsonPath('data.categories.items.0.amount', '1100.00')
            ->assertJsonPath('data.categories.items.0.percent', '57.89')
            ->assertJsonPath('data.categories.items.1.name', 'เดินทาง')
            ->assertJsonPath('data.categories.items.1.amount', '800.00')
            ->assertJsonPath('data.categories.items.1.percent', '42.11');

        $response->assertJsonPath('data.range.previous_from', '2026-08')
            ->assertJsonPath('data.range.previous_to', '2026-09')
            ->assertJsonPath('data.comparison.current.income', '32000.00')
            ->assertJsonPath('data.comparison.previous.income', '0.00')
            ->assertJsonPath('data.comparison.delta.income', '32000.00');
    }

    public function test_card_payments_are_cash_out_and_the_card_debt_is_the_latest_statement(): void
    {
        $user = $this->makeUser();
        $account = $this->makeAccount($user);
        $card = $this->makeCard($user, $account);
        Sanctum::actingAs($user);

        $this->tx(['type' => 'card_purchase', 'txn_date' => '2026-11-03', 'name' => 'x', 'amount' => '1000', 'credit_card_id' => $card->id]);
        $statementId = $this->getJson("/api/credit-cards/{$card->id}/statements")->json('data.1.id');
        $this->postJson("/api/statements/{$statementId}/payments", ['account_id' => $account->id, 'payment_date' => '2026-11-19', 'amount' => '300'])->assertCreated();

        $this->getJson('/api/reports?from=2026-11&to=2026-11')
            ->assertOk()
            ->assertJsonPath('data.monthly.rows.0.card_payments', '300.00')
            ->assertJsonPath('data.monthly.rows.0.cash_out', '300.00')
            ->assertJsonPath('data.debt.cards.0.credit_limit', '50000.00')
            ->assertJsonPath('data.debt.cards.0.total_owed', '700.00')
            ->assertJsonPath('data.debt.cards.0.utilization_percent', '1.40');
    }

    public function test_installments_keep_principal_and_interest_apart_and_project_the_debt(): void
    {
        $user = $this->makeUser();
        $account = $this->makeAccount($user);
        Sanctum::actingAs($user);
        $plan = $this->postJson('/api/installments', $this->planPayload($account))->assertCreated();

        $this->getJson('/api/reports?from=2026-11&to=2026-11')
            ->assertOk()
            ->assertJsonPath('data.monthly.rows.0.spending', '30000.00')     // full price on the purchase date
            ->assertJsonPath('data.monthly.rows.0.cash_expense', '0.00')     // but not cash
            ->assertJsonPath('data.debt.installments.remaining_principal', '30000.00')
            ->assertJsonPath('data.debt.installments.remaining_interest', '3600.00')
            ->assertJsonPath('data.debt.installments.interest_paid', '0.00')
            ->assertJsonPath('data.debt.installments.plans.0.remaining_installments', 12)
            ->assertJsonCount(24, 'data.debt.projection')
            ->assertJsonPath('data.debt.projection.0.month', '2026-11')
            ->assertJsonPath('data.debt.projection.0.remaining_principal', '30000.00')
            ->assertJsonPath('data.debt.projection.1.remaining_principal', '27500.00')
            ->assertJsonPath('data.debt.projection.2.remaining_principal', '25000.00')
            ->assertJsonPath('data.debt.projection.12.remaining_principal', '0.00');

        $this->postJson("/api/installments/{$plan->json('data.id')}/payments", [
            'schedule_item_id' => $plan->json('data.schedule.0.id'), 'payment_date' => '2026-11-19',
        ])->assertCreated();

        $this->getJson('/api/reports?from=2026-11&to=2026-11')
            ->assertJsonPath('data.debt.installments.remaining_principal', '27500.00')
            ->assertJsonPath('data.debt.installments.remaining_interest', '3300.00')
            ->assertJsonPath('data.debt.installments.interest_paid', '300.00')
            ->assertJsonPath('data.debt.installments.plans.0.paid_installments', 1)
            ->assertJsonPath('data.monthly.rows.0.installment_interest', '300.00')
            ->assertJsonPath('data.monthly.rows.0.installment_payments', '2800.00')
            ->assertJsonPath('data.monthly.rows.0.cash_out', '2800.00');
    }

    public function test_savings_count_only_what_was_really_saved_and_accumulate(): void
    {
        $user = $this->makeUser();
        $this->makeAccount($user);
        Sanctum::actingAs($user);
        $goal = $this->postJson('/api/savings-goals', ['name' => 'ทริป', 'target_amount' => '60000', 'monthly_amount' => '5000', 'start_date' => '2026-10-01'])->json('data.id');
        $add = fn (string $date, string $amount, string $status) => $this->postJson("/api/savings-goals/{$goal}/contributions", ['contribution_date' => $date, 'amount' => $amount, 'status' => $status])->assertCreated();
        $add('2026-10-10', '15000', 'actual');
        $add('2026-11-10', '5000', 'actual');
        $add('2026-12-10', '9999', 'planned');

        $this->getJson('/api/reports?from=2026-11&to=2026-11')
            ->assertOk()
            ->assertJsonPath('data.savings.goals.0.saved_amount', '20000.00')
            ->assertJsonPath('data.savings.goals.0.percent', '33.33')
            ->assertJsonPath('data.savings.monthly.0.added', '5000.00')
            ->assertJsonPath('data.savings.monthly.0.cumulative', '20000.00');   // 15,000 before the range + 5,000
    }

    public function test_csv_export_has_a_bom_thai_headers_and_defuses_formulas(): void
    {
        $user = $this->makeUser();
        $account = $this->makeAccount($user);
        Sanctum::actingAs($user);
        $evil = $this->postJson('/api/categories', ['name' => '=SUM(1+1)', 'kind' => 'expense'])->assertCreated()->json('data.id');
        $this->tx(['type' => 'expense', 'txn_date' => '2026-11-10', 'name' => 'x', 'amount' => '100', 'category_id' => $evil, 'payment_method' => 'cash', 'account_id' => $account->id]);

        $response = $this->get('/api/reports/export?from=2026-11&to=2026-11&format=csv&section=categories', ['Accept' => 'application/json']);

        $response->assertOk();
        $this->assertStringContainsString('text/csv', (string) $response->headers->get('content-type'));
        $csv = $response->getContent();
        $this->assertStringStartsWith("\xEF\xBB\xBF", $csv);
        $this->assertStringContainsString('หมวดหมู่,ยอดรวม', $csv);
        $this->assertStringContainsString("'=SUM(1+1),100.00,100.00", $csv);
    }

    public function test_csv_needs_a_section_and_xlsx_is_a_real_workbook(): void
    {
        $user = $this->makeUser();
        $this->makeAccount($user);
        Sanctum::actingAs($user);

        $this->getJson('/api/reports/export?from=2026-11&to=2026-11&format=csv')->assertUnprocessable()->assertJsonValidationErrors('section');
        $this->getJson('/api/reports/export?from=2026-11&to=2026-11&format=pdf')->assertUnprocessable()->assertJsonValidationErrors('format');

        $response = $this->get('/api/reports/export?from=2026-11&to=2026-11&format=xlsx');
        $response->assertOk();
        $this->assertStringStartsWith('PK', $response->streamedContent()); // an .xlsx file is a zip
    }
}