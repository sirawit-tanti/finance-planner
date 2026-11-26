import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { setSession } from "../../lib/auth/session";
import { newId } from "../../lib/sync/id";
import { LocalStore } from "../../lib/sync/localStore";
import { MemoryBackend } from "../../lib/sync/memoryBackend";
import { offlineApi } from "../../test/fixtures";
import { stubFetch, testUser } from "../../test/mockApi";
import { renderWithProviders } from "../../test/renderApp";
import { REFERENCE_ROWS, seedMirror, txRow } from "../../test/seed";
import TransactionsPage from "./TransactionsPage";

let store: LocalStore;

beforeEach(() => {
  setSession("tok", testUser);
  store = new LocalStore(new MemoryBackend(), newId);
  stubFetch(offlineApi); // the server is unreachable: everything the user does stays in the outbox
});

describe("TransactionsPage", () => {
  it("lists the transactions from the local mirror", async () => {
    await seedMirror(store, [
      ...REFERENCE_ROWS,
      txRow("t1"),
      txRow("t2", {
        type: "income",
        name: "เงินเดือน",
        amount: "32000.00",
        payment_method: "transfer",
      }),
    ]);

    renderWithProviders(<TransactionsPage />, { store });

    expect(await screen.findByText("ข้าวมันไก่")).toBeInTheDocument();
    expect(screen.getByText("฿60.00")).toBeInTheDocument();
    expect(screen.getByText("฿32,000.00")).toBeInTheDocument();
    expect(screen.getByText("2 รายการ")).toBeInTheDocument();
  });

  it('adds a transaction while offline: it shows at once, marked "รอซิงค์", and waits in the outbox', async () => {
    const user = userEvent.setup();
    await seedMirror(store, REFERENCE_ROWS);
    renderWithProviders(<TransactionsPage />, { store });

    await user.click(
      await screen.findByRole("button", { name: "เพิ่มรายการ" }),
    );
    await user.type(screen.getByLabelText("ชื่อรายการ"), "กาแฟ");
    await user.type(screen.getByLabelText("จำนวนเงิน (บาท)"), "85.5");
    await user.click(screen.getByRole("button", { name: "บันทึก" }));

    expect(await screen.findByText("กาแฟ")).toBeInTheDocument();
    expect(screen.getByText("฿85.50")).toBeInTheDocument();
    expect(screen.getByText("รอซิงค์")).toBeInTheDocument();
    await waitFor(async () =>
      expect(await store.counts()).toEqual({ pending: 1, failed: 0 }),
    );

    const [op] = await store.nextPushBatch(10);
    expect(op).toMatchObject({ entity: "transactions", action: "create" });
    expect(op?.payload).toMatchObject({
      name: "กาแฟ",
      amount: "85.50",
      type: "expense",
      payment_method: "cash",
      account_id: "a1",
      credit_card_id: null,
    });
  });

  it("does not queue anything when the form is invalid", async () => {
    const user = userEvent.setup();
    await seedMirror(store, REFERENCE_ROWS);
    renderWithProviders(<TransactionsPage />, { store });

    await user.click(
      await screen.findByRole("button", { name: "เพิ่มรายการ" }),
    );
    await user.click(screen.getByRole("button", { name: "บันทึก" }));

    expect(await screen.findByText("กรุณากรอกชื่อรายการ")).toBeInTheDocument();
    expect(screen.getByText(/กรอกจำนวนเงินมากกว่า 0/)).toBeInTheDocument();
    expect(await store.counts()).toEqual({ pending: 0, failed: 0 });
  });

  it("a card purchase needs a card and carries no account", async () => {
    const user = userEvent.setup();
    await seedMirror(store, REFERENCE_ROWS);
    renderWithProviders(<TransactionsPage />, { store });

    await user.click(
      await screen.findByRole("button", { name: "เพิ่มรายการ" }),
    );
    await user.selectOptions(screen.getByLabelText("ประเภท"), "card_purchase");
    expect(screen.queryByLabelText("บัญชี")).not.toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText("บัตรเครดิต"), "k1");
    await user.type(screen.getByLabelText("ชื่อรายการ"), "ช้อปปิ้ง");
    await user.type(screen.getByLabelText("จำนวนเงิน (บาท)"), "1000");
    await user.click(screen.getByRole("button", { name: "บันทึก" }));

    await screen.findByText("ช้อปปิ้ง");
    const [op] = await store.nextPushBatch(10);
    expect(op?.payload).toMatchObject({
      type: "card_purchase",
      credit_card_id: "k1",
      account_id: null,
      payment_method: "credit_card",
    });
  });

  it("deletes a transaction: it disappears and a delete waits in the outbox", async () => {
    const user = userEvent.setup();
    vi.spyOn(window, "confirm").mockReturnValue(true);
    await seedMirror(store, [...REFERENCE_ROWS, txRow("t1")]);
    renderWithProviders(<TransactionsPage />, { store });

    await user.click(
      await screen.findByRole("button", { name: "ลบ ข้าวมันไก่" }),
    );

    await waitFor(() =>
      expect(screen.queryByText("ข้าวมันไก่")).not.toBeInTheDocument(),
    );
    const [op] = await store.nextPushBatch(10);
    expect(op).toMatchObject({
      action: "delete",
      entityId: "t1",
      baseVersion: 1,
    });
  });

  it("edits a transaction and queues an update based on the row version", async () => {
    const user = userEvent.setup();
    await seedMirror(store, [...REFERENCE_ROWS, txRow("t1")]);
    renderWithProviders(<TransactionsPage />, { store });

    await user.click(
      await screen.findByRole("button", { name: "แก้ไข ข้าวมันไก่" }),
    );
    const amount = screen.getByLabelText("จำนวนเงิน (บาท)");
    await user.clear(amount);
    await user.type(amount, "75");
    await user.click(screen.getByRole("button", { name: "บันทึก" }));

    expect(await screen.findByText("฿75.00")).toBeInTheDocument();
    const [op] = await store.nextPushBatch(10);
    expect(op).toMatchObject({
      action: "update",
      entityId: "t1",
      baseVersion: 1,
    });
    expect(op?.payload).toMatchObject({ amount: "75.00" });
  });

  it("the full-price record of an installment purchase cannot be edited or deleted here", async () => {
    await seedMirror(store, [
      ...REFERENCE_ROWS,
      txRow("t1", { name: "ผ่อนโทรศัพท์", installment_plan_id: "p1" }),
    ]);
    renderWithProviders(<TransactionsPage />, { store });

    expect(await screen.findByText("ผ่อนโทรศัพท์")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "แก้ไข ผ่อนโทรศัพท์" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "ลบ ผ่อนโทรศัพท์" }),
    ).not.toBeInTheDocument();
    expect(screen.getByText(/ซื้อแบบผ่อน/)).toBeInTheDocument();
  });

  it("filters by month and can clear the filter", async () => {
    const user = userEvent.setup();
    await seedMirror(store, [
      ...REFERENCE_ROWS,
      txRow("t1", { name: "พฤศจิกายน", txn_date: "2026-11-10" }),
      txRow("t2", { name: "ตุลาคม", txn_date: "2026-10-15" }),
    ]);
    renderWithProviders(<TransactionsPage />, { store });
    await screen.findByText("พฤศจิกายน");

    fireEvent.change(screen.getByLabelText("เดือน"), {
      target: { value: "2026-10" },
    });

    expect(await screen.findByText("ตุลาคม")).toBeInTheDocument();
    expect(screen.queryByText("พฤศจิกายน")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "ล้างตัวกรอง" }));
    expect(await screen.findByText("พฤศจิกายน")).toBeInTheDocument();
  });

  it("asks for an account first when there is none", async () => {
    renderWithProviders(<TransactionsPage />, { store });

    expect(
      await screen.findByRole("form", { name: "สร้างบัญชี" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "เพิ่มรายการ" }),
    ).not.toBeInTheDocument();
  });
});
