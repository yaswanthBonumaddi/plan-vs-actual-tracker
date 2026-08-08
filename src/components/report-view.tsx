"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { api, del, post } from "@/lib/client";
import type { CategoryDto, Report } from "@/lib/dto";
import { formatCents } from "@/lib/money";
import { monthsBetween } from "@/lib/month";
import { CategoryManager } from "./category-manager";
import { EntryDialog, type EntryKind } from "./entry-dialog";
import { ImportDialog } from "./import-dialog";
import { NetVarianceChart } from "./net-variance-chart";
import { Banner, Button, Card, Field, Input, Spinner } from "./ui";
import { VarianceTable } from "./variance-table";

function currentYearRange() {
  const year = new Date().getFullYear();
  return { from: `${year}-01`, to: `${year}-12` };
}

export function ReportView() {
  const initial = useMemo(() => currentYearRange(), []);
  const [from, setFrom] = useState(initial.from);
  const [to, setTo] = useState(initial.to);
  const [report, setReport] = useState<Report | null>(null);
  const [categories, setCategories] = useState<CategoryDto[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [dialog, setDialog] = useState<EntryKind | null>(null);
  const [importing, setImporting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const reload = useCallback(() => setRefreshKey((key) => key + 1), []);

  useEffect(() => {
    // `cancelled` guards against an earlier range's response landing after a
    // later one and overwriting it.
    let cancelled = false;

    (async () => {
      try {
        const [next, cats] = await Promise.all([
          api<Report>(`/api/report?from=${from}&to=${to}`),
          api<{ categories: CategoryDto[] }>("/api/categories"),
        ]);
        if (cancelled) return;
        setReport(next);
        setCategories(cats.categories);
        setError(null);
      } catch (caught) {
        if (!cancelled) setError((caught as Error).message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [from, to, refreshKey]);

  async function toggleLock(month: string, locked: boolean) {
    try {
      if (locked) await del(`/api/locks/${month}`);
      else await post("/api/locks", { month });
      setError(null);
      reload();
    } catch (caught) {
      setError((caught as Error).message);
    }
  }

  const months = useMemo(() => (from <= to ? monthsBetween(from, to) : []), [from, to]);
  const lockedSet = new Set(report?.lockedMonths ?? []);

  return (
    <div className="space-y-4">
      <Card className="flex flex-wrap items-end justify-between gap-4 p-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-40">
            <Field label="From">
              <Input type="month" value={from} onChange={(e) => setFrom(e.target.value)} />
            </Field>
          </div>
          <div className="w-40">
            <Field label="To">
              <Input type="month" value={to} onChange={(e) => setTo(e.target.value)} />
            </Field>
          </div>
          {from > to ? (
            <p className="pb-1.5 text-xs text-over">Start must not be after end.</p>
          ) : null}
        </div>

        <div className="flex gap-2">
          <Button onClick={() => setImporting(true)} disabled={categories.length === 0}>
            Import CSV
          </Button>
          <Button onClick={() => setDialog("plan")} disabled={categories.length === 0}>
            Set target
          </Button>
          <Button
            variant="primary"
            onClick={() => setDialog("actual")}
            disabled={categories.length === 0}
          >
            Log spend
          </Button>
        </div>
      </Card>

      {error ? <Banner tone="error">{error}</Banner> : null}
      {notice ? <Banner tone="info">{notice}</Banner> : null}

      {loading ? (
        <Spinner label="Loading report" />
      ) : report ? (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <Summary label="Planned" value={formatCents(report.totals.planCents)} />
            <Summary label="Actual" value={formatCents(report.totals.actualCents)} />
            <Summary
              label="Variance"
              value={formatCents(report.totals.varianceCents, { signed: true })}
              tone={report.totals.varianceCents > 0 ? "over" : "under"}
            />
          </div>

          <Card className="p-4">
            <h2 className="mb-3 text-sm font-semibold">Net variance by month</h2>
            <NetVarianceChart data={report.monthly} />
          </Card>

          <Card>
            <VarianceTable
              rows={report.rows}
              totals={report.totals}
              lockedMonths={report.lockedMonths}
            />
          </Card>

          <CategoryManager categories={categories} onCreated={reload} />

          <Card className="p-4">
            <h2 className="text-sm font-semibold">Period locks</h2>
            <p className="mt-0.5 text-xs text-muted">
              A locked month is read-only. The API rejects edits to it, not just the buttons here.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {months.map((month) => {
                const locked = lockedSet.has(month);
                return (
                  <button
                    key={month}
                    onClick={() => toggleLock(month, locked)}
                    title={locked ? `Unlock ${month}` : `Lock ${month}`}
                    className={`tnum rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                      locked
                        ? "border-ink/20 bg-ink text-white hover:bg-ink/80"
                        : "border-line bg-surface text-muted hover:border-ink/30 hover:text-ink"
                    }`}
                  >
                    {month} {locked ? "· locked" : ""}
                  </button>
                );
              })}
            </div>
          </Card>
        </>
      ) : null}

      {dialog ? (
        <EntryDialog
          kind={dialog}
          categories={categories}
          defaultMonth={from}
          onClose={() => setDialog(null)}
          onSaved={() => {
            setDialog(null);
            reload();
          }}
        />
      ) : null}

      {importing ? (
        <ImportDialog
          onClose={() => setImporting(false)}
          onImported={(imported) => {
            setImporting(false);
            setNotice(`Imported ${imported} ${imported === 1 ? "entry" : "entries"}.`);
            reload();
          }}
        />
      ) : null}
    </div>
  );
}

function Summary({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: "over" | "under";
}) {
  const color = tone === "over" ? "text-over" : tone === "under" ? "text-under" : "text-ink";

  return (
    <Card className="p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-muted">{label}</p>
      <p className={`tnum mt-1 text-2xl font-semibold ${color}`}>{value}</p>
    </Card>
  );
}
