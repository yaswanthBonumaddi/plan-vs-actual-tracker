import {
  bigint,
  check,
  date,
  index,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

// Money is integer cents in bigint. Months are DATE pinned to the 1st; the
// check constraints keep that true no matter what the API layer sends.

const firstOfMonth = (column: string) =>
  sql.raw(`EXTRACT(DAY FROM ${column}) = 1`);

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const categories = pgTable(
  "categories",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [unique("categories_user_name_unique").on(t.userId, t.name)],
);

export const plans = pgTable(
  "plans",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    categoryId: uuid("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "cascade" }),
    month: date("month", { mode: "string" }).notNull(),
    amountCents: bigint("amount_cents", { mode: "number" }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    // One target per category per month, so the report joins instead of
    // aggregating with a tie-break rule.
    unique("plans_user_category_month_unique").on(
      t.userId,
      t.categoryId,
      t.month,
    ),
    index("plans_user_month_idx").on(t.userId, t.month),
    check("plans_month_is_first_of_month", firstOfMonth("month")),
    check("plans_amount_non_negative", sql`amount_cents >= 0`),
  ],
);

export const actuals = pgTable(
  "actuals",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    categoryId: uuid("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "restrict" }),
    month: date("month", { mode: "string" }).notNull(),
    amountCents: bigint("amount_cents", { mode: "number" }).notNull(),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("actuals_user_month_category_idx").on(
      t.userId,
      t.month,
      t.categoryId,
    ),
    check("actuals_month_is_first_of_month", firstOfMonth("month")),
    // Negatives are allowed (refunds, corrections); zero carries no information.
    check("actuals_amount_non_zero", sql`amount_cents <> 0`),
  ],
);

export const periodLocks = pgTable(
  "period_locks",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    month: date("month", { mode: "string" }).notNull(),
    lockedAt: timestamp("locked_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.month] }),
    check("period_locks_month_is_first_of_month", firstOfMonth("month")),
  ],
);

export type User = typeof users.$inferSelect;
export type Category = typeof categories.$inferSelect;
export type Plan = typeof plans.$inferSelect;
export type Actual = typeof actuals.$inferSelect;
export type PeriodLock = typeof periodLocks.$inferSelect;
