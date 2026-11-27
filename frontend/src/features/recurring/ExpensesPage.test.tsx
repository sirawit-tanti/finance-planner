import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setSession } from "../../lib/auth/session";
import { newId } from "../../lib/sync/id";
import { LocalStore } from "../../lib/sync/localStore";
import { MemoryBackend } from "../../lib/sync/memoryBackend";
import { offlineApi } from "../../test/fixtures";
import { stubFetch, testUser } from "../../test/mockApi";
import { renderWithProviders } from "../../test/renderApp";
import { REFERENCE_ROWS, seedMirror, txRow } from "../../test/seed";
import ExpensesPage from "./ExpensesPage";

let store: LocalStore;

const electricity = {
  entity: "recurring_expenses",
  id: "ex1",
  data: {
    name: "ค่าไฟ",
    amount: "1500.00",
    frequency: "monthly",
    due_day: 5,
    weekday: null,
    start_date: "2026-01-01",
    end_date: null,
    shift_rule: "none",
    category_id: "c-food",
    payment_method: "transfer",
    account_id: "a1",
    credit_card_id: null,
    is_variable: true,
    note: null,
    is_active: true,
  },
};

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-19T05:00:00Z"));
  setSession("tok", testUser);
  store = new LocalStore(new MemoryBackend(), newId);
  stubFetch(offlineApi);
  await seedMirror(store, [...REFERENCE_ROWS, electricity]);
});

afterEach(() => vi.useRealTimers());

describe("ExpensesPage", () => {
  it("shows the rule, marks a variable bill and lists the occurrences", async () => {
    renderWithProviders(<ExpensesPage />, { store });

    const card = within(await screen.findByRole("region", { name: "ค่าไฟ" }));
    expect(card.getByText(/ยอดเปลี่ยนทุกเดือน/)).toBeInTheDocument();
    expect(
      card.getByRole("button", { name: "บันทึกรอบ 5 พ.ย. 2569" }),
    ).toBeInTheDocument();
    expect(
      card.getByRole("button", { name: "บันทึกรอบ 5 ธ.ค. 2569" }),
    ).toBeInTheDocument();
  });

  it("records the real amount of a variable bill while offline", async () => {
    const user = userEvent.setup();
    renderWithProviders(<ExpensesPage />, { store });

    await user.click(
      await screen.findByRole("button", { name: "บันทึกรอบ 5 พ.ย. 2569" }),
    );
    const amount = screen.getByLabelText("จำนวนเงินที่จ่ายจริง (บาท)");
    expect(amount).toHaveValue("1500.00"); // the estimate
    await user.clear(amount);
    await user.type(amount, "1632.5");
    await user.click(screen.getByRole("button", { name: "บันทึก" }));

    await vi.waitFor(() =>
      expect(
        screen.queryByRole("button", { name: "บันทึกรอบ 5 พ.ย. 2569" }),
      ).not.toBeInTheDocument(),
    );
    const [op] = await store.nextPushBatch(10);
    expect(op).toMatchObject({ entity: "transactions", action: "create" });
    expect(op?.payload).toMatchObject({
      type: "expense",
      amount: "1632.50",
      payment_method: "transfer",
      account_id: "a1",
      credit_card_id: null,
      recurring_expense_id: "ex1",
      occurrence_date: "2026-11-05",
      category_id: "c-food",
    });
  });

  it("adjusting a round needs the server, so it is disabled offline", async () => {
    Object.defineProperty(window.navigator, "onLine", {
      value: false,
      configurable: true,
    });
    try {
      renderWithProviders(<ExpensesPage />, { store });

      expect(
        await screen.findByRole("button", { name: "ปรับรอบ 5 ธ.ค. 2569" }),
      ).toBeDisabled();
      expect(
        screen.getByRole("button", { name: "บันทึกรอบ 5 ธ.ค. 2569" }),
      ).toBeEnabled(); // recording still works
    } finally {
      Object.defineProperty(window.navigator, "onLine", {
        value: true,
        configurable: true,
      });
    }
  });

  it("shows a budget that is exceeded, counting spending that is not synced yet", async () => {
    await seedMirror(store, [
      {
        entity: "budgets",
        id: "b1",
        data: {
          category_id: "c-food",
          month: null,
          amount: "1000.00",
          warn_percent: 80,
        },
      },
      txRow("t1", {
        category_id: "c-food",
        amount: "1200.00",
        txn_date: "2026-11-10",
      }),
    ]);
    renderWithProviders(<ExpensesPage />, { store });

    const budgets = within(
      await screen.findByRole("region", { name: "งบประมาณรายเดือน" }),
    );
    expect(await budgets.findByText("เกินงบ")).toBeInTheDocument();
    expect(
      budgets.getByText(/มี 1 หมวดที่ใกล้เต็มหรือเกินงบ/),
    ).toBeInTheDocument();
    expect(budgets.getByText(/\(120\.00%\)/)).toBeInTheDocument();
  });

  it("a card-paid rule needs a card in the form", async () => {
    const user = userEvent.setup();
    renderWithProviders(<ExpensesPage />, { store });

    await user.click(
      await screen.findByRole("button", { name: "เพิ่มรายจ่ายประจำ" }),
    );
    await user.selectOptions(
      screen.getByLabelText("วิธีชำระเงิน"),
      "credit_card",
    );
    expect(screen.queryByLabelText("บัญชีที่ตัดชำระ")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "บันทึก" }));

    expect(await screen.findByText("กรุณากรอกชื่อ")).toBeInTheDocument();
  });
});
