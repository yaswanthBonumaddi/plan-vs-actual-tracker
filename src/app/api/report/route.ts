import { NextResponse, type NextRequest } from "next/server";

import { handler } from "@/lib/api-error";
import { requireUserId } from "@/lib/auth";
import { parseRange } from "@/lib/schemas";
import { getReport } from "@/server/report";

export const GET = handler(async (request: NextRequest) => {
  const userId = await requireUserId();
  const { from, to } = parseRange(request.nextUrl.searchParams);

  return NextResponse.json(await getReport(userId, from, to));
});
