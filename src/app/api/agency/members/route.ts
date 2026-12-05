import { db, fail, json, readBody, requireUser } from "@/server/http";
import { grantEmployee, listEmployees, resetEmployeePassword, revokeEmployee } from "@/server/store";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// Acessos da equipe: listar, liberar, remover e redefinir senha. Só o dono (validado no servidor).
export async function GET(request: Request) {
  try {
    const user = requireUser(request);
    const workspace = new URL(request.url).searchParams.get("workspace") || "";
    return json({ members: listEmployees(db(), user, workspace) });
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
    else grantEmployee(db(), user, workspace, String(body.email || ""), String(body.teamId || ""));
    return json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
