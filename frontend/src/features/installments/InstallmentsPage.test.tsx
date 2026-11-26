import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { setSession } from "../../lib/auth/session";
import { newId } from "../../lib/sync/id";
import { LocalStore } from "../../lib/sync/localStore";
import { MemoryBackend } from "../../lib/sync/memoryBackend";
import { jsonResponse, stubFetch, testUser } from "../../test/mockApi";
import { renderWithProviders } from "../../test/renderApp";
import { REFERENCE_ROWS, seedMirror } from "../../test/seed";
import InstallmentsPage from "./InstallmentsPage";

let store: LocalStore;

const planRow = {
  entity: "installment_plans",
  id: "p1",
  data: {
    name: "ผ่อนโทรศัพท์",
    interest_method: "flat",
    annual_rate_percent: "12.000000",
    price: "30000.00",
    financed_amount: "30000.00",
    term_count: 12,
    frequency: "monthly",
    funding_type: "account",
    account_id: "a1",
    status: "active",
    total_interest: "3600.00",
    total_payable: "33600.00",
  },
};
const itemRows = [1, 2, 3].map((no) => ({
  entity: "installment_schedule_items",
  id: `i${no}`,
  data: {
    plan_id: "p1",
    installment_no: no,
    due_date: `2099-0${no}-10`,
    principal_part: "2500.00",
    interest_part: "300.00",
    fee_part: "0.00",
    total_due: "2800.00",
    status: "pending",
    paid_date: null,
  },
}));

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

const simulation = {
  data: {
    schedule: [
      {
        installment_no: 1,
        due_date: "2026-12-19",
        principal: "2400.00",
        interest: "0.00",
        fee: "0.00",
        total_due: "2400.00",
        remaining_principal: "21600.00",
      },
    ],
    totals: {
      financed_amount: "24000.00",
      principal: "24000.00",
      interest: "0.00",
      fees: "0.00",
      payable: "24000.00",
      monthly_payment: "2400.00",
      effective_annual_rate_percent: "0.0000",
    },
    impact: {
      final_closing_delta: "-2400.00",
      lowest_balance_before: "2300.00",
      lowest_balance_after: "-100.00",
      extra_debt_service: "2400.00",
      extra_interest: "0.00",
      savings_reserved_delta: "0.00",
      new_risk_months: ["2026-12"],
      resolved_risk_months: [],
      months: [
        {
          key: "2026-12",
          closing_before: "10000.00",
          closing_after: "7600.00",
          closing_delta: "-2400.00",
          min_before: "2300.00",
          min_after: "-100.00",
          risk_before: "ok",
          risk_after: "negative",
        },
      ],
    },
  },
};

type Call = { url: string; method: string; body: unknown };
let calls: Call[];

beforeEach(async () => {
  setSession("tok", testUser);
  store = new LocalStore(new MemoryBackend(), newId);
  calls = [];
  stubFetch((url, init) => {
    calls.push({
      url,
      method: init?.method ?? "GET",
      body: init?.body ? JSON.parse(String(init.body)) : null,
    });
    if (url.includes("/api/auth/me")) return jsonResponse({ user: testUser });
    if (url.includes("/api/sync/pull")) return jsonResponse(emptyPull);
    if (url.includes("/api/installments/simulate"))
      return jsonResponse(simulation);
    if (url.includes("/payoff-quote")) {
      return jsonResponse({
        data: {
          remaining_principal: "7500.00",
          remaining_interest: "900.00",
          remaining_fees: "0.00",
          scheduled_remaining: "8400.00",
          interest_discount: "100.00",
          early_fee: "0.00",
          payoff_amount: "8300.00",
          remaining_installments: 3,
        },
      });
    }
    if (
      url.endsWith("/api/installments") ||
      url.includes("/payments") ||
      url.includes("/payoff")
    )
      return jsonResponse({ data: {} }, 201);

    return jsonResponse({ message: "not found" }, 404);
  });
  await seedMirror(store, [...REFERENCE_ROWS, planRow, ...itemRows]);
});

describe("InstallmentsPage", () => {
  it("lists the plans from the local mirror with what is left", async () => {
    renderWithProviders(<InstallmentsPage />, { store });

    const card = within(
      await screen.findByRole("region", { name: "ผ่อนโทรศัพท์" }),
    );
    expect(card.getByText("กำลังผ่อน")).toBeInTheDocument();
    expect(card.getByText(/เหลือ 3 งวด/)).toBeInTheDocument();
    expect(card.getByText("฿8,400.00")).toBeInTheDocument();
    expect(
      card.getByRole("table", { name: "ตารางงวดของ ผ่อนโทรศัพท์" }),
    ).toBeInTheDocument();
  });

  it("pays one installment through the server and asks to sync afterwards", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const user = userEvent.setup();
    renderWithProviders(<InstallmentsPage />, { store });

    await user.click(await screen.findByRole("button", { name: "ชำระงวด 1" }));

    await waitFor(() =>
      expect(
        calls.some((c) => c.url.includes("/api/installments/p1/payments")),
      ).toBe(true),
    );
    const pay = calls.find((c) => c.url.includes("/payments"))!;
    expect(pay.method).toBe("POST");
    expect(pay.body).toMatchObject({ schedule_item_id: "i1" });
    expect((pay.body as { payment_date: string }).payment_date).toMatch(
      /^\d{4}-\d{2}-\d{2}$/,
    );
    await waitFor(() =>
      expect(calls.some((c) => c.url.includes("/api/sync/pull"))).toBe(true),
    );
  });

  it("quotes a payoff with the discount the user typed before confirming", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const user = userEvent.setup();
    renderWithProviders(<InstallmentsPage />, { store });

    await user.click(
      await screen.findByRole("button", { name: "ปิดบัญชีก่อนกำหนด" }),
    );
    const discount = screen.getByLabelText("ส่วนลดดอกเบี้ย (บาท)");
    await user.clear(discount);
    await user.type(discount, "100");
    expect(
      screen.getByRole("button", { name: "ยืนยันปิดบัญชี" }),
    ).toBeDisabled();

    await user.click(screen.getByRole("button", { name: "ดูยอดปิดบัญชี" }));
    expect(await screen.findByText("฿8,300.00")).toBeInTheDocument();
    expect(calls.find((c) => c.url.includes("payoff-quote"))!.url).toContain(
      "interest_discount=100.00",
    );

    await user.click(screen.getByRole("button", { name: "ยืนยันปิดบัญชี" }));
    await waitFor(() =>
      expect(
        calls.some(
          (c) =>
            c.method === "POST" &&
            c.url.endsWith("/api/installments/p1/payoff"),
        ),
      ).toBe(true),
    );
    expect(calls.find((c) => c.url.endsWith("/payoff"))!.body).toMatchObject({
      interest_discount: "100.00",
      early_fee: "0.00",
    });
  });

  it("simulates first, shows the result, and saves exactly what was simulated", async () => {
    const user = userEvent.setup();
    renderWithProviders(<InstallmentsPage />, { store });

    await user.type(
      await screen.findByLabelText("ชื่อสินค้า / รายการ"),
      "โน้ตบุ๊ก",
    );
    await user.type(screen.getByLabelText("ราคาสินค้า (บาท)"), "24000");
    const terms = screen.getByLabelText("จำนวนงวด");
    await user.clear(terms);
    await user.type(terms, "10");
    await user.click(screen.getByRole("button", { name: "คำนวณผลกระทบ" }));

    expect(await screen.findByText("ยอดผ่อนต่องวด")).toBeInTheDocument();
    expect(
      screen.getByRole("region", { name: "ผลการคำนวณ" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/เดือนที่เสี่ยงมากขึ้น/)).toBeInTheDocument();
    expect(
      calls.some(
        (c) => c.url.endsWith("/api/installments") && c.method === "POST",
      ),
    ).toBe(false); // nothing saved yet

    await user.click(
      screen.getByRole("button", { name: "บันทึกเป็นแผนผ่อนจริง" }),
    );

    await waitFor(() =>
      expect(
        calls.some(
          (c) => c.url.endsWith("/api/installments") && c.method === "POST",
        ),
      ).toBe(true),
    );
    const create = calls.find(
      (c) => c.url.endsWith("/api/installments") && c.method === "POST",
    )!;
    expect(create.body).toMatchObject({
      name: "โน้ตบุ๊ก",
      price: "24000.00",
      term_count: 10,
      interest_method: "zero",
      annual_rate_percent: "0",
    });
    expect(
      await screen.findByText("บันทึกแผนผ่อนชำระแล้ว"),
    ).toBeInTheDocument();
  });

  it("editing the form after a simulation clears the result", async () => {
    const user = userEvent.setup();
    renderWithProviders(<InstallmentsPage />, { store });

    await user.type(await screen.findByLabelText("ชื่อสินค้า / รายการ"), "x");
    await user.type(screen.getByLabelText("ราคาสินค้า (บาท)"), "24000");
    await user.click(screen.getByRole("button", { name: "คำนวณผลกระทบ" }));
    await screen.findByText("ยอดผ่อนต่องวด");

    fireEvent.change(screen.getByLabelText("ราคาสินค้า (บาท)"), {
      target: { value: "25000" },
    });

    await waitFor(() =>
      expect(screen.queryByText("ยอดผ่อนต่องวด")).not.toBeInTheDocument(),
    );
    expect(
      screen.queryByRole("button", { name: "บันทึกเป็นแผนผ่อนจริง" }),
    ).not.toBeInTheDocument();
  });

  it("does not call the server when the form is invalid", async () => {
    const user = userEvent.setup();
    renderWithProviders(<InstallmentsPage />, { store });

    await user.click(
      await screen.findByRole("button", { name: "คำนวณผลกระทบ" }),
    );

    expect(
      await screen.findByText("กรุณากรอกชื่อสินค้า/รายการ"),
    ).toBeInTheDocument();
    expect(calls.some((c) => c.url.includes("/simulate"))).toBe(false);
  });
});
