import { db, fail, json, readBody, requireUser } from "@/server/http";
import { deleteRole, listRoles, saveRole } from "@/server/store";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// Cargos e permissões por módulo. Só o dono (validado no servidor).
export async function GET(request: Request) {
  try {
    const user = requireUser(request);
    const workspace = new URL(request.url).searchParams.get("workspace") || "";
    return json({ roles: listRoles(db(), user, workspace) });
  } catch (e) {
    return fail(e);
  }
}
export async function POST(request: Request) {
  try {
    const user = requireUser(request);
    const body = await readBody(request);
    const workspace = String(body.workspaceId || "");
    if (body.action === "delete") {
      deleteRole(db(), user, workspace, String(body.id || ""));
      return json({ ok: true });
    }
    const id = saveRole(db(), user, workspace, {
      id: body.id ? String(body.id) : undefined,
      name: String(body.name || ""),
      permissions: body.permissions,
    });
    return json({ id });
  } catch (e) {
    return fail(e);
  }
}
