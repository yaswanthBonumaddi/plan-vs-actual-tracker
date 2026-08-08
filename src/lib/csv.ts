import Papa from "papaparse";

import { parseAmountToCents } from "./money";
import { isMonthKey } from "./month";

// Pure: text in, rows and per-row errors out. No database, so the whole of the
// import's validation can be tested without one.

export interface ParsedActualRow {
  line: number;
  month: string;
  categoryId: string;
  categoryName: string;
  amountCents: number;
}

export interface RowError {
  line: number;
  message: string;
}

export interface ParseResult {
  rows: ParsedActualRow[];
  errors: RowError[];
}

const REQUIRED_COLUMNS = ["month", "category", "amount"] as const;

export function parseActualsCsv(
  text: string,
  categoriesByName: Map<string, { id: string; name: string }>,
): ParseResult {
  // Strip a UTF-8 BOM — Excel adds one, and it would otherwise corrupt the
  // first header name into "﻿month".
  const cleaned = text.replace(/^﻿/, "").trim();

  if (!cleaned) {
    return { rows: [], errors: [{ line: 0, message: "The file is empty." }] };
  }

  const parsed = Papa.parse<Record<string, string>>(cleaned, {
    header: true,
    skipEmptyLines: "greedy",
    transformHeader: (header) => header.trim().toLowerCase(),
  });

  const headers = parsed.meta.fields ?? [];
  const missing = REQUIRED_COLUMNS.filter((column) => !headers.includes(column));
  if (missing.length > 0) {
    return {
      rows: [],
      errors: [
        {
          line: 1,
          message: `Missing required column${missing.length > 1 ? "s" : ""}: ${missing.join(", ")}. Expected a header row of month,category,amount.`,
        },
      ],
    };
  }

  const rows: ParsedActualRow[] = [];
  const errors: RowError[] = [];

  parsed.data.forEach((record, index) => {
    // +2: the header occupies line 1 and the index is zero-based.
    const line = index + 2;
    const month = (record.month ?? "").trim();
    const categoryName = (record.category ?? "").trim();
    const amount = (record.amount ?? "").trim();

    if (!month && !categoryName && !amount) return;

    const problems: string[] = [];

    if (!isMonthKey(month)) {
      problems.push(`"${month}" is not a valid month (expected YYYY-MM)`);
    }

    const category = categoriesByName.get(categoryName.toLowerCase());
    if (!categoryName) {
      problems.push("category is missing");
    } else if (!category) {
      problems.push(`no category named "${categoryName}"`);
    }

    let amountCents = 0;
    try {
      amountCents = parseAmountToCents(amount);
      if (amountCents === 0) {
        problems.push("amount must not be zero");
      }
    } catch {
      problems.push(`"${amount}" is not a valid amount`);
    }

    if (problems.length > 0) {
      errors.push({ line, message: problems.join("; ") });
      return;
    }

    rows.push({
      line,
      month,
      categoryId: category!.id,
      categoryName: category!.name,
      amountCents,
    });
  });

  if (rows.length === 0 && errors.length === 0) {
    errors.push({ line: 0, message: "No rows found under the header." });
  }

  return { rows, errors };
}
