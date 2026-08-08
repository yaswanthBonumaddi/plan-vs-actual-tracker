// Shapes shared by the API and the browser. Kept free of server imports so the
// client can use them without pulling the database layer into the bundle.

import type { MonthlyNetVariance, ReportRow, ReportTotals } from "./variance";

export interface CategoryDto {
  id: string;
  name: string;
}

export interface PlanDto {
  id: string;
  categoryId: string;
  categoryName: string;
  month: string;
  amountCents: number;
}

export interface Report {
  fromMonth: string;
  toMonth: string;
  rows: ReportRow[];
  totals: ReportTotals;
  monthly: MonthlyNetVariance[];
  lockedMonths: string[];
}

export interface LockDto {
  month: string;
  lockedAt: string;
}
