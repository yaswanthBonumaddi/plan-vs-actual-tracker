import { NextResponse, type NextRequest } from "next/server";

import { handler } from "@/lib/api-error";
import { requireUserId } from "@/lib/auth";
import { lockSchema } from "@/lib/schemas";
import { listLocks, lockMonth } from "@/server/locks";

export const GET = handler(async () => {
  const userId = await requireUserId();
  return NextResponse.json({ locks: await listLocks(userId) });
});

export const POST = handler(async (request: NextRequest) => {
  const userId = await requireUserId();
  const { month } = lockSchema.parse(await request.json());
  return NextResponse.json({ lock: await lockMonth(userId, month) }, { status: 201 });
});
