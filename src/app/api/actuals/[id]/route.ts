import { NextResponse, type NextRequest } from "next/server";

import { handler } from "@/lib/api-error";
import { requireUserId } from "@/lib/auth";
import { createActualSchema } from "@/lib/schemas";
import { deleteActual, updateActual } from "@/server/actuals";

type Context = { params: Promise<{ id: string }> };

export const PATCH = handler(async (request: NextRequest, { params }: Context) => {
  const userId = await requireUserId();
  const { id } = await params;
  const body = createActualSchema.parse(await request.json());

  const actual = await updateActual(userId, id, {
    categoryId: body.categoryId,
    month: body.month,
    amountCents: body.amount,
    note: body.note ?? null,
  });

  return NextResponse.json({ actual });
});

export const DELETE = handler(async (_request: NextRequest, { params }: Context) => {
  const userId = await requireUserId();
  const { id } = await params;

  await deleteActual(userId, id);
  return NextResponse.json({ ok: true });
});
