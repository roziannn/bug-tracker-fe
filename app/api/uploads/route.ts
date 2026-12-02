import { NextRequest } from "next/server";
import { fail, handleError, ok } from "@/lib/api";
import { getSession } from "@/lib/auth";
import { createStorageKey, uploadToTigris } from "@/lib/services/tigris-storage.service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    if (!await getSession()) return fail("Unauthorized", 401);
    const form = await request.formData();
    const file = form.get("file");
    const area = form.get("area");
    if (!(file instanceof File) || (area !== "issues" && area !== "service-requests")) return fail("Invalid upload", 400);
    if (!file.name || file.name.length > 255 || file.size < 1 || file.size > 5 * 1024 * 1024) return fail("File must be between 1 byte and 5 MB", 400);
    const key = createStorageKey(area, file.name);
    await uploadToTigris(key, file);
    return ok({ storageKey: key, name: file.name, size: file.size, mimeType: file.type || "application/octet-stream" }, 201);
  } catch (error) { return handleError(error); }
}
