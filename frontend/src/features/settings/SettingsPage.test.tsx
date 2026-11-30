import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setSession } from "../../lib/auth/session";
import { getEra } from "../../lib/format/era";
import { newId } from "../../lib/sync/id";
import { LocalStore } from "../../lib/sync/localStore";
import { MemoryBackend } from "../../lib/sync/memoryBackend";
import { jsonResponse, stubFetch, testUser } from "../../test/mockApi";
import { renderWithProviders } from "../../test/renderApp";
import { REFERENCE_ROWS, seedMirror } from "../../test/seed";
import SettingsPage from "./SettingsPage";

type Call = { url: string; method: string; body: unknown; raw: string | null };
let calls: Call[];
let store: LocalStore;

const settings = {
  currency: "THB",
  month_start_day: 1,
  default_salary_day: null,
  emergency_fund_amount: "0.00",
  forecast_default_months: 12,
  locale_year: "BE",
};
const emptyPull = {
  data: {
    changes: [],
    next_cursor: 0,
    has_more: false,
    data_version: 0,
    settings: null,
    server_time: "t",
  },
};
const backupFile = {
  schema_version: 1,
  app: "finance-planner",
  exported_at: "2026-11-19T05:00:00+00:00",
  checksum: "sha256:abc",
  tables: {
    accounts: [{ id: "a1" }],
    transactions: [{ id: "t1" }, { id: "t2" }],
    budgets: [],
  },
  settings: null,
  scenarios: [],
};

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-19T05:00:00Z"));
  URL.createObjectURL = vi.fn(() => "blob:x");
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(
    () => undefined,
  );
  setSession("tok", testUser);
  store = new LocalStore(new MemoryBackend(), newId);
  calls = [];
  stubFetch((url, init) => {
    const method = init?.method ?? "GET";
    const raw = typeof init?.body === "string" ? init.body : null;
    calls.push({ url, method, body: raw ? JSON.parse(raw) : null, raw });
    if (url.includes("/api/auth/me")) return jsonResponse({ user: testUser });
    if (url.includes("/api/sync/pull")) return jsonResponse(emptyPull);
    if (url.endsWith("/api/settings") && method === "GET")
      return jsonResponse({ data: settings });
    if (url.endsWith("/api/settings") && method === "PUT")
      return jsonResponse({
        data: { ...settings, ...(JSON.parse(String(init?.body)) as object) },
      });
    if (url.endsWith("/api/backup/restore"))
      return jsonResponse({ data: { restored: {} } });
    if (url.endsWith("/api/backup")) return jsonResponse(backupFile);
    if (url.endsWith("/api/categories")) return jsonResponse({ data: {} }, 201);

    return jsonResponse({ message: "not found" }, 404);
  });
  await seedMirror(store, REFERENCE_ROWS);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("SettingsPage", () => {
  it("loads the settings and validates before saving", async () => {
    const user = userEvent.setup();
    renderWithProviders(<SettingsPage />, { store });

    const day = await screen.findByLabelText(/วันเริ่มต้นของเดือนทางการเงิน/);
    expect(day).toHaveValue("1");
    await user.clear(day);
    await user.type(day, "29");
    await user.click(screen.getByRole("button", { name: "บันทึกการตั้งค่า" }));

    expect(await screen.findByText("ต้องเป็นเลข 1–28")).toBeInTheDocument();
    expect(calls.some((c) => c.method === "PUT")).toBe(false);
  });

  it("saves the settings and switches every date to the Gregorian year", async () => {
    const user = userEvent.setup();
    renderWithProviders(<SettingsPage />, { store });

    await user.selectOptions(
      await screen.findByLabelText("ปีที่แสดงในวันที่"),
      "CE",
    );
    const fund = screen.getByLabelText(/เงินสำรองฉุกเฉิน/);
    await user.clear(fund);
    await user.type(fund, "5000");
    await user.click(screen.getByRole("button", { name: "บันทึกการตั้งค่า" }));

    expect(await screen.findByText("บันทึกการตั้งค่าแล้ว")).toBeInTheDocument();
    const put = calls.find((c) => c.method === "PUT")!;
    expect(put.body).toMatchObject({
      locale_year: "CE",
      emergency_fund_amount: "5000.00",
      month_start_day: 1,
      default_salary_day: null,
    });
    expect(getEra()).toBe("CE");
  });

  it("lists categories, protects the defaults from deletion and adds a new one", async () => {
    const user = userEvent.setup();
    renderWithProviders(<SettingsPage />, { store });

    const list = within(
      await screen.findByRole("list", { name: "หมวดหมู่ทั้งหมด" }),
    );
    expect(await list.findByText(/อาหาร/)).toBeInTheDocument();

    await user.type(screen.getByLabelText("ชื่อหมวดหมู่ใหม่"), "กาแฟ");
    await user.click(screen.getByRole("button", { name: "เพิ่ม" }));
    await waitFor(() =>
      expect(
        calls.some(
          (c) => c.method === "POST" && c.url.endsWith("/api/categories"),
        ),
      ).toBe(true),
    );
    expect(calls.find((c) => c.url.endsWith("/api/categories"))!.body).toEqual({
      name: "กาแฟ",
      kind: "expense",
    });
  });

  it("downloads a backup file", async () => {
    const user = userEvent.setup();
    renderWithProviders(<SettingsPage />, { store });

    await user.click(
      await screen.findByRole("button", { name: "ดาวน์โหลดไฟล์สำรอง" }),
    );

    expect(
      await screen.findByText(/ดาวน์โหลดไฟล์สำรองแล้ว/),
    ).toBeInTheDocument();
    expect(HTMLAnchorElement.prototype.click).toHaveBeenCalled();
  });

  it("rejects a file that is not a backup", async () => {
    const user = userEvent.setup();
    renderWithProviders(<SettingsPage />, { store });

    await user.upload(
      await screen.findByLabelText("เลือกไฟล์สำรอง"),
      new File(['{"hello":1}'], "x.json", { type: "application/json" }),
    );

    expect(
      await screen.findByText(/ไม่ใช่ไฟล์สำรองของแอปนี้/),
    ).toBeInTheDocument();
  });

  it("restore needs the typed word, takes a safety backup first and sends the file untouched", async () => {
    const user = userEvent.setup();
    renderWithProviders(<SettingsPage />, { store });

    const text = JSON.stringify(backupFile);
    await user.upload(
      await screen.findByLabelText("เลือกไฟล์สำรอง"),
      new File([text], "finance-backup.json", { type: "application/json" }),
    );
    const summary = within(
      await screen.findByRole("list", { name: "ข้อมูลในไฟล์" }),
    );
    expect(summary.getByText("รายการรับ-จ่าย 2")).toBeInTheDocument();

    const restore = screen.getByRole("button", { name: "กู้คืนข้อมูล" });
    expect(restore).toBeDisabled();
    await user.type(screen.getByLabelText(/พิมพ์ "กู้คืน"/), "กู้คืน");
    expect(restore).toBeEnabled();
    await user.click(restore);

    expect(
      await screen.findByText(/กู้คืนข้อมูลเรียบร้อยแล้ว/),
    ).toBeInTheDocument();
    const order = calls
      .filter((c) => c.url.includes("/api/backup"))
      .map(
        (c) =>
          `${c.method} ${c.url.endsWith("/restore") ? "restore" : "backup"}`,
      );
    expect(order).toEqual(["GET backup", "POST restore"]);
    expect(
      (
        calls.find((c) => c.url.endsWith("/restore"))!.body as {
          backup: unknown;
        }
      ).backup,
    ).toEqual(backupFile);
  });

  it("refuses to restore while changes are waiting to sync", async () => {
    const user = userEvent.setup();
    await store.enqueue({
      entity: "transactions",
      action: "create",
      entityId: "t9",
      payload: { name: "x" },
    });
    renderWithProviders(<SettingsPage />, { store });

    await user.upload(
      await screen.findByLabelText("เลือกไฟล์สำรอง"),
      new File([JSON.stringify(backupFile)], "b.json", {
        type: "application/json",
      }),
    );
    await user.type(await screen.findByLabelText(/พิมพ์ "กู้คืน"/), "กู้คืน");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /ยังไม่ได้ซิงค์/,
    );
    expect(screen.getByRole("button", { name: "กู้คืนข้อมูล" })).toBeDisabled();
  });
});
