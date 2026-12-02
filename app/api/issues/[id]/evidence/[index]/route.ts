import { NextRequest } from "next/server";
import { fail, handleError } from "@/lib/api";
import { getSession } from "@/lib/auth";
import { query } from "@/lib/db";
import { getTigrisDownloadUrl } from "@/lib/services/tigris-storage.service";

export const dynamic = "force-dynamic";
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string; index: string }> }) {
  try {
    if (!await getSession()) return fail("Unauthorized", 401);
    const { id, index: rawIndex } = await params;
    const index = Number(rawIndex);
    if (!Number.isInteger(index) || index < 0) return fail("Evidence not found", 404);
    const rows = await query<{ Evidence: unknown }>(`SELECT "Evidence" FROM "DATA_Issues" WHERE "IsActive" = true AND ("NewId"::text = $1 OR ('BUG-' || lpad("Id"::text, 3, '0')) = $1) LIMIT 1`, [id]);
    const evidence = Array.isArray(rows[0]?.Evidence) ? rows[0].Evidence as { name?: string; storageKey?: string }[] : [];
    const file = evidence[index];
    if (!file?.storageKey || typeof file.name !== "string") return fail("Evidence not found", 404);
    return Response.redirect(getTigrisDownloadUrl(file.storageKey, file.name), 302);
  } catch (error) { return handleError(error); }
}
