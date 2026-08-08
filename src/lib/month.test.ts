import { describe, expect, it } from "vitest";

import {
  InvalidMonthError,
  dateToMonthKey,
  isMonthKey,
  monthKeyToDate,
  monthsBetween,
} from "./month";

describe("isMonthKey", () => {
  it("accepts YYYY-MM", () => {
    expect(isMonthKey("2026-01")).toBe(true);
    expect(isMonthKey("2026-12")).toBe(true);
  });

  it("rejects malformed or impossible months", () => {
    for (const bad of ["2026-00", "2026-13", "2026-1", "26-01", "2026-01-01", "", null]) {
      expect(isMonthKey(bad)).toBe(false);
    }
  });
});

describe("monthKeyToDate / dateToMonthKey", () => {
  it("pins to the first of the month", () => {
    expect(monthKeyToDate("2026-02")).toBe("2026-02-01");
  });

  it("round-trips", () => {
    expect(dateToMonthKey(monthKeyToDate("2026-07"))).toBe("2026-07");
  });

  it("throws on invalid input rather than guessing", () => {
    expect(() => monthKeyToDate("2026-13")).toThrow(InvalidMonthError);
    expect(() => dateToMonthKey("not-a-date")).toThrow(InvalidMonthError);
  });
});

describe("monthsBetween", () => {
  it("is inclusive at both ends", () => {
    expect(monthsBetween("2026-01", "2026-03")).toEqual([
      "2026-01",
      "2026-02",
      "2026-03",
    ]);
  });

  it("handles a single month", () => {
    expect(monthsBetween("2026-05", "2026-05")).toEqual(["2026-05"]);
  });

  it("rolls over the year boundary", () => {
    expect(monthsBetween("2025-11", "2026-02")).toEqual([
      "2025-11",
      "2025-12",
      "2026-01",
      "2026-02",
    ]);
  });

  it("returns nothing when the range is inverted", () => {
    expect(monthsBetween("2026-03", "2026-01")).toEqual([]);
  });
});
