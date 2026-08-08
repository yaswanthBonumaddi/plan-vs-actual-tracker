import { NextResponse, type NextRequest } from "next/server";

import { handler } from "@/lib/api-error";
import { startSession } from "@/lib/auth";
import { credentialsSchema } from "@/lib/schemas";
import { signUp } from "@/server/users";

export const POST = handler(async (request: NextRequest) => {
  const { email, password } = credentialsSchema.parse(await request.json());
  const user = await signUp(email, password);
  await startSession(user.id);
  return NextResponse.json({ user }, { status: 201 });
});
