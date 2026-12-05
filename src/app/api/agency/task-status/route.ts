import { db, fail, json, readBody, requireUser } from "@/server/http";
import { employeeStatus } from "@/server/store";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function POST(request: Request) {
  try {
    const user = requireUser(request);
    const body = await readBody(request);
    const version = employeeStatus(db(), user, String(body.workspaceId || ""), String(body.taskId || ""), String(body.status || ""), Number(body.version));
    return json({ version });
  } catch (e) {
    return fail(e);
  }
}
