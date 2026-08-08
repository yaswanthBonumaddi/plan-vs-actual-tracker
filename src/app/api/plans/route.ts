import { NextResponse, type NextRequest } from "next/server";

import { handler } from "@/lib/api-error";
import { requireUserId } from "@/lib/auth";
import { createPlanSchema, parseRange } from "@/lib/schemas";
import { createPlan, listPlans } from "@/server/plans";

export const GET = handler(async (request: NextRequest) => {
  const userId = await requireUserId();
  const { from, to } = parseRange(request.nextUrl.searchParams);
  return NextResponse.json({ plans: await listPlans(userId, from, to) });
});

export const POST = handler(async (request: NextRequest) => {
  const userId = await requireUserId();
  const { categoryId, month, amount } = createPlanSchema.parse(await request.json());

  const plan = await createPlan(userId, { categoryId, month, amountCents: amount });
  return NextResponse.json({ plan }, { status: 201 });
});
