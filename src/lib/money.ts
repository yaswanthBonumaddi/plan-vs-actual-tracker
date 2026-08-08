// Cents in, cents out. Amounts only become decimal strings at the edges.

const AMOUNT_PATTERN = /^-?\d+(\.\d{1,2})?$/;

export class InvalidAmountError extends Error {
  constructor(input: unknown) {
    super(
      `"${String(input)}" is not a valid amount. Use up to 2 decimal places, e.g. 4800 or 4800.50.`,
    );
    this.name = "InvalidAmountError";
  }
}

// Not parseFloat: parseFloat("4800.10") * 100 is 480009.99999999994.
export function parseAmountToCents(input: string | number): number {
  const raw =
    typeof input === "number"
      ? Number.isFinite(input)
        ? input.toFixed(2)
        : ""
      : input.trim().replace(/,/g, "");

  if (!AMOUNT_PATTERN.test(raw)) {
    throw new InvalidAmountError(input);
  }

  const negative = raw.startsWith("-");
  const [whole, fraction = ""] = raw.replace("-", "").split(".");
  const cents = Number(whole) * 100 + Number(`${fraction}00`.slice(0, 2));

  if (!Number.isSafeInteger(cents)) {
    throw new InvalidAmountError(input);
  }

  return negative ? -cents : cents;
}

/** 480050 -> "4800.50" */
export function centsToAmountString(cents: number): string {
  const negative = cents < 0;
  const absolute = Math.abs(cents);
  const whole = Math.floor(absolute / 100);
  const fraction = String(absolute % 100).padStart(2, "0");
  return `${negative ? "-" : ""}${whole}.${fraction}`;
}

/** 480050 -> "$4,800.00" */
export function formatCents(
  cents: number,
  { currency = "USD", signed = false }: { currency?: string; signed?: boolean } = {},
): string {
  const formatted = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(cents / 100);

  return signed && cents > 0 ? `+${formatted}` : formatted;
}
