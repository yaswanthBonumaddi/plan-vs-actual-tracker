// YYYY-MM at the API boundary, YYYY-MM-01 in the database. Both are strings, so
// no Date object — and no timezone — decides which month a number lands in.

const MONTH_KEY_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

export class InvalidMonthError extends Error {
  constructor(input: unknown) {
    super(`"${String(input)}" is not a valid month. Expected YYYY-MM, e.g. 2026-01.`);
    this.name = "InvalidMonthError";
  }
}

export function isMonthKey(value: unknown): value is string {
  return typeof value === "string" && MONTH_KEY_PATTERN.test(value);
}

/** "2026-01" -> "2026-01-01" (the DATE stored in Postgres). */
export function monthKeyToDate(monthKey: string): string {
  if (!isMonthKey(monthKey)) throw new InvalidMonthError(monthKey);
  return `${monthKey}-01`;
}

/** "2026-01-01" -> "2026-01" (what the API returns). */
export function dateToMonthKey(date: string): string {
  const monthKey = date.slice(0, 7);
  if (!isMonthKey(monthKey)) throw new InvalidMonthError(date);
  return monthKey;
}

/** Chronological comparison without parsing: YYYY-MM sorts lexicographically. */
export function compareMonths(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Inclusive list of month keys from `from` to `to`. */
export function monthsBetween(from: string, to: string): string[] {
  if (!isMonthKey(from)) throw new InvalidMonthError(from);
  if (!isMonthKey(to)) throw new InvalidMonthError(to);
  if (compareMonths(from, to) > 0) return [];

  const months: string[] = [];
  let year = Number(from.slice(0, 4));
  let month = Number(from.slice(5, 7));

  for (let key = from; compareMonths(key, to) <= 0; ) {
    months.push(key);
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
    key = `${year}-${String(month).padStart(2, "0")}`;
  }

  return months;
}
