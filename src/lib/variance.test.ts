import { describe, expect, it } from "vitest";

import {
  computeMonthlyNetVariance,
  computeRow,
  computeRows,
  computeTotals,
  formatVariancePct,
  variancePct,
  type ReportCell,
} from "./variance";

const cell = (over: Partial<ReportCell> = {}): ReportCell => ({
  categoryId: "c1",
  categoryName: "Marketing",
  month: "2026-01",
  planCents: 500_000,
  actualCents: 480_000,
  ...over,
});

describe("variance sign convention", () => {
  it("reports under plan as negative", () => {
    const row = computeRow(cell({ planCents: 500_000, actualCents: 480_000 }));
    expect(row.varianceCents).toBe(-20_000);
    expect(row.variancePct).toBe(-4);
  });

  it("reports over plan as positive", () => {
    const row = computeRow(cell({ planCents: 2_000_000, actualCents: 2_050_000 }));
    expect(row.varianceCents).toBe(50_000);
    expect(row.variancePct).toBe(2.5);
  });

  it("reports exactly on plan as zero", () => {
    const row = computeRow(cell({ planCents: 500_000, actualCents: 500_000 }));
    expect(row.varianceCents).toBe(0);
    expect(row.variancePct).toBe(0);
  });
});

describe("plan = 0", () => {
  it("returns null rather than NaN or Infinity", () => {
    expect(variancePct(0, 0)).toBeNull();
    expect(variancePct(0, 150_000)).toBeNull();
  });

  it("still reports the variance in cents", () => {
    // Spend logged against a category that was never budgeted. The row is real
    // and must appear in the report; only the percentage is undefined.
    const row = computeRow(cell({ planCents: 0, actualCents: 150_000 }));
    expect(row.varianceCents).toBe(150_000);
    expect(row.variancePct).toBeNull();
  });

  it("never produces NaN for any actual when plan is 0", () => {
    for (const actual of [-100, 0, 1, 999_999_999]) {
      expect(variancePct(0, actual)).toBeNull();
    }
  });
});

describe("missing actual", () => {
  it("treats a budgeted category with no spend as 0, giving -100%", () => {
    const row = computeRow(cell({ month: "2026-02", actualCents: 0 }));
    expect(row.varianceCents).toBe(-500_000);
    expect(row.variancePct).toBe(-100);
  });
});

describe("floating point", () => {
  it("keeps the percentage exact by multiplying before dividing", () => {
    // The naive (actual - plan) / plan * 100 gives -4.000000000000001 here.
    expect(variancePct(500_000, 480_000)).toBe(-4);
    expect(variancePct(2_000_000, 1_980_000)).toBe(-1);
    expect(variancePct(300, 290)).toBeCloseTo(-3.3333333, 6);
  });
});

describe("the assignment's sample data", () => {
  // Reproduces the table in the brief exactly, with a missing actual read as 0.
  const rows = computeRows([
    cell({ month: "2026-01", categoryName: "Marketing", planCents: 500_000, actualCents: 480_000 }),
    cell({ month: "2026-01", categoryName: "Payroll", categoryId: "c2", planCents: 2_000_000, actualCents: 2_050_000 }),
    cell({ month: "2026-02", categoryName: "Marketing", planCents: 500_000, actualCents: 0 }),
    cell({ month: "2026-02", categoryName: "Payroll", categoryId: "c2", planCents: 2_000_000, actualCents: 1_980_000 }),
  ]);

  it("matches the published variances", () => {
    expect(
      rows.map((r) => [r.month, r.categoryName, r.varianceCents, r.variancePct]),
    ).toEqual([
      ["2026-01", "Marketing", -20_000, -4],
      ["2026-01", "Payroll", 50_000, 2.5],
      ["2026-02", "Marketing", -500_000, -100],
      ["2026-02", "Payroll", -20_000, -1],
    ]);
  });

  it("matches the published variance percentages once formatted", () => {
    expect(rows.map((r) => formatVariancePct(r.variancePct))).toEqual([
      "-4.00%",
      "+2.50%",
      "-100.00%",
      "-1.00%",
    ]);
  });

  it("totals the range correctly", () => {
    const totals = computeTotals(rows);
    expect(totals.planCents).toBe(5_000_000);
    expect(totals.actualCents).toBe(4_510_000);
    expect(totals.varianceCents).toBe(-490_000);
    expect(totals.variancePct).toBe(-9.8);
  });

  it("groups net variance by month for the chart", () => {
    expect(computeMonthlyNetVariance(rows)).toEqual([
      { month: "2026-01", planCents: 2_500_000, actualCents: 2_530_000, varianceCents: 30_000 },
      { month: "2026-02", planCents: 2_500_000, actualCents: 1_980_000, varianceCents: -520_000 },
    ]);
  });
});

describe("formatVariancePct", () => {
  it("renders an em dash when the percentage is undefined", () => {
    expect(formatVariancePct(null)).toBe("—");
  });

  it("rounds to 2dp and signs positive values", () => {
    expect(formatVariancePct(2.5)).toBe("+2.50%");
    expect(formatVariancePct(-3.33333)).toBe("-3.33%");
    expect(formatVariancePct(0)).toBe("0.00%");
  });
});
