import { eq } from "drizzle-orm";

import { db } from "@/db";
import { categories, users } from "@/db/schema";
import { AppError, validation } from "@/lib/api-error";
import { getUserId, hashPassword, verifyPassword } from "@/lib/auth";
import { isUniqueViolation } from "./pg";

export interface UserDto {
  id: string;
  email: string;
}

// A brand new account with no categories is a dead end — every form needs one
// before it can do anything. These are ordinary rows and can be added to or
// renamed like any other.
const STARTER_CATEGORIES = ["Marketing", "Payroll", "Tools"];

export async function signUp(email: string, password: string): Promise<UserDto> {
  const passwordHash = await hashPassword(password);

  try {
    return await db.transaction(async (tx) => {
      const [user] = await tx
        .insert(users)
        .values({ email, passwordHash })
        .returning({ id: users.id, email: users.email });

      await tx
        .insert(categories)
        .values(STARTER_CATEGORIES.map((name) => ({ userId: user.id, name })));

      return user;
    });
  } catch (error) {
    if (isUniqueViolation(error, "users_email_unique")) {
      throw validation("An account with that email already exists.");
    }
    throw error;
  }
}

export async function signIn(email: string, password: string): Promise<UserDto> {
  const [user] = await db
    .select({ id: users.id, email: users.email, passwordHash: users.passwordHash })
    .from(users)
    .where(eq(users.email, email));

  // Same error and roughly the same work either way, so the response doesn't
  // reveal whether the address is registered.
  const ok = user
    ? await verifyPassword(password, user.passwordHash)
    : await verifyPassword(password, "$2a$10$invalidinvalidinvalidinvalidinvalidinvalidinvalidinv");

  if (!user || !ok) {
    throw new AppError("UNAUTHORIZED", 401, "That email and password don't match.");
  }

  return { id: user.id, email: user.email };
}

export async function getUser(userId: string): Promise<UserDto | null> {
  const [user] = await db
    .select({ id: users.id, email: users.email })
    .from(users)
    .where(eq(users.id, userId));

  return user ?? null;
}

/**
 * The single definition of "signed in", for every page that gates on it.
 *
 * A validly signed token is not enough: it outlives the row it points at, and
 * `db:seed` recreates the demo account with a new id. Pages that disagreed
 * about this — one checking the token, the other the row — bounced the browser
 * between them forever.
 */
export async function getCurrentUser(): Promise<UserDto | null> {
  const userId = await getUserId();
  return userId ? getUser(userId) : null;
}
