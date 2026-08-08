import { and, asc, eq, sql } from "drizzle-orm";

import { db, type Queryable, type Tx } from "@/db";
import { periodLocks } from "@/db/schema";
import { periodLocked } from "@/lib/api-error";
import { dateToMonthKey, monthKeyToDate } from "@/lib/month";

/**
 * Guards every write that touches a month. Must run inside the same transaction
 * as the write itself, or the check and the write can straddle a lock.
 *
 * The advisory lock closes the remaining window: without it, a lock committed
 * between the SELECT below and the caller's INSERT would be missed. It's keyed
 * on (user, month) so unrelated months never contend.
 */
export async function assertUnlocked(tx: Tx, userId: string, monthDate: string) {
  await tx.execute(
    sql`SELECT pg_advisory_xact_lock(hashtext(${`${userId}:${monthDate}`}))`,
  );

  const [lock] = await tx
    .select({ month: periodLocks.month })
    .from(periodLocks)
    .where(and(eq(periodLocks.userId, userId), eq(periodLocks.month, monthDate)));

  if (lock) throw periodLocked(dateToMonthKey(monthDate));
}

export async function listLocks(userId: string, client: Queryable = db) {
  const rows = await client
    .select({ month: periodLocks.month, lockedAt: periodLocks.lockedAt })
    .from(periodLocks)
    .where(eq(periodLocks.userId, userId))
    .orderBy(asc(periodLocks.month));

  return rows.map((r) => ({
    month: dateToMonthKey(r.month),
    lockedAt: r.lockedAt.toISOString(),
  }));
}

export async function lockMonth(userId: string, monthKey: string) {
  const month = monthKeyToDate(monthKey);

  await db
    .insert(periodLocks)
    .values({ userId, month })
    .onConflictDoNothing({ target: [periodLocks.userId, periodLocks.month] });

  return { month: monthKey, locked: true };
}

export async function unlockMonth(userId: string, monthKey: string) {
  const month = monthKeyToDate(monthKey);

  await db
    .delete(periodLocks)
    .where(and(eq(periodLocks.userId, userId), eq(periodLocks.month, month)));

  return { month: monthKey, locked: false };
}
