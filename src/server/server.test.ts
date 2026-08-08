import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";

import { db, pool } from "@/db";
import { users } from "@/db/schema";
import { formatVariancePct } from "@/lib/variance";
import { createCategory, type CategoryDto } from "./categories";
import { createActual, deleteActual, listActuals, updateActual } from "./actuals";
import { createPlan, deletePlan, listPlans, updatePlanAmount } from "./plans";
import { getUser } from "./users";
import { importActuals } from "./import";
import { lockMonth, unlockMonth } from "./locks";
import { getReport } from "./report";

// These hit a real Neon branch. Without a connection string the unit suites
// still run, so a reviewer can clone and `npm test` with no setup.
const suite = process.env.DATABASE_URL ? describe : describe.skip;

suite("server layer", () => {
  let userId: string;
  let marketing: CategoryDto;
  let payroll: CategoryDto;

  beforeAll(async () => {
    const [user] = await db
      .insert(users)
      .values({ email: `test-${Date.now()}-${Math.random()}@example.com`, passwordHash: "x" })
      .returning({ id: users.id });
    userId = user.id;

    marketing = await createCategory(userId, "Marketing");
    payroll = await createCategory(userId, "Payroll");

    await createPlan(userId, { categoryId: marketing.id, month: "2026-01", amountCents: 500_000 });
    await createPlan(userId, { categoryId: payroll.id, month: "2026-01", amountCents: 2_000_000 });
    await createPlan(userId, { categoryId: marketing.id, month: "2026-02", amountCents: 500_000 });
    await createPlan(userId, { categoryId: payroll.id, month: "2026-02", amountCents: 2_000_000 });

    await createActual(userId, { categoryId: marketing.id, month: "2026-01", amountCents: 480_000 });
    await createActual(userId, { categoryId: payroll.id, month: "2026-01", amountCents: 2_050_000 });
    // Marketing February is intentionally omitted — that's the missing-actual case.
    await createActual(userId, { categoryId: payroll.id, month: "2026-02", amountCents: 1_980_000 });
  });

  afterAll(async () => {
    if (userId) await db.delete(users).where(eq(users.id, userId));
    await pool.end();
  });

  describe("report", () => {
    it("reproduces the sample table from the brief", async () => {
      const report = await getReport(userId, "2026-01", "2026-02");

      expect(
        report.rows.map((r) => [
          r.month,
          r.categoryName,
          r.planCents,
          r.actualCents,
          r.varianceCents,
          formatVariancePct(r.variancePct),
        ]),
      ).toEqual([
        ["2026-01", "Marketing", 500_000, 480_000, -20_000, "-4.00%"],
        ["2026-02", "Marketing", 500_000, 0, -500_000, "-100.00%"],
        ["2026-01", "Payroll", 2_000_000, 2_050_000, 50_000, "+2.50%"],
        ["2026-02", "Payroll", 2_000_000, 1_980_000, -20_000, "-1.00%"],
      ]);
    });

    it("sums multiple entries in the same cell", async () => {
      await createActual(userId, { categoryId: payroll.id, month: "2026-04", amountCents: 10_000 });
      await createActual(userId, { categoryId: payroll.id, month: "2026-04", amountCents: 25_000 });

      const report = await getReport(userId, "2026-04", "2026-04");
      expect(report.rows[0].actualCents).toBe(35_000);
    });

    it("includes spend logged against a category that was never budgeted", async () => {
      // The FULL OUTER JOIN case. A LEFT JOIN from plans drops this row entirely.
      await createActual(userId, { categoryId: marketing.id, month: "2026-05", amountCents: 7_500 });

      const [row] = (await getReport(userId, "2026-05", "2026-05")).rows;
      expect(row.planCents).toBe(0);
      expect(row.actualCents).toBe(7_500);
      expect(row.variancePct).toBeNull();
    });

    it("excludes months outside the requested range", async () => {
      const report = await getReport(userId, "2026-01", "2026-01");
      expect(report.rows.every((r) => r.month === "2026-01")).toBe(true);
    });
  });

  describe("lock enforcement", () => {
    const lockedMonth = "2026-02";
    let planId: string;
    let actualId: string;

    beforeAll(async () => {
      planId = (await listPlans(userId, lockedMonth, lockedMonth))[0].id;
      actualId = (
        await listActuals(userId, { fromMonth: lockedMonth, toMonth: lockedMonth })
      )[0].id;
      await lockMonth(userId, lockedMonth);
    });

    afterAll(async () => {
      await unlockMonth(userId, lockedMonth);
    });

    const rejected = (fn: () => Promise<unknown>) =>
      expect(fn()).rejects.toMatchObject({ code: "PERIOD_LOCKED" });

    it("rejects creating a target", () =>
      rejected(() =>
        createPlan(userId, { categoryId: marketing.id, month: lockedMonth, amountCents: 1 }),
      ));

    it("rejects updating a target", () => rejected(() => updatePlanAmount(userId, planId, 1)));

    it("rejects deleting a target", () => rejected(() => deletePlan(userId, planId)));

    it("rejects creating an entry", () =>
      rejected(() =>
        createActual(userId, { categoryId: marketing.id, month: lockedMonth, amountCents: 1 }),
      ));

    it("rejects updating an entry", () =>
      rejected(() =>
        updateActual(userId, actualId, {
          categoryId: marketing.id,
          month: lockedMonth,
          amountCents: 1,
        }),
      ));

    it("rejects deleting an entry", () => rejected(() => deleteActual(userId, actualId)));

    it("rejects moving an entry from an open month into a locked one", async () => {
      const open = await createActual(userId, {
        categoryId: marketing.id,
        month: "2026-06",
        amountCents: 5_000,
      });

      await rejected(() =>
        updateActual(userId, open.id, {
          categoryId: marketing.id,
          month: lockedMonth,
          amountCents: 5_000,
        }),
      );
    });

    it("leaves the locked month untouched after every rejection", async () => {
      const report = await getReport(userId, lockedMonth, lockedMonth);
      expect(report.totals.planCents).toBe(2_500_000);
      expect(report.totals.actualCents).toBe(1_980_000);
    });

    it("reports the month as locked", async () => {
      const report = await getReport(userId, lockedMonth, lockedMonth);
      expect(report.lockedMonths).toContain(lockedMonth);
    });

    it("allows writes again once unlocked", async () => {
      await unlockMonth(userId, lockedMonth);
      const updated = await updatePlanAmount(userId, planId, 555_000);
      expect(updated.amountCents).toBe(555_000);
      await lockMonth(userId, lockedMonth);
    });
  });

  describe("tenant isolation", () => {
    it("does not expose another user's rows", async () => {
      const [other] = await db
        .insert(users)
        .values({ email: `other-${Date.now()}@example.com`, passwordHash: "x" })
        .returning({ id: users.id });

      try {
        const report = await getReport(other.id, "2026-01", "2026-12");
        expect(report.rows).toHaveLength(0);

        await expect(updatePlanAmount(other.id, (await listPlans(userId, "2026-01", "2026-01"))[0].id, 1),
        ).rejects.toMatchObject({ code: "NOT_FOUND" });
      } finally {
        await db.delete(users).where(eq(users.id, other.id));
      }
    });
  });

  describe("validation", () => {
    it("rejects a second target for the same category and month", async () => {
      await expect(
        createPlan(userId, { categoryId: marketing.id, month: "2026-01", amountCents: 1 }),
      ).rejects.toMatchObject({ code: "DUPLICATE_PLAN" });
    });

    it("rejects a category that belongs to nobody", async () => {
      await expect(
        createPlan(userId, {
          categoryId: "00000000-0000-0000-0000-000000000000",
          month: "2026-07",
          amountCents: 1,
        }),
      ).rejects.toMatchObject({ code: "NOT_FOUND" });
    });
  });

  describe("session", () => {
    it("treats a token for a deleted user as signed out", async () => {
      // A signed token outlives the row it points at — db:seed recreates the
      // demo account with a new id. Pages must agree that this is signed out,
      // or /login and /report bounce the browser between each other forever.
      expect(await getUser("00000000-0000-0000-0000-0000000000ff")).toBeNull();
    });

    it("resolves a live user", async () => {
      expect(await getUser(userId)).toMatchObject({ id: userId });
    });
  });

  describe("CSV import", () => {
    const spentIn = async (month: string) =>
      (await getReport(userId, month, month)).totals.actualCents;

    it("imports every row and sums into the report", async () => {
      const result = await importActuals(
        userId,
        ["month,category,amount", "2026-09,Marketing,100.50", "2026-09,Payroll,200"].join("\n"),
      );

      expect(result).toMatchObject({ imported: 2, months: ["2026-09"] });
      expect(await spentIn("2026-09")).toBe(30_050);
    });

    it("writes nothing when any row is invalid", async () => {
      await expect(
        importActuals(
          userId,
          ["month,category,amount", "2026-10,Marketing,100", "2026-10,Nonexistent,100"].join("\n"),
        ),
      ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });

      // The valid first row must not have landed.
      expect(await spentIn("2026-10")).toBe(0);
    });

    it("writes nothing when any month in the file is locked", async () => {
      // The file mixes an open month with a locked one. Importing only the open
      // rows would be a partial write the user never asked for.
      await lockMonth(userId, "2026-11");

      try {
        await expect(
          importActuals(
            userId,
            ["month,category,amount", "2026-12,Marketing,100", "2026-11,Marketing,100"].join("\n"),
          ),
        ).rejects.toMatchObject({ code: "PERIOD_LOCKED" });

        expect(await spentIn("2026-12")).toBe(0);
        expect(await spentIn("2026-11")).toBe(0);
      } finally {
        await unlockMonth(userId, "2026-11");
      }
    });

    it("reports the offending line numbers", async () => {
      await expect(
        importActuals(
          userId,
          ["month,category,amount", "2026-09,Marketing,1", "bad,Marketing,1"].join("\n"),
        ),
      ).rejects.toMatchObject({
        details: { rows: [{ line: 3 }] },
      });
    });
  });
});
