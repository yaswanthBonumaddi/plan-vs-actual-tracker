import { NextResponse, type NextRequest } from "next/server";

import { handler } from "@/lib/api-error";
import { requireUserId } from "@/lib/auth";
import { lockSchema } from "@/lib/schemas";
import { unlockMonth } from "@/server/locks";

type Context = { params: Promise<{ month: string }> };

export const DELETE = handler(async (_request: NextRequest, { params }: Context) => {
  const userId = await requireUserId();
  const { month } = lockSchema.parse(await params);

  return NextResponse.json({ lock: await unlockMonth(userId, month) });
});
