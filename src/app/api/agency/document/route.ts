import { db, fail, json, readBody, requireUser } from "@/server/http";
import { getDocument, saveDocument } from "@/server/store";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  try {
    const user = requireUser(request);
    const workspace = new URL(request.url).searchParams.get("workspace") || undefined;
    return json(getDocument(db(), user, workspace));
  } catch (e) {
    return fail(e);
  }
}
export async function PUT(request: Request) {
  try {
    const user = requireUser(request);
    const body = await readBody(request);
    const version = saveDocument(db(), user, String(body.workspaceId || ""), body.data, Number(body.version));
    return json({ version });
  } catch (e) {
    return fail(e);
  }
}
