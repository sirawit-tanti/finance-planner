import { describe, expect, it } from "vitest";
import {
  changeErrorLines,
  describeChange,
  EMPTY_VALUES,
  validateChange,
  type ChangeValues,
} from "./changes";

const v = (over: Partial<ChangeValues>): ChangeValues => ({
  ...EMPTY_VALUES,
  ...over,
});

describe("validateChange", () => {
  it("builds a one-off expense with a normalized amount", () => {
    expect(
      validateChange(
        "add_one_off",
        v({ name: " ซื้อของ ", amount: "30000.5", date: "2026-12-12" }),
      ),
    ).toEqual({
      ok: true,
      body: {
        type: "add_one_off",
        kind: "expense",
        name: "ซื้อของ",
        amount: "30000.50",
        date: "2026-12-12",
      },
    });
  });

  it("reports each bad field of a one-off", () => {
    const result = validateChange(
      "add_one_off",
      v({ name: "", amount: "0", date: "2026-02-30" }),
    );

    expect(result.ok).toBe(false);
    if (!result.ok)
      expect(Object.keys(result.errors).sort()).toEqual([
        "amount",
        "date",
        "name",
      ]);
  });

  it("a monthly saving has an optional start date, sent only when given", () => {
    expect(
      validateChange(
        "add_monthly_saving",
        v({ name: "ออม", monthly_amount: "1000" }),
      ),
    ).toEqual({
      ok: true,
      body: {
        type: "add_monthly_saving",
        name: "ออม",
        monthly_amount: "1000.00",
      },
    });
    expect(
      validateChange(
        "add_monthly_saving",
        v({ name: "ออม", monthly_amount: "1000", start_date: "2027-01-01" }),
      ),
    ).toMatchObject({
      ok: true,
      body: { start_date: "2027-01-01" },
    });
  });

  it("removing and changing need a chosen item; changing also needs an amount", () => {
    expect(validateChange("remove_source", v({ source_id: "" })).ok).toBe(
      false,
    );
    expect(
      validateChange(
        "remove_source",
        v({ source_id: "x", from_date: "2026-12-01" }),
      ),
    ).toMatchObject({
      ok: true,
      body: {
        source_type: "recurring_expense",
        source_id: "x",
        from_date: "2026-12-01",
      },
    });
    expect(
      validateChange(
        "set_amount",
        v({ source_type: "income_source", source_id: "x", amount: "" }),
      ).ok,
    ).toBe(false);
    expect(
      validateChange(
        "set_amount",
        v({ source_type: "income_source", source_id: "x", amount: "35000" }),
      ),
    ).toMatchObject({
      ok: true,
      body: { amount: "35000.00" },
    });
  });

  it("a payoff never assumes a discount: it defaults to 0.00", () => {
    expect(
      validateChange("payoff_plan", v({ plan_id: "p1", date: "2027-02-01" })),
    ).toEqual({
      ok: true,
      body: {
        type: "payoff_plan",
        plan_id: "p1",
        date: "2027-02-01",
        interest_discount: "0.00",
        early_fee: "0.00",
      },
    });
  });
});

describe("describeChange", () => {
  const lookup = (type: string, id: string) =>
    id === "x"
      ? "ค่าผ่อนบ้าน"
      : type === "installment_plan" && id === "p1"
        ? "ผ่อนโทรศัพท์"
        : null;

  it("describes each kind in Thai", () => {
    expect(
      describeChange(
        {
          type: "add_one_off",
          kind: "expense",
          name: "ซื้อของ",
          amount: "30000.00",
          date: "2026-12-12",
        },
        lookup,
      ),
    ).toBe('รายจ่ายครั้งเดียว "ซื้อของ" ฿30,000.00 วันที่ 12 ธ.ค. 2569');
    expect(
      describeChange(
        {
          type: "remove_source",
          source_type: "recurring_expense",
          source_id: "x",
          from_date: "2026-12-01",
        },
        lookup,
      ),
    ).toBe('ยกเลิก รายจ่ายประจำ "ค่าผ่อนบ้าน" ตั้งแต่ 1 ธ.ค. 2569');
    expect(
      describeChange(
        { type: "payoff_plan", plan_id: "p1", date: "2027-02-01" },
        lookup,
      ),
    ).toBe('ปิดบัญชีผ่อน "ผ่อนโทรศัพท์" วันที่ 1 ก.พ. 2570');
    expect(
      describeChange(
        {
          type: "add_installment",
          name: "โน้ตบุ๊ก",
          price: "24000.00",
          term_count: 10,
        },
        lookup,
      ),
    ).toBe('เพิ่มผ่อน "โน้ตบุ๊ก" ราคา ฿24,000.00 10 งวด');
  });

  it("does not break when the item no longer exists", () => {
    expect(
      describeChange(
        {
          type: "remove_source",
          source_type: "income_source",
          source_id: "gone",
        },
        lookup,
      ),
    ).toContain("ไม่พบรายการ");
  });
});

describe("changeErrorLines", () => {
  it("numbers the server messages by position, in order", () => {
    expect(
      changeErrorLines({
        "changes.1.amount": "b",
        "changes.0.date": "a",
        other: "c",
      }),
    ).toEqual(["c", "การเปลี่ยนแปลงที่ 1: a", "การเปลี่ยนแปลงที่ 2: b"]);
  });
});
