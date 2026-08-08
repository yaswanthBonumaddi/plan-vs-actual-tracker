import { NextResponse } from "next/server";

import { handler } from "@/lib/api-error";
import { getUserId } from "@/lib/auth";
import { getUser } from "@/server/users";

export const GET = handler(async () => {
  const userId = await getUserId();
  const user = userId ? await getUser(userId) : null;
  return NextResponse.json({ user });
});
