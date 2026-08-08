import { and, asc, eq, gte, lte } from "drizzle-orm";

import { db } from "@/db";
import { categories, plans } from "@/db/schema";
import { duplicatePlan, notFound } from "@/lib/api-error";
import { dateToMonthKey, monthKeyToDate } from "@/lib/month";
import { requireCategory } from "./categories";
import { assertUnlocked } from "./locks";
import { isUniqueViolation } from "./pg";

export interface PlanDto {
  id: string;
  categoryId: string;
  categoryName: string;
  month: string;
  amountCents: number;
}

export async function listPlans(
  userId: string,
  fromMonth: string,
  toMonth: string,
): Promise<PlanDto[]> {
  const rows = await db
    .select({
      id: plans.id,
      categoryId: plans.categoryId,
      categoryName: categories.name,
      month: plans.month,
      amountCents: plans.amountCents,
    })
    .from(plans)
    .innerJoin(categories, eq(categories.id, plans.categoryId))
    .where(
      and(
        eq(plans.userId, userId),
        gte(plans.month, monthKeyToDate(fromMonth)),
        lte(plans.month, monthKeyToDate(toMonth)),
      ),
    )
    .orderBy(asc(categories.name), asc(plans.month));

  return rows.map((r) => ({ ...r, month: dateToMonthKey(r.month) }));
}

export async function createPlan(
  userId: string,
  input: { categoryId: string; month: string; amountCents: number },
): Promise<PlanDto> {
  const month = monthKeyToDate(input.month);

  return db.transaction(async (tx) => {
    await assertUnlocked(tx, userId, month);
    const category = await requireCategory(tx, userId, input.categoryId);

    try {
      const [row] = await tx
        .insert(plans)
        .values({
          userId,
          categoryId: category.id,
          month,
          amountCents: input.amountCents,
        })
        .returning({ id: plans.id });

      return {
        id: row.id,
        categoryId: category.id,
        categoryName: category.name,
        month: input.month,
        amountCents: input.amountCents,
      };
    } catch (error) {
      if (isUniqueViolation(error, "plans_user_category_month_unique")) {
        throw duplicatePlan(input.month, category.name);
      }
      throw error;
    }
  });
}

/**
 * Only the amount is editable. Moving a target to a different category or month
 * is a delete plus a create — otherwise a single PATCH could silently need two
 * lock checks and collide with the row that already owns the destination cell.
 */
export async function updatePlanAmount(
  userId: string,
  planId: string,
  amountCents: number,
): Promise<PlanDto> {
  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select({
        id: plans.id,
        categoryId: plans.categoryId,
        categoryName: categories.name,
        month: plans.month,
      })
      .from(plans)
      .innerJoin(categories, eq(categories.id, plans.categoryId))
      .where(and(eq(plans.id, planId), eq(plans.userId, userId)));

    if (!existing) throw notFound("target");
    await assertUnlocked(tx, userId, existing.month);

    await tx
      .update(plans)
      .set({ amountCents, updatedAt: new Date() })
      .where(eq(plans.id, planId));

    return {
      id: existing.id,
      categoryId: existing.categoryId,
      categoryName: existing.categoryName,
      month: dateToMonthKey(existing.month),
      amountCents,
    };
  });
}

export async function deletePlan(userId: string, planId: string): Promise<void> {
  await db.transaction(async (tx) => {
    const [existing] = await tx
      .select({ month: plans.month })
      .from(plans)
      .where(and(eq(plans.id, planId), eq(plans.userId, userId)));

    if (!existing) throw notFound("target");
    await assertUnlocked(tx, userId, existing.month);

    await tx.delete(plans).where(eq(plans.id, planId));
  });
}
