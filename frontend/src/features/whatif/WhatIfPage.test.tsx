import { fireEvent, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { setSession } from "../../lib/auth/session";
import { newId } from "../../lib/sync/id";
import { LocalStore } from "../../lib/sync/localStore";
import { MemoryBackend } from "../../lib/sync/memoryBackend";
import { jsonResponse, stubFetch, testUser } from "../../test/mockApi";
import { renderWithProviders } from "../../test/renderApp";
import { REFERENCE_ROWS, seedMirror } from "../../test/seed";
import WhatIfPage from "./WhatIfPage";

let store: LocalStore;

const summary = (final: string, lowest: string, risk: string[]) => ({
  final_closing: final,
  lowest_balance: lowest,
  risk_months: risk,
});

const runResult = {
  data: {
    from: "2026-11-19",
    horizon_months: 12,
    before: summary("82900.00", "2300.00", []),
    after: summary("52900.00", "-3400.00", ["2026-12"]),
    comparison: {
      final_closing_delta: "-30000.00",
      lowest_balance_before: "2300.00",
      lowest_balance_after: "-3400.00",
      extra_debt_service: "0.00",
      extra_interest: "0.00",
      savings_reserved_delta: "0.00",
      new_risk_months: ["2026-12"],
      resolved_risk_months: [],
      months: [
        {
          key: "2026-12",
          closing_before: "58600.00",
          closing_after: "28600.00",
          closing_delta: "-30000.00",
          min_before: "2300.00",
          min_after: "-3400.00",
          risk_before: "ok",
          risk_after: "negative",
        },
      ],
    },
  },
};

type Call = { url: string; method: string; body: unknown };
let calls: Call[];
let scenarios: { id: string; name: string; changes: unknown[] }[];

beforeEach(async () => {
  setSession("tok", testUser);
  store = new LocalStore(new MemoryBackend(), newId);
  calls = [];
  scenarios = [];
  stubFetch((url, init) => {
    calls.push({
      url,
      method: init?.method ?? "GET",
      body: init?.body ? JSON.parse(String(init.body)) : null,
    });
    if (url.includes("/api/auth/me")) return jsonResponse({ user: testUser });
    if (url.includes("/api/what-if/run")) return jsonResponse(runResult);
    if (url.includes("/api/scenarios") && (init?.method ?? "GET") === "GET")
      return jsonResponse({ data: scenarios });
    if (url.includes("/api/scenarios")) return jsonResponse({ data: {} }, 201);

    return jsonResponse({ message: "not found" }, 404);
  });
  await seedMirror(store, REFERENCE_ROWS);
});

async function addOneOff(user: ReturnType<typeof userEvent.setup>) {
  await user.type(await screen.findByLabelText("ชื่อรายการ"), "ซื้อของใหญ่");
  await user.type(screen.getByLabelText("จำนวนเงิน (บาท)"), "30000");
  fireEvent.change(screen.getByLabelText("วันที่"), {
    target: { value: "2026-12-12" },
  });
  await user.click(screen.getByRole("button", { name: "เพิ่มเข้าการจำลอง" }));
}

describe("WhatIfPage", () => {
  it("builds a list of changes, then runs them on the server and shows before / after", async () => {
    const user = userEvent.setup();
    renderWithProviders(<WhatIfPage />, { store });

    await addOneOff(user);
    expect(
      await screen.findByText(/รายจ่ายครั้งเดียว "ซื้อของใหญ่"/),
    ).toBeInTheDocument();
    expect(calls.some((c) => c.url.includes("/what-if/run"))).toBe(false); // nothing runs until asked

    await user.click(screen.getByRole("button", { name: "รันการจำลอง" }));

    const result = within(
      await screen.findByRole("region", { name: "ผลการจำลอง" }),
    );
    expect(result.getAllByText("-฿30,000.00").length).toBeGreaterThan(0);
    expect(result.getByText(/เดือนที่เสี่ยงมากขึ้น/)).toBeInTheDocument();
    const run = calls.find((c) => c.url.includes("/what-if/run"))!;
    expect(run.body).toMatchObject({
      months: 12,
      changes: [
        {
          type: "add_one_off",
          kind: "expense",
          name: "ซื้อของใหญ่",
          amount: "30000.00",
          date: "2026-12-12",
        },
      ],
    });
  });

  it("does not add an invalid change", async () => {
    const user = userEvent.setup();
    renderWithProviders(<WhatIfPage />, { store });

    await user.click(
      await screen.findByRole("button", { name: "เพิ่มเข้าการจำลอง" }),
    );

    expect(await screen.findByText("กรุณากรอกชื่อรายการ")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "รันการจำลอง" })).toBeDisabled();
  });

  it("removing a change clears the old result", async () => {
    const user = userEvent.setup();
    renderWithProviders(<WhatIfPage />, { store });
    await addOneOff(user);
    await user.click(
      await screen.findByRole("button", { name: "รันการจำลอง" }),
    );
    await screen.findByRole("region", { name: "ผลการจำลอง" });

    await user.click(
      screen.getByRole("button", { name: "ลบการเปลี่ยนแปลงที่ 1" }),
    );

    expect(
      screen.queryByRole("region", { name: "ผลการจำลอง" }),
    ).not.toBeInTheDocument();
  });

  it("shows the server message of a failing change with its position", async () => {
    stubFetch((url, init) => {
      if (url.includes("/api/auth/me")) return jsonResponse({ user: testUser });
      if (url.includes("/api/what-if/run"))
        return jsonResponse(
          {
            message: "x",
            errors: {
              "changes.0.source_id": [
                "รายการที่จ่ายผ่านบัตรเครดิตยังไม่รองรับ",
              ],
            },
          },
          422,
        );
      if (url.includes("/api/scenarios") && (init?.method ?? "GET") === "GET")
        return jsonResponse({ data: [] });

      return jsonResponse({}, 404);
    });
    const user = userEvent.setup();
    renderWithProviders(<WhatIfPage />, { store });
    await addOneOff(user);

    await user.click(
      await screen.findByRole("button", { name: "รันการจำลอง" }),
    );

    expect(
      await screen.findByText(
        "การเปลี่ยนแปลงที่ 1: รายการที่จ่ายผ่านบัตรเครดิตยังไม่รองรับ",
      ),
    ).toBeInTheDocument();
  });

  it("saves the list as a scenario and lists saved scenarios", async () => {
    const user = userEvent.setup();
    scenarios = [
      { id: "s1", name: "ซื้อโทรศัพท์", changes: [{ type: "add_one_off" }] },
    ];
    renderWithProviders(<WhatIfPage />, { store });
    await addOneOff(user);

    expect(await screen.findByText("ซื้อโทรศัพท์")).toBeInTheDocument();
    await user.type(screen.getByLabelText("ชื่อสถานการณ์"), "ซื้อของใหญ่");
    await user.click(
      screen.getByRole("button", { name: "บันทึกสถานการณ์นี้" }),
    );

    const save = await vi_waitForCall(() =>
      calls.find(
        (c) => c.method === "POST" && c.url.endsWith("/api/scenarios"),
      ),
    );
    expect(save.body).toMatchObject({
      name: "ซื้อของใหญ่",
      changes: [{ type: "add_one_off" }],
    });
  });
});

async function vi_waitForCall<T>(find: () => T | undefined): Promise<T> {
  for (let i = 0; i < 50; i++) {
    const found = find();
    if (found !== undefined) return found;
    await new Promise((r) => setTimeout(r, 20));
  }
  throw new Error("the expected request was never made");
}
