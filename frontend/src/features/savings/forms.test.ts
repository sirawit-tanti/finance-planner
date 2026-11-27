import { describe, expect, it } from "vitest";
import { fieldErrors } from "../auth/authSchemas";
import {
  contributionPayload,
  contributionSchema,
  goalBody,
  goalFormSchema,
} from "./forms";

const TODAY = "2026-11-19";
const goal = {
  name: " ทริป ",
  target_amount: "60000",
  monthly_amount: "5000",
  start_date: "2026-11-01",
  target_date: "",
};

describe("goal form", () => {
  it("accepts a valid goal and builds the body", () => {
    expect(goalFormSchema.safeParse(goal).success).toBe(true);
    expect(goalBody(goal)).toEqual({
      name: "ทริป",
      target_amount: "60000.00",
      monthly_amount: "5000.00",
      start_date: "2026-11-01",
      target_date: null,
    });
  });

  it("needs a positive target, an optional monthly amount and a sensible target date", () => {
    const errors = (over: object) => {
      const r = goalFormSchema.safeParse({ ...goal, ...over });

      return r.success ? {} : fieldErrors(r.error);
    };

    expect(errors({ target_amount: "0" }).target_amount).toBeDefined();
    expect(errors({ monthly_amount: "0" })).toEqual({});
    expect(errors({ monthly_amount: "-1" }).monthly_amount).toBeDefined();
    expect(errors({ target_date: "2026-10-01" }).target_date).toBeDefined();
    expect(errors({ name: "" }).name).toBeDefined();
  });
});

describe("contribution form", () => {
  const values = {
    amount: "2000",
    contribution_date: "2026-11-19",
    status: "actual",
  };

  it("an actual contribution cannot be in the future, a planned one can", () => {
    expect(contributionSchema(TODAY).safeParse(values).success).toBe(true);
    expect(
      contributionSchema(TODAY).safeParse({
        ...values,
        contribution_date: "2026-11-20",
      }).success,
    ).toBe(false);
    expect(
      contributionSchema(TODAY).safeParse({
        ...values,
        contribution_date: "2026-12-01",
        status: "planned",
      }).success,
    ).toBe(true);
  });

  it("rejects a zero amount and builds a normalized payload", () => {
    expect(
      contributionSchema(TODAY).safeParse({ ...values, amount: "0" }).success,
    ).toBe(false);
    expect(contributionPayload("g1", { ...values, amount: "2000.5" })).toEqual({
      goal_id: "g1",
      contribution_date: "2026-11-19",
      amount: "2000.50",
      status: "actual",
    });
  });
});
