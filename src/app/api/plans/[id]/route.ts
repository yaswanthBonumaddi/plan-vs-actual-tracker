import { NextResponse, type NextRequest } from "next/server";

import { handler } from "@/lib/api-error";
import { requireUserId } from "@/lib/auth";
import { updatePlanSchema } from "@/lib/schemas";
import { deletePlan, updatePlanAmount } from "@/server/plans";

type Context = { params: Promise<{ id: string }> };

export const PATCH = handler(async (request: NextRequest, { params }: Context) => {
  const userId = await requireUserId();
  const { id } = await params;
  const { amount } = updatePlanSchema.parse(await request.json());

  return NextResponse.json({ plan: await updatePlanAmount(userId, id, amount) });
});

export const DELETE = handler(async (_request: NextRequest, { params }: Context) => {
  const userId = await requireUserId();
  const { id } = await params;

  await deletePlan(userId, id);
  return NextResponse.json({ ok: true });
});
