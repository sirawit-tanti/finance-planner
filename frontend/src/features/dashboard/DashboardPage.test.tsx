import { screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { setSession } from "../../lib/auth/session";
import { newId } from "../../lib/sync/id";
import { LocalStore } from "../../lib/sync/localStore";
import { MemoryBackend } from "../../lib/sync/memoryBackend";
import { defaultApi, offlineApi } from "../../test/fixtures";
import { stubFetch, testUser } from "../../test/mockApi";
import { renderWithProviders } from "../../test/renderApp";
import DashboardPage from "./DashboardPage";

beforeEach(() => setSession("tok", testUser));

const region = (name: string) => screen.findByRole("region", { name });

describe("DashboardPage", () => {
  it("shows cash, free money to spend and the emergency fund", async () => {
    stubFetch(defaultApi);
    renderWithProviders(<DashboardPage />);

    expect(
      await screen.findByRole("heading", { name: "ภาพรวมการเงิน" }),
    ).toBeInTheDocument();
    expect(
      within(await region("เงินสดคงเหลือ")).getByText("฿10,000.00"),
    ).toBeInTheDocument();
    expect(
      within(await region("เงินที่ใช้จ่ายได้จริง")).getByText("-฿700.00"),
    ).toBeInTheDocument();
    expect(
      within(await region("เงินสำรองฉุกเฉิน")).getByText("฿3,000.00"),
    ).toBeInTheDocument();
  });

  it("explains where the free-to-spend amount comes from", async () => {
    stubFetch(defaultApi);
    renderWithProviders(<DashboardPage />);

    const card = await region("เงินที่ใช้จ่ายได้จริง");

    expect(within(card).getByText("คำนวณมาจากอะไร")).toBeInTheDocument();
    expect(
      within(card).getByText(/ภาระก่อนเงินเดือนรอบหน้า \(ถึง 25 พ\.ย\. 2569\)/),
    ).toBeInTheDocument();
  });

  it("shows the month summary with totals and the closing balance", async () => {
    stubFetch(defaultApi);
    renderWithProviders(<DashboardPage />);
    await region("เงินสดคงเหลือ");

    const out = screen.getByRole("row", { name: /^รวมเงินออก/ });
    expect(within(out).getByText("฿20,000.00")).toBeInTheDocument();
    const closing = screen.getByRole("row", { name: /^เงินคงเหลือปลายเดือน/ });
    expect(within(closing).getByText("฿22,000.00")).toBeInTheDocument();
    expect(
      screen.getByText(/นับตั้งแต่วันที่ 19 พ\.ย\. 2569/),
    ).toBeInTheDocument();
  });

  it("warns about the months where money runs short", async () => {
    stubFetch(defaultApi);
    renderWithProviders(<DashboardPage />);

    expect(
      await screen.findByText(/เดือนที่เสี่ยงเงินไม่พอ: พ\.ย\. 2569/),
    ).toBeInTheDocument();
  });

  it("lists cards, installments and savings goals", async () => {
    stubFetch(defaultApi);
    renderWithProviders(<DashboardPage />);

    const cards = within(await region("บัตรเครดิต"));
    expect(cards.getByText("ยังไม่ชำระ")).toBeInTheDocument();
    expect(cards.getByText(/ครบกำหนด 25 พ\.ย\. 2569/)).toBeInTheDocument();
    expect(cards.getByText("฿43,800.00")).toBeInTheDocument();

    const installments = within(await region("ผ่อนชำระ"));
    expect(installments.getByText("ผ่อนโทรศัพท์")).toBeInTheDocument();
    expect(
      installments.getByText(/หมดภาระ 10 พ\.ย\. 2570/),
    ).toBeInTheDocument();
    expect(installments.getByText(/เหลือ 12 งวด/)).toBeInTheDocument();

    expect(
      screen.getByRole("progressbar", { name: /ทริปญี่ปุ่น/ }),
    ).toHaveAttribute("aria-valuenow", "25");
  });

  it("shows the saved dashboard, clearly marked, when the server cannot be reached", async () => {
    const store = new LocalStore(new MemoryBackend(), newId);
    stubFetch(defaultApi);
    const first = renderWithProviders(<DashboardPage />, { store });
    await region("เงินสดคงเหลือ");
    await waitFor(async () =>
      expect(await store.getSnapshot("dashboard")).toBeDefined(),
    );
    first.unmount();

    stubFetch(offlineApi);
    renderWithProviders(<DashboardPage />, { store });

    expect(
      await screen.findByText(/ที่บันทึกไว้ในเครื่อง/),
    ).toBeInTheDocument();
    expect(await region("เงินสดคงเหลือ")).toBeInTheDocument();
  });

  it("says when local changes are not in the numbers yet", async () => {
    const store = new LocalStore(new MemoryBackend(), newId);
    await store.enqueue({
      entity: "transactions",
      action: "create",
      entityId: "t1",
      payload: { name: "x", amount: "10.00" },
    });
    stubFetch(defaultApi);

    renderWithProviders(<DashboardPage />, { store });

    expect(
      await screen.findByText(/1 รายการที่ยังไม่ได้ซิงค์/),
    ).toBeInTheDocument();
  });
});
