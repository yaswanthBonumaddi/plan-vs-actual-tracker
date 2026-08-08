import { NextResponse, type NextRequest } from "next/server";

import { handler } from "@/lib/api-error";
import { startSession } from "@/lib/auth";
import { credentialsSchema } from "@/lib/schemas";
import { signIn } from "@/server/users";

export const POST = handler(async (request: NextRequest) => {
  const { email, password } = credentialsSchema.parse(await request.json());
  const user = await signIn(email, password);
  await startSession(user.id);
  return NextResponse.json({ user });
});
