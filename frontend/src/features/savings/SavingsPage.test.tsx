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
import { REFERENCE_ROWS, seedMirror } from "../../test/seed";
import SavingsPage from "./SavingsPage";

let store: LocalStore;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-19T05:00:00Z"));
  setSession("tok", testUser);
  store = new LocalStore(new MemoryBackend(), newId);
  stubFetch(offlineApi);
  await seedMirror(store, [
    ...REFERENCE_ROWS,
    {
      entity: "savings_goals",
      id: "g1",
      data: {
        name: "ทริปญี่ปุ่น",
        target_amount: "60000.00",
        monthly_amount: "5000.00",
        start_date: "2026-11-01",
        target_date: null,
        is_active: true,
      },
    },
    {
      entity: "savings_contributions",
      id: "sc1",
      data: {
        goal_id: "g1",
        contribution_date: "2026-11-10",
        amount: "15000.00",
        status: "actual",
      },
    },
  ]);
});

afterEach(() => vi.useRealTimers());

describe("SavingsPage", () => {
  it("shows progress, the months left and the history", async () => {
    renderWithProviders(<SavingsPage />, { store });

    const goal = within(
      await screen.findByRole("region", { name: "ทริปญี่ปุ่น" }),
    );
    expect(goal.getByText(/ความคืบหน้า 25\.00%/)).toBeInTheDocument();
    expect(goal.getByText(/อีกประมาณ 9 เดือน/)).toBeInTheDocument();
    expect(
      goal.getByRole("progressbar", { name: "ความคืบหน้า ทริปญี่ปุ่น" }),
    ).toHaveAttribute("aria-valuenow", "25");
    expect(
      goal.getByRole("list", { name: "ประวัติการออมของ ทริปญี่ปุ่น" }),
    ).toBeInTheDocument();
  });

  it("adds money to a goal while offline: progress moves at once and the change waits in the outbox", async () => {
    const user = userEvent.setup();
    renderWithProviders(<SavingsPage />, { store });

    await user.click(
      await screen.findByRole("button", { name: "เติมเงินออม ทริปญี่ปุ่น" }),
    );
    await user.type(screen.getByLabelText("จำนวนเงินที่ออม (บาท)"), "5000");
    await user.click(screen.getByRole("button", { name: "บันทึกเงินออม" }));

    expect(await screen.findByText(/ความคืบหน้า 33\.33%/)).toBeInTheDocument();
    const [op] = await store.nextPushBatch(10);
    expect(op).toMatchObject({
      entity: "savings_contributions",
      action: "create",
    });
    expect(op?.payload).toMatchObject({
      goal_id: "g1",
      amount: "5000.00",
      status: "actual",
      contribution_date: "2026-11-19",
    });
  });

  it("refuses a future date for money already saved", async () => {
    const user = userEvent.setup();
    renderWithProviders(<SavingsPage />, { store });

    await user.click(
      await screen.findByRole("button", { name: "เติมเงินออม ทริปญี่ปุ่น" }),
    );
    await user.type(screen.getByLabelText("จำนวนเงินที่ออม (บาท)"), "5000");
    await user.clear(screen.getByLabelText("วันที่"));
    await user.type(screen.getByLabelText("วันที่"), "2026-12-01");
    await user.click(screen.getByRole("button", { name: "บันทึกเงินออม" }));

    expect(
      await screen.findByText("เงินออมที่ออมแล้วต้องไม่ลงวันที่อนาคต"),
    ).toBeInTheDocument();
    expect(await store.counts()).toEqual({ pending: 0, failed: 0 });
  });

  it("deleting a contribution lowers the progress and queues a delete", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const user = userEvent.setup();
    renderWithProviders(<SavingsPage />, { store });

    await user.click(
      await screen.findByRole("button", {
        name: /ลบการออมวันที่ 10 พ\.ย\. 2569/,
      }),
    );

    expect(await screen.findByText(/ความคืบหน้า 0\.00%/)).toBeInTheDocument();
    const [op] = await store.nextPushBatch(10);
    expect(op).toMatchObject({
      entity: "savings_contributions",
      action: "delete",
      entityId: "sc1",
    });
  });
});
