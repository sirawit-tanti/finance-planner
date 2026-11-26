import { describe, expect, it } from "vitest";
import type { MirrorRecord } from "../../lib/sync/types";
import { parseAccounts, parseCards, parseCategories } from "./refs";

const rec = (id: string, data: Record<string, unknown>): MirrorRecord => ({
  entity: "x",
  id,
  version: 1,
  deleted: false,
  dirty: false,
  data: { id, ...data },
});

describe("reference parsing", () => {
  it("hides inactive accounts and sorts by name", () => {
    const accounts = parseAccounts([
      rec("a2", { name: "ออมทรัพย์", type: "savings" }),
      rec("a1", { name: "เงินสด", type: "cash" }),
      rec("a3", { name: "เก่า", is_active: false }),
    ]);

    expect(accounts.map((a) => a.id)).toEqual(["a1", "a2"]);
  });

  it("sorts categories by their order then name", () => {
    const categories = parseCategories([
      rec("c2", { name: "เดินทาง", kind: "expense", sort_order: 2 }),
      rec("c1", { name: "อาหาร", kind: "expense", sort_order: 1 }),
    ]);

    expect(categories.map((c) => c.name)).toEqual(["อาหาร", "เดินทาง"]);
  });

  it("reads the days of a card as numbers", () => {
    const [card] = parseCards([
      rec("k1", {
        name: "บัตร A",
        bank: "KBank",
        statement_day: 5,
        due_day: "25",
        credit_limit: "50000.00",
        pay_account_id: "a1",
      }),
    ]);

    expect(card).toMatchObject({
      statementDay: 5,
      dueDay: 25,
      limit: "50000.00",
      payAccountId: "a1",
      status: "active",
    });
  });

  it("skips rows without a name", () => {
    expect(parseCards([rec("k1", {})])).toEqual([]);
  });
});
