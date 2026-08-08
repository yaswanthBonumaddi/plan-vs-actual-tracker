import { z } from "zod";

import { parseAmountToCents } from "./money";
import { isMonthKey } from "./month";

/** Accepts "4800", "4800.50" or 4800.5 and yields cents. */
const amountCents = z.union([z.string(), z.number()]).transform((value, ctx) => {
  try {
    return parseAmountToCents(value);
  } catch (error) {
    ctx.addIssue({ code: "custom", message: (error as Error).message });
    return z.NEVER;
  }
});

const monthKey = z
  .string()
  .refine(isMonthKey, "Expected a month in YYYY-MM format, e.g. 2026-01.");

const uuid = z.string().uuid("Expected a valid id.");

export const credentialsSchema = z.object({
  email: z.string().email("Enter a valid email address.").transform((e) => e.trim().toLowerCase()),
  password: z.string().min(8, "Password must be at least 8 characters."),
});

export const createCategorySchema = z.object({
  name: z.string().min(1, "Category name cannot be empty.").max(60),
});

export const createPlanSchema = z.object({
  categoryId: uuid,
  month: monthKey,
  amount: amountCents,
});

export const updatePlanSchema = z.object({
  amount: amountCents,
});

export const createActualSchema = z.object({
  categoryId: uuid,
  month: monthKey,
  amount: amountCents,
  note: z.string().max(500).optional().nullable(),
});

export const lockSchema = z.object({
  month: monthKey,
});

export const rangeSchema = z
  .object({ from: monthKey, to: monthKey })
  .refine((r) => r.from <= r.to, {
    message: "The start of the range must not be after the end.",
    path: ["from"],
  });

/** Range defaults to the current calendar year so a bare GET is still useful. */
export function parseRange(params: URLSearchParams) {
  const year = new Date().getUTCFullYear();
  return rangeSchema.parse({
    from: params.get("from") ?? `${year}-01`,
    to: params.get("to") ?? `${year}-12`,
  });
}
