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
import IncomePage from "./IncomePage";

let store: LocalStore;

const salary = {
  entity: "income_sources",
  id: "inc1",
  data: {
    name: "เงินเดือน",
    amount: "32000.00",
    frequency: "monthly",
    pay_day: 25,
    weekday: null,
    start_date: "2026-01-01",
    end_date: null,
    shift_rule: "none",
    account_id: "a1",
    is_active: true,
  },
};

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-19T05:00:00Z"));
  setSession("tok", testUser);
  store = new LocalStore(new MemoryBackend(), newId);
  stubFetch(offlineApi);
  await seedMirror(store, [...REFERENCE_ROWS, salary]);
});

afterEach(() => vi.useRealTimers());

describe("IncomePage", () => {
  it("shows the rule and the occurrences that still need an answer", async () => {
    renderWithProviders(<IncomePage />, { store });

    const card = within(
      await screen.findByRole("region", { name: "เงินเดือน" }),
    );
    expect(card.getByText(/ทุกเดือน วันที่ 25/)).toBeInTheDocument();
    expect(
      card.getByRole("button", { name: "บันทึกรอบ 25 พ.ย. 2569" }),
    ).toBeInTheDocument();
    expect(
      card.getByRole("button", { name: "บันทึกรอบ 25 ต.ค. 2569" }),
    ).toBeInTheDocument(); // arrived, never recorded
  });

  it("records an occurrence as received while offline: it leaves the list and waits in the outbox", async () => {
    const user = userEvent.setup();
    renderWithProviders(<IncomePage />, { store });

    await user.click(
      await screen.findByRole("button", { name: "บันทึกรอบ 25 พ.ย. 2569" }),
    );
    expect(screen.getByLabelText("จำนวนเงินที่ได้รับ (บาท)")).toHaveValue(
      "32000.00",
    );
    await user.click(screen.getByRole("button", { name: "บันทึก" }));

    await vi.waitFor(() =>
      expect(
        screen.queryByRole("button", { name: "บันทึกรอบ 25 พ.ย. 2569" }),
      ).not.toBeInTheDocument(),
    );
    const [op] = await store.nextPushBatch(10);
    expect(op).toMatchObject({ entity: "transactions", action: "create" });
    expect(op?.payload).toMatchObject({
      type: "income",
      amount: "32000.00",
      txn_date: "2026-11-19",
      account_id: "a1",
      income_source_id: "inc1",
      occurrence_date: "2026-11-25",
    });
  });

  it("an occurrence that is already recorded is not offered again", async () => {
    await seedMirror(store, [
      txRow("t9", {
        type: "income",
        name: "เงินเดือน",
        amount: "32000.00",
        income_source_id: "inc1",
        occurrence_date: "2026-11-25",
      }),
    ]);
    renderWithProviders(<IncomePage />, { store });

    const card = within(
      await screen.findByRole("region", { name: "เงินเดือน" }),
    );
    expect(
      await card.findByRole("button", { name: "บันทึกรอบ 25 ธ.ค. 2569" }),
    ).toBeInTheDocument();
    expect(
      card.queryByRole("button", { name: "บันทึกรอบ 25 พ.ย. 2569" }),
    ).not.toBeInTheDocument();
  });

  it("refuses a zero amount and queues nothing", async () => {
    const user = userEvent.setup();
    renderWithProviders(<IncomePage />, { store });

    await user.click(
      await screen.findByRole("button", { name: "บันทึกรอบ 25 พ.ย. 2569" }),
    );
    const amount = screen.getByLabelText("จำนวนเงินที่ได้รับ (บาท)");
    await user.clear(amount);
    await user.type(amount, "0");
    await user.click(screen.getByRole("button", { name: "บันทึก" }));

    expect(
      await screen.findByText(/กรอกจำนวนเงินมากกว่า 0/),
    ).toBeInTheDocument();
    expect(await store.counts()).toEqual({ pending: 0, failed: 0 });
  });

  it("validates a new rule in the browser", async () => {
    const user = userEvent.setup();
    renderWithProviders(<IncomePage />, { store });

    await user.click(
      await screen.findByRole("button", { name: "เพิ่มรายรับประจำ" }),
    );
    await user.click(screen.getByRole("button", { name: "บันทึก" }));

    expect(await screen.findByText("กรุณากรอกชื่อ")).toBeInTheDocument();
    expect(screen.getByText("วันที่ต้องเป็นเลข 1–31")).toBeInTheDocument();
  });

  it("lists planned one-off income", async () => {
    await seedMirror(store, [
      {
        entity: "planned_items",
        id: "pl1",
        data: {
          kind: "income",
          name: "โบนัส",
          amount: "20000.00",
          planned_date: "2026-12-31",
          account_id: "a1",
          category_id: null,
          status: "planned",
        },
      },
    ]);
    renderWithProviders(<IncomePage />, { store });

    expect(await screen.findByText("โบนัส")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "เกิดขึ้นแล้ว โบนัส" }),
    ).toBeInTheDocument();
  });
});
