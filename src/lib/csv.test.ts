import { describe, expect, it } from "vitest";

import { parseActualsCsv } from "./csv";

const categories = new Map([
  ["marketing", { id: "c1", name: "Marketing" }],
  ["payroll", { id: "c2", name: "Payroll" }],
]);

const parse = (text: string) => parseActualsCsv(text, categories);

describe("parseActualsCsv", () => {
  it("parses the example from the brief", () => {
    const { rows, errors } = parse(
      ["month,category,amount", "2026-01,Marketing,4800", "2026-01,Payroll,20500", "2026-02,Payroll,19800"].join("\n"),
    );

    expect(errors).toEqual([]);
    expect(rows.map((r) => [r.month, r.categoryName, r.amountCents])).toEqual([
      ["2026-01", "Marketing", 480_000],
      ["2026-01", "Payroll", 2_050_000],
      ["2026-02", "Payroll", 1_980_000],
    ]);
  });

  it("survives a BOM, CRLF line endings and padded cells", () => {
    // Exactly what a file exported from Excel looks like.
    const { rows, errors } = parse("﻿Month, Category , Amount\r\n2026-01, Marketing , 4800.50 \r\n");

    expect(errors).toEqual([]);
    expect(rows[0]).toMatchObject({ month: "2026-01", categoryName: "Marketing", amountCents: 480_050 });
  });

  it("skips blank lines without counting them as rows", () => {
    const { rows, errors } = parse("month,category,amount\n\n2026-01,Payroll,100\n\n");
    expect(errors).toEqual([]);
    expect(rows).toHaveLength(1);
  });

  it("reports the line number of a bad row", () => {
    const { rows, errors } = parse(
      ["month,category,amount", "2026-01,Marketing,100", "2026-13,Marketing,100"].join("\n"),
    );

    expect(rows).toHaveLength(1);
    expect(errors).toEqual([{ line: 3, message: '"2026-13" is not a valid month (expected YYYY-MM)' }]);
  });

  it("names the category it could not find", () => {
    const { errors } = parse("month,category,amount\n2026-01,Widgets,100");
    expect(errors[0].message).toContain('no category named "Widgets"');
  });

  it("matches category names case-insensitively but reports the canonical name", () => {
    const { rows } = parse("month,category,amount\n2026-01,mArKeTiNg,100");
    expect(rows[0].categoryName).toBe("Marketing");
  });

  it("collects every problem on a row rather than stopping at the first", () => {
    const { errors } = parse("month,category,amount\nnope,Widgets,abc");
    expect(errors[0].message).toContain("not a valid month");
    expect(errors[0].message).toContain("no category named");
    expect(errors[0].message).toContain("not a valid amount");
  });

  it("rejects a zero amount", () => {
    const { errors } = parse("month,category,amount\n2026-01,Payroll,0");
    expect(errors[0].message).toContain("amount must not be zero");
  });

  it("accepts negative amounts as refunds", () => {
    const { rows, errors } = parse("month,category,amount\n2026-01,Payroll,-250.75");
    expect(errors).toEqual([]);
    expect(rows[0].amountCents).toBe(-25_075);
  });

  it("rejects an amount with more than two decimals", () => {
    const { errors } = parse("month,category,amount\n2026-01,Payroll,10.999");
    expect(errors[0].message).toContain("not a valid amount");
  });

  it("names every missing column at once", () => {
    const { errors } = parse("month,amount\n2026-01,100");
    expect(errors).toHaveLength(1);
    expect(errors[0].message).toContain("Missing required column: category");
  });

  it("rejects an empty file", () => {
    expect(parse("   ").errors[0].message).toBe("The file is empty.");
  });

  it("rejects a header with no rows under it", () => {
    expect(parse("month,category,amount").errors[0].message).toBe("No rows found under the header.");
  });

  it("allows several rows for the same cell — entries sum", () => {
    const { rows, errors } = parse(
      ["month,category,amount", "2026-01,Marketing,100", "2026-01,Marketing,250"].join("\n"),
    );
    expect(errors).toEqual([]);
    expect(rows).toHaveLength(2);
  });
});
