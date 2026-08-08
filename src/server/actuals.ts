import { and, asc, desc, eq, gte, lte } from "drizzle-orm";

import { db, type Tx } from "@/db";
import { actuals, categories } from "@/db/schema";
import { notFound } from "@/lib/api-error";
import { dateToMonthKey, monthKeyToDate } from "@/lib/month";
import { requireCategory } from "./categories";
import { assertUnlocked } from "./locks";

export interface ActualDto {
  id: string;
  categoryId: string;
  categoryName: string;
  month: string;
  amountCents: number;
  note: string | null;
  createdAt: string;
}

export interface ActualInput {
  categoryId: string;
  month: string;
  amountCents: number;
  note?: string | null;
}

export async function listActuals(
  userId: string,
  filters: { fromMonth: string; toMonth: string; categoryId?: string },
): Promise<ActualDto[]> {
  const conditions = [
    eq(actuals.userId, userId),
    gte(actuals.month, monthKeyToDate(filters.fromMonth)),
    lte(actuals.month, monthKeyToDate(filters.toMonth)),
  ];
  if (filters.categoryId) conditions.push(eq(actuals.categoryId, filters.categoryId));

  const rows = await db
    .select({
      id: actuals.id,
      categoryId: actuals.categoryId,
      categoryName: categories.name,
      month: actuals.month,
      amountCents: actuals.amountCents,
      note: actuals.note,
      createdAt: actuals.createdAt,
    })
    .from(actuals)
    .innerJoin(categories, eq(categories.id, actuals.categoryId))
    .where(and(...conditions))
    .orderBy(asc(actuals.month), asc(categories.name), desc(actuals.createdAt));

  return rows.map((r) => ({
    ...r,
    month: dateToMonthKey(r.month),
    createdAt: r.createdAt.toISOString(),
  }));
}

/** Shared by the single-entry endpoint and the CSV importer. */
export async function insertActual(
  tx: Tx,
  userId: string,
  input: ActualInput,
): Promise<ActualDto> {
  const month = monthKeyToDate(input.month);
  await assertUnlocked(tx, userId, month);
  const category = await requireCategory(tx, userId, input.categoryId);

  const [row] = await tx
    .insert(actuals)
    .values({
      userId,
      categoryId: category.id,
      month,
      amountCents: input.amountCents,
      note: input.note ?? null,
    })
    .returning({ id: actuals.id, createdAt: actuals.createdAt });

  return {
    id: row.id,
    categoryId: category.id,
    categoryName: category.name,
    month: input.month,
    amountCents: input.amountCents,
    note: input.note ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function createActual(userId: string, input: ActualInput) {
  return db.transaction((tx) => insertActual(tx, userId, input));
}

export async function updateActual(
  userId: string,
  actualId: string,
  input: ActualInput,
): Promise<ActualDto> {
  const nextMonth = monthKeyToDate(input.month);

  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select({ month: actuals.month, createdAt: actuals.createdAt })
      .from(actuals)
      .where(and(eq(actuals.id, actualId), eq(actuals.userId, userId)));

    if (!existing) throw notFound("entry");

    // Moving an entry between months touches two periods, so both have to be
    // open — otherwise a locked month could be edited from the outside.
    await assertUnlocked(tx, userId, existing.month);
    if (nextMonth !== existing.month) {
      await assertUnlocked(tx, userId, nextMonth);
    }

    const category = await requireCategory(tx, userId, input.categoryId);

    await tx
      .update(actuals)
      .set({
        categoryId: category.id,
        month: nextMonth,
        amountCents: input.amountCents,
        note: input.note ?? null,
      })
      .where(eq(actuals.id, actualId));

    return {
      id: actualId,
      categoryId: category.id,
      categoryName: category.name,
      month: input.month,
      amountCents: input.amountCents,
      note: input.note ?? null,
      createdAt: existing.createdAt.toISOString(),
    };
  });
}

export async function deleteActual(userId: string, actualId: string): Promise<void> {
  await db.transaction(async (tx) => {
    const [existing] = await tx
      .select({ month: actuals.month })
      .from(actuals)
      .where(and(eq(actuals.id, actualId), eq(actuals.userId, userId)));

    if (!existing) throw notFound("entry");
    await assertUnlocked(tx, userId, existing.month);

    await tx.delete(actuals).where(eq(actuals.id, actualId));
  });
}
