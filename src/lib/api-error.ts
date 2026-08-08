import { NextResponse } from "next/server";
import { ZodError } from "zod";

export type ErrorCode =
  | "VALIDATION_ERROR"
  | "UNAUTHORIZED"
  | "NOT_FOUND"
  | "DUPLICATE_PLAN"
  | "PERIOD_LOCKED"
  | "INTERNAL_ERROR";

export class AppError extends Error {
  constructor(
    readonly code: ErrorCode,
    readonly status: number,
    message: string,
    readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "AppError";
  }
}

export const unauthorized = () =>
  new AppError("UNAUTHORIZED", 401, "Sign in to continue.");

// 404 rather than 403 for another user's row: confirming it exists is itself a leak.
export const notFound = (what: string) =>
  new AppError("NOT_FOUND", 404, `That ${what} does not exist.`);

export const validation = (message: string, details?: Record<string, unknown>) =>
  new AppError("VALIDATION_ERROR", 400, message, details);

export const duplicatePlan = (month: string, categoryName: string) =>
  new AppError(
    "DUPLICATE_PLAN",
    409,
    `${categoryName} already has a target for ${month}. Edit it instead of adding a second one.`,
    { month, category: categoryName },
  );

export const periodLocked = (month: string) =>
  new AppError(
    "PERIOD_LOCKED",
    409,
    `${month} is locked. Unlock the period before editing it.`,
    { month },
  );

export function toErrorResponse(error: unknown): NextResponse {
  if (error instanceof AppError) {
    return NextResponse.json(
      { error: { code: error.code, message: error.message, details: error.details } },
      { status: error.status },
    );
  }

  if (error instanceof ZodError) {
    const fields = error.issues.map((i) => ({
      field: i.path.join(".") || "(body)",
      message: i.message,
    }));
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: fields.map((f) => `${f.field}: ${f.message}`).join("; "),
          details: { fields },
        },
      },
      { status: 400 },
    );
  }

  console.error("Unhandled error:", error);
  return NextResponse.json(
    { error: { code: "INTERNAL_ERROR", message: "Something went wrong." } },
    { status: 500 },
  );
}

/** Wraps a route handler so thrown AppErrors become the shared error envelope. */
export function handler<Args extends unknown[]>(
  fn: (...args: Args) => Promise<NextResponse>,
) {
  return async (...args: Args): Promise<NextResponse> => {
    try {
      return await fn(...args);
    } catch (error) {
      return toErrorResponse(error);
    }
  };
}
