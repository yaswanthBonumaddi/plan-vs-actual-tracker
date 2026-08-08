import { db } from "@/db";
import { actuals } from "@/db/schema";
import { AppError } from "@/lib/api-error";
import { parseActualsCsv, type RowError } from "@/lib/csv";
import { monthKeyToDate } from "@/lib/month";
import { categoryIdsByName } from "./categories";
import { assertUnlocked } from "./locks";

export interface ImportResult {
  imported: number;
  months: string[];
}

export class ImportValidationError extends AppError {
  constructor(readonly rows: RowError[]) {
    super(
      "VALIDATION_ERROR",
      400,
      `${rows.length} row${rows.length === 1 ? "" : "s"} could not be imported. Nothing was saved.`,
      { rows },
    );
  }
}

/**
 * All or nothing. A file that is half-valid imports zero rows: a partial import
 * leaves the user unsure which half landed, and for spend data that is worse
 * than a clean failure they can fix and retry.
 */
export async function importActuals(userId: string, csvText: string): Promise<ImportResult> {
  const categories = await categoryIdsByName(userId);
  const { rows, errors } = parseActualsCsv(csvText, categories);

  if (errors.length > 0) throw new ImportValidationError(errors);

  const months = [...new Set(rows.map((row) => row.month))].sort();

  return db.transaction(async (tx) => {
    // Import is the seventh write path, and it needs the same guard as the
    // other six. Checked once per distinct month, before anything is written.
    for (const month of months) {
      await assertUnlocked(tx, userId, monthKeyToDate(month));
    }

    await tx.insert(actuals).values(
      rows.map((row) => ({
        userId,
        categoryId: row.categoryId,
        month: monthKeyToDate(row.month),
        amountCents: row.amountCents,
        note: null,
      })),
    );

    return { imported: rows.length, months };
  });
}
