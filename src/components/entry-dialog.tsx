"use client";

import { useEffect, useState } from "react";

import { post } from "@/lib/client";
import type { CategoryDto } from "@/lib/dto";
import { Banner, Button, Field, Input, Select } from "./ui";

export type EntryKind = "plan" | "actual";

const COPY = {
  plan: {
    title: "Set a monthly target",
    submit: "Save target",
    endpoint: "/api/plans",
    hint: "One target per category per month. Editing an existing one replaces the amount.",
  },
  actual: {
    title: "Log actual spend",
    submit: "Log spend",
    endpoint: "/api/actuals",
    hint: "Entries add up — log spend as often as you like.",
  },
} as const;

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
  const copy = COPY[kind];
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? "");
  const [month, setMonth] = useState(defaultMonth);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);

    try {
      await post(copy.endpoint, {
        categoryId,
        month,
        amount,
        ...(kind === "actual" && note ? { note } : {}),
      });
      onSaved();
    } catch (caught) {
      setError((caught as Error).message);
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/30 p-4 sm:items-center"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={copy.title}
        className="w-full max-w-md rounded-lg border border-line bg-surface p-5 shadow-lg"
      >
        <h2 className="text-base font-semibold">{copy.title}</h2>
        <p className="mt-0.5 text-xs text-muted">{copy.hint}</p>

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

          <Field label="Amount" hint="Up to 2 decimal places, e.g. 4800.50">
            <Input
              inputMode="decimal"
              placeholder="0.00"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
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
              {busy ? "Saving…" : copy.submit}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
