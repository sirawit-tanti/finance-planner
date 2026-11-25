import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { setSession } from "../../lib/auth/session";
import { newId } from "../../lib/sync/id";
import { LocalStore } from "../../lib/sync/localStore";
import { MemoryBackend } from "../../lib/sync/memoryBackend";
import { defaultApi, offlineApi } from "../../test/fixtures";
import { jsonResponse, stubFetch, testUser } from "../../test/mockApi";
import { renderWithProviders } from "../../test/renderApp";
import ForecastPage from "./ForecastPage";

beforeEach(() => setSession("tok", testUser));

const table = () =>
  screen.findByRole("table", { name: "ตารางพยากรณ์รายเดือน" });
const requestedUrls = (mock: ReturnType<typeof stubFetch>): string[] =>
  mock.mock.calls.map((call) => String(call[0]));

describe("ForecastPage", () => {
  it("shows a table with one row per month and its risk", async () => {
    stubFetch(defaultApi);
    renderWithProviders(<ForecastPage />);

    expect(
      await screen.findByRole("heading", { name: "พยากรณ์เงินสด" }),
    ).toBeInTheDocument();
    await table();

    const november = screen.getByRole("row", { name: /^พ\.ย\. 2569/ });
    expect(within(november).getByText("(บางส่วน)")).toBeInTheDocument();
    expect(within(november).getByText("฿2,300.00")).toBeInTheDocument(); // lowest balance of the month
    expect(within(november).getByText("ต่ำกว่าเงินสำรอง")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /ธ\.ค\. 2569/ }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /ม\.ค\. 2570/ }),
    ).toBeInTheDocument();
  });

  it("shows the key figures of the whole range", async () => {
    stubFetch(defaultApi);
    renderWithProviders(<ForecastPage />);

    expect(
      within(
        await screen.findByRole("region", { name: "เงินคงเหลือสิ้นสุดช่วง" }),
      ).getByText("฿70,100.00"),
    ).toBeInTheDocument();
    expect(
      within(screen.getByRole("region", { name: "ดอกเบี้ยผ่อนรวม" })).getByText(
        "฿300.00",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/เดือนที่เสี่ยงเงินไม่พอ: พ\.ย\. 2569/),
    ).toBeInTheDocument();
  });

  it("opens the source of a month: every event, with interest kept apart", async () => {
    const user = userEvent.setup();
    stubFetch(defaultApi);
    renderWithProviders(<ForecastPage />);
    const t = await table();

    await user.click(within(t).getByRole("button", { name: /ธ\.ค\. 2569/ }));

    expect(await screen.findByText("ผ่อนโทรศัพท์ งวด 1")).toBeInTheDocument();
    expect(screen.getByText(/ดอกเบี้ย ฿300\.00/)).toBeInTheDocument();
    expect(screen.getByText(/เงินต้น ฿2,500\.00/)).toBeInTheDocument();
    expect(screen.getByText("ออม: ทริปญี่ปุ่น")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /ธ\.ค\. 2569/ })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
  });

  it("asks the server for the chosen range", async () => {
    const user = userEvent.setup();
    const fetchMock = stubFetch(defaultApi);
    renderWithProviders(<ForecastPage />);
    await table();
    expect(
      requestedUrls(fetchMock).some((u) =>
        u.includes("/api/forecast?months=12"),
      ),
    ).toBe(true);

    await user.click(screen.getByRole("button", { name: "3 เดือน" }));

    await waitFor(() =>
      expect(
        requestedUrls(fetchMock).some((u) =>
          u.includes("/api/forecast?months=3"),
        ),
      ).toBe(true),
    );
  });

  it('"next month" shows only the second month and hides the whole-range summary', async () => {
    const user = userEvent.setup();
    stubFetch(defaultApi);
    renderWithProviders(<ForecastPage />);
    await table();

    await user.click(screen.getByRole("button", { name: "เดือนถัดไป" }));

    await waitFor(() =>
      expect(
        screen.queryByRole("button", { name: /พ\.ย\. 2569/ }),
      ).not.toBeInTheDocument(),
    );
    expect(
      screen.getByRole("button", { name: /ธ\.ค\. 2569/ }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("region", { name: "เงินคงเหลือสิ้นสุดช่วง" }),
    ).not.toBeInTheDocument();
  });

  it("validates a custom range before asking the server", async () => {
    const user = userEvent.setup();
    const fetchMock = stubFetch(defaultApi);
    renderWithProviders(<ForecastPage />);
    await table();

    await user.click(screen.getByRole("button", { name: "กำหนดเอง" }));
    const months = await screen.findByLabelText(/จำนวนเดือน/);
    await user.clear(months);
    await user.type(months, "0");
    await user.click(screen.getByRole("button", { name: "แสดงผล" }));

    expect(await screen.findByText(/ต้องเป็นเลข 1/)).toBeInTheDocument();

    await user.clear(months);
    await user.type(months, "6");
    await user.click(screen.getByRole("button", { name: "แสดงผล" }));

    await waitFor(() =>
      expect(requestedUrls(fetchMock).some((u) => u.includes("months=6"))).toBe(
        true,
      ),
    );
  });

  it("shows the saved forecast, clearly marked, when the server cannot be reached", async () => {
    const store = new LocalStore(new MemoryBackend(), newId);
    stubFetch(defaultApi);
    const first = renderWithProviders(<ForecastPage />, { store });
    await table();
    await waitFor(async () =>
      expect(await store.getSnapshot("forecast:today:12")).toBeDefined(),
    );
    first.unmount();

    stubFetch(offlineApi);
    renderWithProviders(<ForecastPage />, { store });

    expect(
      await screen.findByText(/ที่บันทึกไว้ในเครื่อง/),
    ).toBeInTheDocument();
    expect(await table()).toBeInTheDocument();
  });

  it("shows an error with a retry button when there is nothing saved", async () => {
    stubFetch((url) =>
      url.includes("/api/forecast")
        ? jsonResponse({ message: "boom" }, 500)
        : defaultApi(url),
    );
    renderWithProviders(<ForecastPage />);

    expect(
      await screen.findByText("เซิร์ฟเวอร์ขัดข้อง กรุณาลองใหม่ภายหลัง"),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "ลองใหม่" })).toBeInTheDocument();
  });
});
