import { sql } from "drizzle-orm";

import { db } from "@/db";
import { monthKeyToDate } from "@/lib/month";
import {
  computeMonthlyNetVariance,
  computeRows,
  computeTotals,
  type MonthlyNetVariance,
  type ReportCell,
  type ReportRow,
  type ReportTotals,
} from "@/lib/variance";
import { listLocks } from "./locks";

export interface Report {
  fromMonth: string;
  toMonth: string;
  rows: ReportRow[];
  totals: ReportTotals;
  monthly: MonthlyNetVariance[];
  lockedMonths: string[];
}

interface RawCell {
  category_id: string;
  category_name: string;
  month: string;
  plan_cents: string | number;
  actual_cents: string | number;
}

/**
 * FULL OUTER JOIN, not a LEFT JOIN from plans: plan and actual are independently
 * sparse. A category that was spent against but never budgeted has no plan row,
 * and dropping it would understate the report.
 *
 * Written as SQL rather than assembled in TypeScript so the aggregation happens
 * once in the database instead of pulling every entry over the wire.
 */
export async function getReport(
  userId: string,
  fromMonth: string,
  toMonth: string,
): Promise<Report> {
  const from = monthKeyToDate(fromMonth);
  const to = monthKeyToDate(toMonth);

  const result = await db.execute(sql`
    WITH planned AS (
      SELECT category_id, month, amount_cents AS plan_cents
      FROM plans
      WHERE user_id = ${userId} AND month >= ${from} AND month <= ${to}
    ), spent AS (
      SELECT category_id, month, SUM(amount_cents) AS actual_cents
      FROM actuals
      WHERE user_id = ${userId} AND month >= ${from} AND month <= ${to}
      GROUP BY category_id, month
    )
    SELECT
      c.id   AS category_id,
      c.name AS category_name,
      to_char(COALESCE(planned.month, spent.month), 'YYYY-MM') AS month,
      COALESCE(planned.plan_cents, 0)  AS plan_cents,
      COALESCE(spent.actual_cents, 0)  AS actual_cents
    FROM planned
    FULL OUTER JOIN spent
      ON spent.category_id = planned.category_id
     AND spent.month = planned.month
    JOIN categories c
      ON c.id = COALESCE(planned.category_id, spent.category_id)
    ORDER BY c.name ASC, month ASC
  `);

  // SUM() over bigint comes back as a string, so cents are parsed explicitly
  // rather than trusted to arrive as numbers.
  const raw = result.rows as unknown as RawCell[];

  const cells: ReportCell[] = raw.map((row) => ({
    categoryId: row.category_id,
    categoryName: row.category_name,
    month: row.month,
    planCents: Number(row.plan_cents),
    actualCents: Number(row.actual_cents),
  }));

  const rows = computeRows(cells);
  const locks = await listLocks(userId);

  return {
    fromMonth,
    toMonth,
    rows,
    totals: computeTotals(rows),
    monthly: computeMonthlyNetVariance(rows),
    lockedMonths: locks
      .map((l) => l.month)
      .filter((m) => m >= fromMonth && m <= toMonth),
  };
}
