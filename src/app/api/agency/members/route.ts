import { db, fail, json, readBody, requireUser } from "@/server/http";
import { grantAccess, listMembers, resetEmployeePassword, revokeEmployee } from "@/server/store";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// Acessos da equipe: listar, liberar, remover e redefinir senha. Só o dono (validado no servidor).
export async function GET(request: Request) {
  try {
    const user = requireUser(request);
    const workspace = new URL(request.url).searchParams.get("workspace") || "";
    return json({ members: listMembers(db(), user, workspace) });
  } catch (e) {
    return fail(e);
  }
}
export async function POST(request: Request) {
  try {
    const user = requireUser(request);
    const body = await readBody(request);
    const workspace = String(body.workspaceId || "");
    if (body.action === "revoke") revokeEmployee(db(), user, workspace, String(body.userId || ""));
    else if (body.action === "reset-password")
      resetEmployeePassword(db(), user, workspace, String(body.userId || ""), String(body.password || ""));
    else
      grantAccess(db(), user, workspace, {
        email: String(body.email || ""),
        teamId: body.teamId ? String(body.teamId) : undefined,
        roleId: body.roleId ? String(body.roleId) : undefined,
      });
    return json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
