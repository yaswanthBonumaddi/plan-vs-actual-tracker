import "@/lib/env";

import { eq } from "drizzle-orm";

import { hashPassword } from "@/lib/auth";
import { monthKeyToDate } from "@/lib/month";
import { db, pool } from "./index";
import { actuals, categories, periodLocks, plans, users } from "./schema";

const DEMO_EMAIL = process.env.DEMO_EMAIL ?? "demo@example.com";
const DEMO_PASSWORD = process.env.DEMO_PASSWORD ?? "demo1234";

// 2026-01 and 2026-02 reproduce the sample table in the brief exactly. The
// surrounding months exist so the range filter and the chart have something to
// show, and so the report covers its awkward cases:
//   - Marketing 2026-02 has a target and no spend   -> -100%
//   - Tools 2026-03 has a target of zero            -> variance % undefined
//   - Travel 2026-03 has spend and no target        -> only in a FULL OUTER JOIN
const PLANS: Array<[string, string, number]> = [
  ["Marketing", "2025-11", 450_000],
  ["Marketing", "2025-12", 600_000],
  ["Marketing", "2026-01", 500_000],
  ["Marketing", "2026-02", 500_000],
  ["Marketing", "2026-03", 550_000],
  ["Payroll", "2025-11", 1_900_000],
  ["Payroll", "2025-12", 1_950_000],
  ["Payroll", "2026-01", 2_000_000],
  ["Payroll", "2026-02", 2_000_000],
  ["Payroll", "2026-03", 2_100_000],
  ["Tools", "2025-11", 80_000],
  ["Tools", "2025-12", 80_000],
  ["Tools", "2026-01", 95_000],
  ["Tools", "2026-02", 95_000],
  ["Tools", "2026-03", 0],
  ["Marketing", "2026-04", 520_000],
  ["Payroll", "2026-04", 2_100_000],
  ["Tools", "2026-04", 95_000],
];

const ACTUALS: Array<[string, string, number, string | null]> = [
  ["Marketing", "2025-11", 470_000, "Q4 campaign"],
  ["Marketing", "2025-12", 585_000, "Holiday push"],
  ["Marketing", "2026-01", 300_000, "Paid search"],
  ["Marketing", "2026-01", 180_000, "Sponsorship"],
  // Marketing 2026-02 deliberately absent.
  ["Marketing", "2026-03", 610_000, "Conference"],
  ["Payroll", "2025-11", 1_905_000, null],
  ["Payroll", "2025-12", 1_948_000, null],
  ["Payroll", "2026-01", 2_050_000, "Two new hires"],
  ["Payroll", "2026-02", 1_980_000, null],
  ["Payroll", "2026-03", 2_090_000, null],
  ["Tools", "2025-11", 82_500, null],
  ["Tools", "2025-12", 79_000, null],
  ["Tools", "2026-01", 112_000, "Annual renewals"],
  ["Tools", "2026-02", 91_000, null],
  ["Tools", "2026-03", 15_000, "Unbudgeted add-on"],
  ["Travel", "2026-03", 47_500, "Client visit, never budgeted"],
  ["Marketing", "2026-04", 514_000, "Closed period"],
  ["Payroll", "2026-04", 2_102_000, null],
  ["Tools", "2026-04", 96_500, null],
];

// 2026-04 is locked as well as the two 2025 months so that a closed period is
// visible in the default range without touching the months the brief's sample
// table covers — those stay editable.
const LOCKED_MONTHS = ["2025-11", "2025-12", "2026-04"];

async function seed() {
  // Re-runnable: the cascade clears everything owned by the demo account.
  await db.delete(users).where(eq(users.email, DEMO_EMAIL));

  const [user] = await db
    .insert(users)
    .values({ email: DEMO_EMAIL, passwordHash: await hashPassword(DEMO_PASSWORD) })
    .returning({ id: users.id });

  const names = [...new Set([...PLANS, ...ACTUALS].map(([name]) => name))].sort();
  const inserted = await db
    .insert(categories)
    .values(names.map((name) => ({ userId: user.id, name })))
    .returning({ id: categories.id, name: categories.name });

  const idOf = new Map(inserted.map((c) => [c.name, c.id]));

  await db.insert(plans).values(
    PLANS.map(([name, month, amountCents]) => ({
      userId: user.id,
      categoryId: idOf.get(name)!,
      month: monthKeyToDate(month),
      amountCents,
    })),
  );

  await db.insert(actuals).values(
    ACTUALS.map(([name, month, amountCents, note]) => ({
      userId: user.id,
      categoryId: idOf.get(name)!,
      month: monthKeyToDate(month),
      amountCents,
      note,
    })),
  );

  // Locks go on last, or the seed would be rejected by its own guard.
  await db
    .insert(periodLocks)
    .values(LOCKED_MONTHS.map((month) => ({ userId: user.id, month: monthKeyToDate(month) })));

  console.log(
    [
      `Seeded ${DEMO_EMAIL} (password: ${DEMO_PASSWORD})`,
      `  ${inserted.length} categories, ${PLANS.length} targets, ${ACTUALS.length} entries`,
      `  locked: ${LOCKED_MONTHS.join(", ")}`,
    ].join("\n"),
  );
}

seed()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
