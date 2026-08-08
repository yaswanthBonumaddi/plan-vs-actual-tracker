"use client";

import { useEffect, useRef, useState } from "react";

import { ApiError, api } from "@/lib/client";
import type { RowError } from "@/lib/csv";
import { Banner, Button, Field } from "./ui";

const SAMPLE = `month,category,amount
2026-01,Marketing,4800
2026-01,Payroll,20500
2026-02,Payroll,19800`;

export function ImportDialog({
  onClose,
  onImported,
}: {
  onClose: () => void;
  onImported: (imported: number) => void;
}) {
  const [text, setText] = useState("");
  const [fileName, setFileName] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [rowErrors, setRowErrors] = useState<RowError[]>([]);
  const [busy, setBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    setRowErrors([]);

    try {
      const { imported } = await api<{ imported: number }>("/api/actuals/import", {
        method: "POST",
        body: JSON.stringify({ csv: text }),
      });
      onImported(imported);
    } catch (caught) {
      if (caught instanceof ApiError) {
        const rows = caught.details?.rows;
        if (Array.isArray(rows)) setRowErrors(rows as RowError[]);
        setMessage(caught.message);
      } else {
        setMessage((caught as Error).message);
      }
      setBusy(false);
    }
  }

  async function onFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setText(await file.text());
    setMessage(null);
    setRowErrors([]);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/30 p-4 sm:items-center"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Import spend from CSV"
        className="w-full max-w-lg rounded-lg border border-line bg-surface p-5 shadow-lg"
      >
        <h2 className="text-base font-semibold">Import spend from CSV</h2>
        <p className="mt-0.5 text-xs text-muted">
          Columns: <code className="rounded bg-canvas px-1">month,category,amount</code>. Categories
          must already exist. Nothing is saved unless every row is valid.
        </p>

        <form onSubmit={submit} className="mt-4 space-y-3">
          <div className="flex items-center gap-2">
            <Button type="button" onClick={() => fileInput.current?.click()}>
              Choose file
            </Button>
            <span className="text-xs text-muted">{fileName ?? "or paste below"}</span>
            <input
              ref={fileInput}
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={onFile}
            />
          </div>

          <Field label="CSV">
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={7}
              spellCheck={false}
              placeholder={SAMPLE}
              className="w-full rounded-md border border-line bg-surface px-2.5 py-1.5 font-mono text-xs outline-none focus:border-brand focus:ring-1 focus:ring-brand"
            />
          </Field>

          {message ? <Banner tone="error">{message}</Banner> : null}

          {rowErrors.length > 0 ? (
            <ul className="max-h-40 space-y-1 overflow-y-auto rounded-md border border-line bg-canvas p-2 text-xs">
              {rowErrors.map((row) => (
                <li key={row.line} className="text-ink">
                  <span className="font-medium">
                    {row.line === 0 ? "File" : `Line ${row.line}`}:
                  </span>{" "}
                  <span className="text-muted">{row.message}</span>
                </li>
              ))}
            </ul>
          ) : null}

          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={busy || text.trim() === ""}>
              {busy ? "Importing…" : "Import"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
