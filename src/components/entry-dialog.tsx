"use client";

import { useEffect, useState } from "react";

import { api, patch, post } from "@/lib/client";
import type { CategoryDto, PlanDto } from "@/lib/dto";
import { centsToAmountString, formatCents } from "@/lib/money";
import { isMonthKey } from "@/lib/month";
import { Banner, Button, Field, Input, Select } from "./ui";

export type EntryKind = "plan" | "actual";

export function EntryDialog({
  kind,
  categories,
  defaultMonth,
  onClose,
  onSaved,
}: {
  kind: EntryKind;
  categories: CategoryDto[];
  defaultMonth: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? "");
  const [month, setMonth] = useState(defaultMonth);
  const [note, setNote] = useState("");
  const [monthPlans, setMonthPlans] = useState<PlanDto[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  // A cell holds at most one target, so setting one where a target already
  // exists is an edit. Without this the only route to an existing target is a
  // DUPLICATE_PLAN error telling you to edit it, with no way to do so.
  useEffect(() => {
    if (kind !== "plan" || !isMonthKey(month)) return;

    let cancelled = false;

    (async () => {
      try {
        const { plans } = await api<{ plans: PlanDto[] }>(`/api/plans?from=${month}&to=${month}`);
        if (!cancelled) setMonthPlans(plans);
      } catch {
        if (!cancelled) setMonthPlans([]);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [kind, month]);

  const existing =
    kind === "plan" ? (monthPlans.find((plan) => plan.categoryId === categoryId) ?? null) : null;

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // Read the amount off the form so the field can reset itself via `key` when
    // the selected cell changes, instead of being synced by an effect.
    const amount = String(new FormData(event.currentTarget).get("amount") ?? "");

    setBusy(true);
    setError(null);

    try {
      if (existing) {
        await patch(`/api/plans/${existing.id}`, { amount });
      } else if (kind === "plan") {
        await post("/api/plans", { categoryId, month, amount });
      } else {
        await post("/api/actuals", { categoryId, month, amount, ...(note ? { note } : {}) });
      }
      onSaved();
    } catch (caught) {
      setError((caught as Error).message);
      setBusy(false);
    }
  }

  const title =
    kind === "actual" ? "Log actual spend" : existing ? "Edit target" : "Set a monthly target";
  const submitLabel =
    kind === "actual" ? "Log spend" : existing ? "Update target" : "Save target";

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/30 p-4 sm:items-center"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="w-full max-w-md rounded-lg border border-line bg-surface p-5 shadow-lg"
      >
        <h2 className="text-base font-semibold">{title}</h2>
        <p className="mt-0.5 text-xs text-muted">
          {kind === "actual"
            ? "Entries add up — log spend as often as you like."
            : "One target per category per month."}
        </p>

        <form onSubmit={submit} className="mt-4 space-y-3">
          <Field label="Category">
            <Select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} required>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Month">
            <Input type="month" value={month} onChange={(e) => setMonth(e.target.value)} required />
          </Field>

          <Field
            label="Amount"
            hint={
              existing
                ? `Replacing the current target of ${formatCents(existing.amountCents)}.`
                : "Up to 2 decimal places, e.g. 4800.50"
            }
          >
            <Input
              key={existing?.id ?? `new:${categoryId}:${month}`}
              name="amount"
              inputMode="decimal"
              placeholder="0.00"
              defaultValue={existing ? centsToAmountString(existing.amountCents) : ""}
              required
            />
          </Field>

          {kind === "actual" ? (
            <Field label="Note (optional)">
              <Input value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />
            </Field>
          ) : null}

          {error ? <Banner tone="error">{error}</Banner> : null}

          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={busy || !categoryId}>
              {busy ? "Saving…" : submitLabel}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
