import { NextResponse, type NextRequest } from "next/server";

import { handler } from "@/lib/api-error";
import { requireUserId } from "@/lib/auth";
import { createActualSchema, parseRange } from "@/lib/schemas";
import { createActual, listActuals } from "@/server/actuals";

export const GET = handler(async (request: NextRequest) => {
  const userId = await requireUserId();
  const params = request.nextUrl.searchParams;
  const { from, to } = parseRange(params);

  const actuals = await listActuals(userId, {
    fromMonth: from,
    toMonth: to,
    categoryId: params.get("categoryId") ?? undefined,
  });

  return NextResponse.json({ actuals });
});

export const POST = handler(async (request: NextRequest) => {
  const userId = await requireUserId();
  const body = createActualSchema.parse(await request.json());

  const actual = await createActual(userId, {
    categoryId: body.categoryId,
    month: body.month,
    amountCents: body.amount,
    note: body.note ?? null,
  });

  return NextResponse.json({ actual }, { status: 201 });
});
