import { describe, expect, it } from "vitest";
import { fieldErrors } from "../auth/authSchemas";
import {
  settingsBody,
  settingsFormSchema,
  settingsInitial,
  type SettingsFormValues,
} from "./schemas";

const valid: SettingsFormValues = {
  locale_year: "BE",
  month_start_day: "25",
  default_salary_day: "",
  emergency_fund_amount: "5000",
  forecast_default_months: "12",
};
const errorsOf = (over: Partial<SettingsFormValues>) => {
  const r = settingsFormSchema.safeParse({ ...valid, ...over });

  return r.success ? {} : fieldErrors(r.error);
};

describe("settings form", () => {
  it("accepts valid values and builds the body (an empty salary day becomes null)", () => {
    expect(errorsOf({})).toEqual({});
    expect(settingsBody(valid)).toEqual({
      locale_year: "BE",
      month_start_day: 25,
      default_salary_day: null,
      emergency_fund_amount: "5000.00",
      forecast_default_months: 12,
    });
    expect(
      settingsBody({ ...valid, default_salary_day: "30" }).default_salary_day,
    ).toBe(30);
  });

  it("the financial month starts on day 1-28 (so no month is too short)", () => {
    expect(errorsOf({ month_start_day: "29" }).month_start_day).toBeDefined();
    expect(errorsOf({ month_start_day: "0" }).month_start_day).toBeDefined();
    expect(errorsOf({ month_start_day: "28" })).toEqual({});
  });

  it("checks the other fields", () => {
    expect(
      errorsOf({ default_salary_day: "32" }).default_salary_day,
    ).toBeDefined();
    expect(
      errorsOf({ emergency_fund_amount: "-1" }).emergency_fund_amount,
    ).toBeDefined();
    expect(
      errorsOf({ forecast_default_months: "37" }).forecast_default_months,
    ).toBeDefined();
  });

  it("fills the form from the server settings", () => {
    expect(
      settingsInitial({
        currency: "THB",
        month_start_day: 1,
        default_salary_day: null,
        emergency_fund_amount: "0.00",
        forecast_default_months: 12,
        locale_year: "CE",
      }),
    ).toEqual({
      locale_year: "CE",
      month_start_day: "1",
      default_salary_day: "",
      emergency_fund_amount: "0.00",
      forecast_default_months: "12",
    });
  });
});
