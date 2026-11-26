import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { setSession } from "../../lib/auth/session";
import { newId } from "../../lib/sync/id";
import { LocalStore } from "../../lib/sync/localStore";
import { MemoryBackend } from "../../lib/sync/memoryBackend";
import { offlineApi } from "../../test/fixtures";
import { stubFetch, testUser } from "../../test/mockApi";
import { renderWithProviders } from "../../test/renderApp";
import { REFERENCE_ROWS, seedMirror } from "../../test/seed";
import CreditCardsPage from "./CreditCardsPage";

let store: LocalStore;

const statementRow = {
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

beforeEach(async () => {
  setSession("tok", testUser);
  store = new LocalStore(new MemoryBackend(), newId);
  stubFetch(offlineApi);
  await seedMirror(store, [...REFERENCE_ROWS, statementRow]);
});

describe("CreditCardsPage", () => {
  it("shows each card with its bill, balance and due date", async () => {
    renderWithProviders(<CreditCardsPage />, { store });

    const card = within(await screen.findByRole("region", { name: "บัตร A" }));
    expect(card.getByText(/ตัดรอบวันที่ 5/)).toBeInTheDocument();
    expect(card.getByText(/บิลตัดรอบ 5 พ\.ย\. 2569/)).toBeInTheDocument();
    expect(card.getByText(/ครบกำหนดชำระ 25 พ\.ย\. 2569/)).toBeInTheDocument();
    expect(card.getByText("ยังไม่ชำระ")).toBeInTheDocument();
    expect(card.getByRole("button", { name: "ชำระบิล" })).toBeInTheDocument();
  });

  it("a partial payment made offline reduces the balance at once and waits in the outbox", async () => {
    const user = userEvent.setup();
    renderWithProviders(<CreditCardsPage />, { store });

    await user.click(await screen.findByRole("button", { name: "ชำระบิล" }));
    await user.type(screen.getByLabelText("จำนวนเงิน (บาท)"), "300");
    await user.click(screen.getByRole("button", { name: "บันทึกการชำระ" }));

    expect(await screen.findByText("฿700.00")).toBeInTheDocument(); // outstanding
    expect(screen.getByText("ชำระบางส่วน")).toBeInTheDocument();
    expect(
      screen.getByRole("list", { name: "ประวัติการชำระ" }),
    ).toBeInTheDocument();

    const [op] = await store.nextPushBatch(10);
    expect(op).toMatchObject({
      entity: "credit_card_payments",
      action: "create",
    });
    expect(op?.payload).toMatchObject({
      statement_id: "s1",
      account_id: "a1",
      amount: "300.00",
      note: null,
    });
  });

  it('"pay in full" fills in the whole balance', async () => {
    const user = userEvent.setup();
    renderWithProviders(<CreditCardsPage />, { store });

    await user.click(await screen.findByRole("button", { name: "ชำระบิล" }));
    await user.click(screen.getByRole("button", { name: "จ่ายเต็มจำนวน" }));

    expect(screen.getByLabelText("จำนวนเงิน (บาท)")).toHaveValue("1000.00");
    await user.click(screen.getByRole("button", { name: "บันทึกการชำระ" }));

    // "ชำระแล้ว" is also a figure label, so look inside the status badge's region instead.
    const card = within(await screen.findByRole("region", { name: "บัตร A" }));
    await waitFor(() =>
      expect(
        card.queryByRole("button", { name: "ชำระบิล" }),
      ).not.toBeInTheDocument(),
    );
    expect(card.getAllByText("ชำระแล้ว").length).toBeGreaterThanOrEqual(2); // badge + figure label
    expect(
      card.getByText("฿0.00", { selector: "dd span" }),
    ).toBeInTheDocument(); // outstanding is zero
  });

  it("refuses to pay more than is owed and queues nothing", async () => {
    const user = userEvent.setup();
    renderWithProviders(<CreditCardsPage />, { store });

    await user.click(await screen.findByRole("button", { name: "ชำระบิล" }));
    await user.type(screen.getByLabelText("จำนวนเงิน (บาท)"), "1000.01");
    await user.click(screen.getByRole("button", { name: "บันทึกการชำระ" }));

    expect(await screen.findByText(/เกินยอดค้างชำระ/)).toBeInTheDocument();
    expect(await store.counts()).toEqual({ pending: 0, failed: 0 });
  });

  it("a bill that was never issued yet has no pay button", async () => {
    await seedMirror(store, [
      {
        entity: "credit_card_statements",
        id: "s-future",
        data: {
          ...statementRow.data,
          cycle_start: "2099-01-06",
          statement_date: "2099-02-05",
          due_date: "2099-02-25",
          statement_amount: "500.00",
        },
      },
    ]);
    renderWithProviders(<CreditCardsPage />, { store });

    expect(await screen.findByText("ยังไม่ออกบิล")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "ชำระบิล" })).toHaveLength(1); // only the issued one
  });

  it("offers to add an account when there is none", async () => {
    const empty = new LocalStore(new MemoryBackend(), newId);
    renderWithProviders(<CreditCardsPage />, { store: empty });

    expect(
      await screen.findByRole("form", { name: "สร้างบัญชี" }),
    ).toBeInTheDocument();
  });
});
