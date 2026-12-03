import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it } from "vitest";
import { AppRoutes } from "../app/AppRoutes";
import { ThemeProvider } from "../components/theme/ThemeProvider";
import { AuthProvider } from "../features/auth/AuthProvider";
import LoginPage from "../features/auth/LoginPage";
import RegisterPage from "../features/auth/RegisterPage";
import CreditCardsPage from "../features/cards/CreditCardsPage";
import DashboardPage from "../features/dashboard/DashboardPage";
import ForecastPage from "../features/forecast/ForecastPage";
import InstallmentsPage from "../features/installments/InstallmentsPage";
import ReportsPage from "../features/reports/ReportsPage";
import SettingsPage from "../features/settings/SettingsPage";
import { SyncProvider } from "../features/sync/SyncProvider";
import TransactionsPage from "../features/transactions/TransactionsPage";
import { setSession } from "../lib/auth/session";
import { newId } from "../lib/sync/id";
import { LocalStore } from "../lib/sync/localStore";
import { MemoryBackend } from "../lib/sync/memoryBackend";
import { a11yViolations } from "./a11y";
import { defaultApi, offlineApi } from "./fixtures";
import { jsonResponse, stubFetch, testUser } from "./mockApi";
import { reportFixture } from "./reportFixture";
import { renderWithProviders } from "./renderApp";
import { REFERENCE_ROWS, seedMirror, txRow } from "./seed";

async function seededStore(
  extra: Parameters<typeof seedMirror>[1] = [],
): Promise<LocalStore> {
  const store = new LocalStore(new MemoryBackend(), newId);
  await seedMirror(store, [...REFERENCE_ROWS, ...extra]);

  return store;
}

describe("accessibility: signed-out pages", () => {
  it("login", async () => {
    stubFetch(() => jsonResponse({}));
    const { container } = renderWithProviders(<LoginPage />);
    await screen.findByRole("heading", { name: "เข้าสู่ระบบ" });

    expect(await a11yViolations(container)).toEqual([]);
  });

  it("register", async () => {
    stubFetch(() => jsonResponse({}));
    const { container } = renderWithProviders(<RegisterPage />);
    await screen.findByRole("heading", { name: "สมัครสมาชิก" });

    expect(await a11yViolations(container)).toEqual([]);
  });
});

describe("accessibility: signed-in pages", () => {
  beforeEach(() => setSession("tok", testUser));

  it("dashboard", async () => {
    stubFetch(defaultApi);
    const { container } = renderWithProviders(<DashboardPage />);
    await screen.findByRole("region", { name: "เงินสดคงเหลือ" });

    expect(await a11yViolations(container)).toEqual([]);
  });

  it("forecast, with a month opened to show its source", async () => {
    const user = userEvent.setup();
    stubFetch(defaultApi);
    const { container } = renderWithProviders(<ForecastPage />);
    const table = await screen.findByRole("table", {
      name: "ตารางพยากรณ์รายเดือน",
    });
    await user.click(table.querySelectorAll("button")[1] as HTMLElement);

    expect(await a11yViolations(container)).toEqual([]);
  });

  it("transactions with the add form open", async () => {
    const user = userEvent.setup();
    stubFetch(offlineApi);
    const { container } = renderWithProviders(<TransactionsPage />, {
      store: await seededStore([txRow("t1")]),
    });
    await user.click(
      await screen.findByRole("button", { name: "เพิ่มรายการ" }),
    );
    await screen.findByRole("form", { name: "เพิ่มรายการ" });

    expect(await a11yViolations(container)).toEqual([]);
  });

  it("credit cards", async () => {
    stubFetch(offlineApi);
    const statement = {
      entity: "credit_card_statements",
      id: "s1",
      data: {
        credit_card_id: "k1",
        cycle_start: "2026-10-06",
        statement_date: "2026-11-05",
        due_date: "2026-11-25",
        statement_amount: "1000.00",
        paid_amount: "0.00",
        min_payment: "300.00",
        interest_charged: "0.00",
        fees_charged: "0.00",
        status: "unpaid",
      },
    };
    const { container } = renderWithProviders(<CreditCardsPage />, {
      store: await seededStore([statement]),
    });
    await screen.findByRole("region", { name: "บัตร A" });

    expect(await a11yViolations(container)).toEqual([]);
  });

  it("installments", async () => {
    stubFetch(offlineApi);
    const plan = {
      entity: "installment_plans",
      id: "p1",
      data: {
        name: "ผ่อนโทรศัพท์",
        interest_method: "flat",
        annual_rate_percent: "12.000000",
        price: "30000.00",
        financed_amount: "30000.00",
        term_count: 12,
        frequency: "monthly",
        funding_type: "account",
        account_id: "a1",
        status: "active",
        total_interest: "3600.00",
        total_payable: "33600.00",
      },
    };
    const item = {
      entity: "installment_schedule_items",
      id: "i1",
      data: {
        plan_id: "p1",
        installment_no: 1,
        due_date: "2099-01-10",
        principal_part: "2500.00",
        interest_part: "300.00",
        fee_part: "0.00",
        total_due: "2800.00",
        status: "pending",
        paid_date: null,
      },
    };
    const { container } = renderWithProviders(<InstallmentsPage />, {
      store: await seededStore([plan, item]),
    });
    await screen.findByRole("region", { name: "ผ่อนโทรศัพท์" });

    expect(await a11yViolations(container)).toEqual([]);
  });

  it("reports", async () => {
    stubFetch((url) =>
      url.includes("/api/reports")
        ? jsonResponse({ data: reportFixture() })
        : defaultApi(url),
    );
    const { container } = renderWithProviders(<ReportsPage />);
    await screen.findByRole("table", { name: "ตารางรายรับรายจ่ายรายเดือน" });

    expect(await a11yViolations(container)).toEqual([]);
  });

  it("settings", async () => {
    const settings = {
      currency: "THB",
      month_start_day: 1,
      default_salary_day: null,
      emergency_fund_amount: "0.00",
      forecast_default_months: 12,
      locale_year: "BE",
    };
    stubFetch((url, init) =>
      url.endsWith("/api/settings") && (init?.method ?? "GET") === "GET"
        ? jsonResponse({ data: settings })
        : offlineApi(url),
    );
    const { container } = renderWithProviders(<SettingsPage />, {
      store: await seededStore(),
    });
    await screen.findByLabelText("ปีที่แสดงในวันที่");

    expect(await a11yViolations(container)).toEqual([]);
  });
});

describe("accessibility: the whole app shell", () => {
  beforeEach(() => setSession("tok", testUser));

  it('layout with the phone "more" menu open', async () => {
    const user = userEvent.setup();
    stubFetch(defaultApi);
    const { container } = render(
      <ThemeProvider>
        <AuthProvider>
          <SyncProvider autoSync={false}>
            <MemoryRouter initialEntries={["/transactions"]}>
              <AppRoutes />
            </MemoryRouter>
          </SyncProvider>
        </AuthProvider>
      </ThemeProvider>,
    );
    await screen.findByRole("heading", { name: "รายการรับ-จ่าย" });
    expect(await a11yViolations(container)).toEqual([]);

    await user.click(screen.getByRole("button", { name: "เพิ่มเติม" }));
    await screen.findByRole("dialog", { name: "เมนูทั้งหมด" });

    expect(await a11yViolations(container)).toEqual([]);
  });
});
