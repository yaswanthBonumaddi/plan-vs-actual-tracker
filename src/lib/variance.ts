// Pure — no db, no framework. Every number in the report comes from here.
// Rules are written up in the README; the two that bite are that a missing
// actual counts as 0 (so a budgeted category with no spend is -100%, not blank)
// and that variance % is null when plan is 0 rather than NaN or Infinity.

export interface ReportCell {
  categoryId: string;
  categoryName: string;
  /** `YYYY-MM` */
  month: string;
  planCents: number;
  actualCents: number;
}

export interface ReportRow extends ReportCell {
  varianceCents: number;
  /** null when plan is 0 — undefined, not zero. */
  variancePct: number | null;
}

export interface ReportTotals {
  planCents: number;
  actualCents: number;
  varianceCents: number;
  variancePct: number | null;
}

export interface MonthlyNetVariance {
  month: string;
  planCents: number;
  actualCents: number;
  varianceCents: number;
}

export function varianceCents(planCents: number, actualCents: number): number {
  return actualCents - planCents;
}

export function variancePct(
  planCents: number,
  actualCents: number,
): number | null {
  if (planCents === 0) return null;
  // Multiply before dividing: (4800-5000)*100/5000 is exactly -4, whereas
  // (4800-5000)/5000*100 comes out as -4.000000000000001.
  return ((actualCents - planCents) * 100) / planCents;
}

export function computeRow(cell: ReportCell): ReportRow {
  return {
    ...cell,
    varianceCents: varianceCents(cell.planCents, cell.actualCents),
    variancePct: variancePct(cell.planCents, cell.actualCents),
  };
}

export function computeRows(cells: ReportCell[]): ReportRow[] {
  return cells.map(computeRow);
}

export function computeTotals(rows: ReportRow[]): ReportTotals {
  const planCents = rows.reduce((sum, row) => sum + row.planCents, 0);
  const actualCents = rows.reduce((sum, row) => sum + row.actualCents, 0);

  return {
    planCents,
    actualCents,
    varianceCents: varianceCents(planCents, actualCents),
    variancePct: variancePct(planCents, actualCents),
  };
}

// Chart series. Months come from the rows, not the requested range, so we don't
// invent empty months.
export function computeMonthlyNetVariance(
  rows: ReportRow[],
): MonthlyNetVariance[] {
  const byMonth = new Map<string, MonthlyNetVariance>();

  for (const row of rows) {
    const entry = byMonth.get(row.month) ?? {
      month: row.month,
      planCents: 0,
      actualCents: 0,
      varianceCents: 0,
    };

    entry.planCents += row.planCents;
    entry.actualCents += row.actualCents;
    entry.varianceCents += row.varianceCents;
    byMonth.set(row.month, entry);
  }

  return [...byMonth.values()].sort((a, b) => (a.month < b.month ? -1 : 1));
}

export function formatVariancePct(pct: number | null): string {
  if (pct === null) return "—";
  const rounded = Math.round(pct * 100) / 100;
  const sign = rounded > 0 ? "+" : "";
  return `${sign}${rounded.toFixed(2)}%`;
}
