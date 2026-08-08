"use client";

import type { ReportRow, ReportTotals } from "@/lib/variance";
import { formatCents } from "@/lib/money";
import { formatVariancePct } from "@/lib/variance";

function VarianceCell({ cents, pct }: { cents: number; pct: number | null }) {
  // Under plan reads as good, over plan as bad. Colour alone doesn't carry the
  // meaning — the sign is always there too.
  const tone = cents === 0 ? "text-ink" : cents > 0 ? "text-over" : "text-under";

  return (
    <>
      <td className={`tnum px-3 py-2 text-right font-medium ${tone}`}>
        {formatCents(cents, { signed: true })}
      </td>
      <td className={`tnum px-3 py-2 text-right ${tone}`}>
        {pct === null ? (
          <span title="No target set, so a percentage isn't meaningful">—</span>
        ) : (
          formatVariancePct(pct)
        )}
      </td>
    </>
  );
}

export function VarianceTable({
  rows,
  totals,
  lockedMonths,
}: {
  rows: ReportRow[];
  totals: ReportTotals;
  lockedMonths: string[];
}) {
  if (rows.length === 0) {
    return (
      <p className="px-4 py-12 text-center text-sm text-muted">
        Nothing in this range yet. Set a target or log some spend to see it here.
      </p>
    );
  }

  const locked = new Set(lockedMonths);

  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="border-b border-line text-xs uppercase tracking-wide text-muted">
            <th className="px-3 py-2 text-left font-medium">Category</th>
            <th className="px-3 py-2 text-left font-medium">Month</th>
            <th className="px-3 py-2 text-right font-medium">Plan</th>
            <th className="px-3 py-2 text-right font-medium">Actual</th>
            <th className="px-3 py-2 text-right font-medium">Variance</th>
            <th className="px-3 py-2 text-right font-medium">Variance %</th>
          </tr>
        </thead>

        <tbody>
          {rows.map((row, index) => {
            const firstOfGroup = index === 0 || rows[index - 1].categoryId !== row.categoryId;

            return (
              <tr
                key={`${row.categoryId}-${row.month}`}
                className={`border-b border-line/70 ${firstOfGroup ? "" : "[&>td:first-child]:text-transparent"}`}
              >
                <td className="px-3 py-2 font-medium">{row.categoryName}</td>
                <td className="tnum px-3 py-2 text-muted">
                  {row.month}
                  {locked.has(row.month) ? (
                    <span
                      className="ml-2 rounded bg-canvas px-1.5 py-0.5 text-[10px] font-medium uppercase text-muted"
                      title="This month is locked and cannot be edited"
                    >
                      Locked
                    </span>
                  ) : null}
                </td>
                <td className="tnum px-3 py-2 text-right">{formatCents(row.planCents)}</td>
                <td className="tnum px-3 py-2 text-right">{formatCents(row.actualCents)}</td>
                <VarianceCell cents={row.varianceCents} pct={row.variancePct} />
              </tr>
            );
          })}
        </tbody>

        <tfoot>
          <tr className="border-t-2 border-line font-semibold">
            <td className="px-3 py-2" colSpan={2}>
              Total
            </td>
            <td className="tnum px-3 py-2 text-right">{formatCents(totals.planCents)}</td>
            <td className="tnum px-3 py-2 text-right">{formatCents(totals.actualCents)}</td>
            <VarianceCell cents={totals.varianceCents} pct={totals.variancePct} />
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
