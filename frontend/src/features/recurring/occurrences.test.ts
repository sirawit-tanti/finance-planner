import { describe, expect, it } from "vitest";
import {
  buildOccurrenceItems,
  describeSchedule,
  occurrencesBetween,
  type Schedule,
} from "./occurrences";

const monthly = (day: number, over: Partial<Schedule> = {}): Schedule => ({
  frequency: "monthly",
  dayOfMonth: day,
  weekday: null,
  startDate: "2026-01-01",
  endDate: null,
  ...over,
});
const weekly = (
  frequency: string,
  weekday: number,
  startDate: string,
): Schedule => ({
  frequency,
  dayOfMonth: null,
  weekday,
  startDate,
  endDate: null,
});

describe("occurrencesBetween", () => {
  it("monthly on the 25th", () => {
    expect(occurrencesBetween(monthly(25), "2026-09-20", "2027-01-03")).toEqual(
      ["2026-09-25", "2026-10-25", "2026-11-25", "2026-12-25"],
    );
  });

  it("day 31 is clamped in short months", () => {
    expect(occurrencesBetween(monthly(31), "2026-11-19", "2027-03-01")).toEqual(
      ["2026-11-30", "2026-12-31", "2027-01-31", "2027-02-28"],
    );
  });

  it("nothing before the start date, nothing after the end date", () => {
    expect(
      occurrencesBetween(
        monthly(5, { startDate: "2026-11-20" }),
        "2026-11-19",
        "2027-01-31",
      ),
    ).toEqual(["2026-12-05", "2027-01-05"]);
    expect(
      occurrencesBetween(
        monthly(25, { endDate: "2026-12-31" }),
        "2026-11-19",
        "2027-02-28",
      ),
    ).toEqual(["2026-11-25", "2026-12-25"]);
  });

  it("weekly and biweekly keep their rhythm, even for a rule that started long ago", () => {
    expect(
      occurrencesBetween(
        weekly("weekly", 5, "2024-01-01"),
        "2026-11-19",
        "2026-11-30",
      ),
    ).toEqual(["2026-11-20", "2026-11-27"]);
    expect(
      occurrencesBetween(
        weekly("weekly", 5, "2026-11-01"),
        "2026-11-19",
        "2026-12-05",
      ),
    ).toEqual(["2026-11-20", "2026-11-27", "2026-12-04"]);
    expect(
      occurrencesBetween(
        weekly("biweekly", 5, "2026-11-01"),
        "2026-11-19",
        "2026-12-31",
      ),
    ).toEqual(["2026-11-20", "2026-12-04", "2026-12-18"]);
  });

  it("yearly on its day", () => {
    const yearly: Schedule = {
      frequency: "yearly",
      dayOfMonth: 15,
      weekday: null,
      startDate: "2024-03-10",
      endDate: null,
    };

    expect(occurrencesBetween(yearly, "2026-11-19", "2027-04-30")).toEqual([
      "2027-03-15",
    ]);
  });

  it("an empty or reversed range gives nothing", () => {
    expect(occurrencesBetween(monthly(25), "2026-12-01", "2026-11-01")).toEqual(
      [],
    );
  });
});

describe("buildOccurrenceItems", () => {
  const today = "2026-11-19";

  it("marks which ones have arrived and hides the recorded ones", () => {
    const items = buildOccurrenceItems(
      monthly(25),
      new Set(["2026-10-25"]),
      new Map(),
      today,
    );

    expect(items.map((i) => [i.date, i.due])).toEqual([
      ["2026-09-25", true],
      ["2026-11-25", false],
      ["2026-12-25", false],
    ]);
  });

  it("attaches an override to its occurrence", () => {
    const items = buildOccurrenceItems(
      monthly(25),
      new Set(),
      new Map([
        ["2026-12-25", { id: "o1", amount: "40000.00", skipped: false }],
      ]),
      today,
    );

    expect(items.find((i) => i.date === "2026-12-25")?.override).toEqual({
      id: "o1",
      amount: "40000.00",
      skipped: false,
    });
  });
});

describe("describeSchedule", () => {
  it("describes each frequency in Thai", () => {
    expect(describeSchedule(monthly(25))).toBe("ทุกเดือน วันที่ 25");
    expect(describeSchedule(weekly("weekly", 5, "2026-01-01"))).toBe(
      "ทุกสัปดาห์ วันศุกร์",
    );
    expect(describeSchedule(weekly("biweekly", 1, "2026-01-01"))).toBe(
      "ทุก 2 สัปดาห์ วันจันทร์",
    );
  });
});
