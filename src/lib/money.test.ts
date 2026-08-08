import { describe, expect, it } from "vitest";

import {
  InvalidAmountError,
  centsToAmountString,
  formatCents,
  parseAmountToCents,
} from "./money";

describe("parseAmountToCents", () => {
  it("parses whole amounts", () => {
    expect(parseAmountToCents("4800")).toBe(480_000);
    expect(parseAmountToCents(20_500)).toBe(2_050_000);
  });

  it("parses decimals without floating point drift", () => {
    // parseFloat("4800.10") * 100 is 480009.99999999994.
    expect(parseAmountToCents("4800.10")).toBe(480_010);
    expect(parseAmountToCents("0.07")).toBe(7);
    expect(parseAmountToCents("1.1")).toBe(110);
  });

  it("accepts negatives for refunds and corrections", () => {
    expect(parseAmountToCents("-250.75")).toBe(-25_075);
  });

  it("strips thousands separators", () => {
    expect(parseAmountToCents("20,500.00")).toBe(2_050_000);
  });

  it("rejects anything that is not a 2dp amount", () => {
    for (const bad of ["", "abc", "1.234", "1.2.3", "$50", "1e5", NaN, Infinity]) {
      expect(() => parseAmountToCents(bad as string)).toThrow(InvalidAmountError);
    }
  });
});

describe("centsToAmountString", () => {
  it("round-trips through parseAmountToCents", () => {
    for (const input of ["0.00", "4800.50", "-250.75", "20500.00"]) {
      expect(centsToAmountString(parseAmountToCents(input))).toBe(input);
    }
  });

  it("pads the fractional part", () => {
    expect(centsToAmountString(7)).toBe("0.07");
    expect(centsToAmountString(100)).toBe("1.00");
  });
});

describe("formatCents", () => {
  it("formats for display", () => {
    expect(formatCents(480_000)).toBe("$4,800.00");
    expect(formatCents(-20_000)).toBe("-$200.00");
  });

  it("signs positive values when asked", () => {
    expect(formatCents(50_000, { signed: true })).toBe("+$500.00");
  });
});
