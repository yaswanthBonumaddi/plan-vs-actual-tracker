import { NextResponse, type NextRequest } from "next/server";

import { handler } from "@/lib/api-error";
import { requireUserId } from "@/lib/auth";
import { createCategorySchema } from "@/lib/schemas";
import { createCategory, listCategories } from "@/server/categories";

export const GET = handler(async () => {
  const userId = await requireUserId();
  return NextResponse.json({ categories: await listCategories(userId) });
});

export const POST = handler(async (request: NextRequest) => {
  const userId = await requireUserId();
  const { name } = createCategorySchema.parse(await request.json());
  return NextResponse.json({ category: await createCategory(userId, name) }, { status: 201 });
});
