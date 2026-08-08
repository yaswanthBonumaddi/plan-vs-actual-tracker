import { NextResponse, type NextRequest } from "next/server";

import { handler, validation } from "@/lib/api-error";
import { requireUserId } from "@/lib/auth";
import { importActuals } from "@/server/import";

const MAX_BYTES = 1_000_000;

/** Accepts a multipart upload from the browser, or `{ "csv": "..." }` for scripts. */
async function readCsv(request: NextRequest): Promise<string> {
  const contentType = request.headers.get("content-type") ?? "";

  if (contentType.includes("multipart/form-data")) {
    const file = (await request.formData()).get("file");
    if (!(file instanceof File)) throw validation("Attach a CSV file under the `file` field.");
    if (file.size > MAX_BYTES) throw validation("That file is larger than 1 MB.");
    return file.text();
  }

  const body = await request.json().catch(() => null);
  const csv = (body as { csv?: unknown } | null)?.csv;
  if (typeof csv !== "string") throw validation("Send a CSV file, or JSON with a `csv` string.");
  if (csv.length > MAX_BYTES) throw validation("That file is larger than 1 MB.");
  return csv;
}

export const POST = handler(async (request: NextRequest) => {
  const userId = await requireUserId();
  const csv = await readCsv(request);

  return NextResponse.json(await importActuals(userId, csv), { status: 201 });
});
