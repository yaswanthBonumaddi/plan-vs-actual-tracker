import { and, asc, eq } from "drizzle-orm";

import { db, type Queryable } from "@/db";
import { categories } from "@/db/schema";
import { notFound, validation } from "@/lib/api-error";
import type { CategoryDto } from "@/lib/dto";
import { isUniqueViolation } from "./pg";

export type { CategoryDto };

export async function listCategories(
  userId: string,
  client: Queryable = db,
): Promise<CategoryDto[]> {
  return client
    .select({ id: categories.id, name: categories.name })
    .from(categories)
    .where(eq(categories.userId, userId))
    .orderBy(asc(categories.name));
}

export async function requireCategory(
  client: Queryable,
  userId: string,
  categoryId: string,
): Promise<CategoryDto> {
  const [row] = await client
    .select({ id: categories.id, name: categories.name })
    .from(categories)
    .where(and(eq(categories.id, categoryId), eq(categories.userId, userId)));

  if (!row) throw notFound("category");
  return row;
}

export async function createCategory(
  userId: string,
  name: string,
): Promise<CategoryDto> {
  const trimmed = name.trim();
  if (!trimmed) throw validation("Category name cannot be empty.");

  try {
    const [row] = await db
      .insert(categories)
      .values({ userId, name: trimmed })
      .returning({ id: categories.id, name: categories.name });
    return row;
  } catch (error) {
    if (isUniqueViolation(error, "categories_user_name_unique")) {
      throw validation(`You already have a category called "${trimmed}".`);
    }
    throw error;
  }
}

/** Resolves category names to ids for CSV import. Case-insensitive by name. */
export async function categoryIdsByName(
  userId: string,
  client: Queryable = db,
): Promise<Map<string, CategoryDto>> {
  const rows = await listCategories(userId, client);
  return new Map(rows.map((c) => [c.name.toLowerCase(), c]));
}
