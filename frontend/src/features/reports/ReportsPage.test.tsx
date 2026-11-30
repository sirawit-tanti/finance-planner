import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setSession } from "../../lib/auth/session";
import { newId } from "../../lib/sync/id";
import { LocalStore } from "../../lib/sync/localStore";
import { MemoryBackend } from "../../lib/sync/memoryBackend";
import { offlineApi } from "../../test/fixtures";
import { jsonResponse, stubFetch, testUser } from "../../test/mockApi";
import { reportFixture } from "../../test/reportFixture";
import { renderWithProviders } from "../../test/renderApp";
import ReportsPage from "./ReportsPage";

let urls: string[];

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-19T05:00:00Z"));
  URL.createObjectURL = vi.fn(() => "blob:x");
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(
    () => undefined,
  );
  setSession("tok", testUser);
  urls = [];
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function serve() {
  stubFetch((url) => {
    urls.push(url);
    if (url.includes("/api/auth/me")) return jsonResponse({ user: testUser });
    if (url.includes("/api/reports/export"))
      return new Response("x", { status: 200 });
    if (url.includes("/api/reports"))
      return jsonResponse({ data: reportFixture() });

    return jsonResponse({ message: "not found" }, 404);
  });
}

describe("ReportsPage", () => {
  it("asks for the last 6 calendar months by default and shows the monthly table with totals", async () => {
    serve();
    renderWithProviders(<ReportsPage />);

    const table = within(
      await screen.findByRole("table", { name: "ตารางรายรับรายจ่ายรายเดือน" }),
    );
    expect(
      urls.some((u) => u.includes("/api/reports?from=2026-06&to=2026-11")),
    ).toBe(true);
    expect(
      table.getByRole("row", { name: /^ต\.ค\. 2569/ }),
    ).toBeInTheDocument();
    expect(table.getByRole("row", { name: /^รวม/ })).toBeInTheDocument();
    expect(table.getAllByText("฿1,900.00").length).toBeGreaterThan(0);
  });

  it("shows categories with their share, the card debt, the interest and the savings", async () => {
    serve();
    renderWithProviders(<ReportsPage />);

    const categories = within(
      await screen.findByRole("table", { name: "ตารางค่าใช้จ่ายตามหมวดหมู่" }),
    );
    expect(categories.getByText("57.89%")).toBeInTheDocument();
    expect(
      within(
        screen.getByRole("table", { name: "ตารางหนี้บัตรเครดิต" }),
      ).getByText("1.40%"),
    ).toBeInTheDocument();
    expect(
      within(
        screen.getByRole("table", { name: "ตารางภาระผ่อนชำระ" }),
      ).getByText("กำลังผ่อน"),
    ).toBeInTheDocument();
    expect(screen.getByText(/ดอกเบี้ยที่จ่ายแล้วทั้งหมด/)).toBeInTheDocument();
    expect(
      within(screen.getByRole("table", { name: "ตารางเป้าหมายออม" })).getByText(
        "33.33%",
      ),
    ).toBeInTheDocument();
  });

  it("validates a custom range before asking the server", async () => {
    const user = userEvent.setup();
    serve();
    renderWithProviders(<ReportsPage />);
    await screen.findByRole("table", { name: "ตารางรายรับรายจ่ายรายเดือน" });
    const before = urls.length;

    await user.clear(screen.getByLabelText("ตั้งแต่เดือน"));
    await user.click(screen.getByRole("button", { name: "แสดงรายงาน" }));

    expect(
      await screen.findByText("กรุณาเลือกเดือนเริ่มต้น"),
    ).toBeInTheDocument();
    expect(urls.length).toBe(before);
  });

  it("a preset asks for that many months", async () => {
    const user = userEvent.setup();
    serve();
    renderWithProviders(<ReportsPage />);
    await screen.findByRole("table", { name: "ตารางรายรับรายจ่ายรายเดือน" });

    await user.click(screen.getByRole("button", { name: "12 เดือนล่าสุด" }));

    await waitFor(() =>
      expect(urls.some((u) => u.includes("from=2025-12&to=2026-11"))).toBe(
        true,
      ),
    );
  });

  it("exports one report as CSV and everything as Excel through the server", async () => {
    const user = userEvent.setup();
    serve();
    renderWithProviders(<ReportsPage />);
    await screen.findByRole("table", { name: "ตารางรายรับรายจ่ายรายเดือน" });

    await user.click(
      screen.getByRole("button", { name: "ส่งออก CSV monthly" }),
    );
    await waitFor(() =>
      expect(
        urls.some(
          (u) => u.includes("format=csv") && u.includes("section=monthly"),
        ),
      ).toBe(true),
    );

    await user.click(screen.getByRole("button", { name: /ส่งออก Excel/ }));
    await waitFor(() =>
      expect(urls.some((u) => u.includes("format=xlsx"))).toBe(true),
    );
    expect(HTMLAnchorElement.prototype.click).toHaveBeenCalledTimes(2);
  });

  it("shows the saved report, clearly marked, when the server cannot be reached", async () => {
    const store = new LocalStore(new MemoryBackend(), newId);
    serve();
    const first = renderWithProviders(<ReportsPage />, { store });
    await screen.findByRole("table", { name: "ตารางรายรับรายจ่ายรายเดือน" });
    await waitFor(async () =>
      expect(await store.getSnapshot("report:2026-06:2026-11")).toBeDefined(),
    );
    first.unmount();

    stubFetch(offlineApi);
    renderWithProviders(<ReportsPage />, { store });

    expect(
      await screen.findByText(/ที่บันทึกไว้ในเครื่อง/),
    ).toBeInTheDocument();
    expect(
      await screen.findByRole("table", { name: "ตารางรายรับรายจ่ายรายเดือน" }),
    ).toBeInTheDocument();
    // expect(screen.getByRole("button", { name: /ส่งออก Excel/ })).toBeDisabled();
  });
});
