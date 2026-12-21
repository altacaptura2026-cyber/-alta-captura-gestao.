import { db, fail, json, readBody, requireUser } from "@/server/http";
import { createInvite, listInvites, revokeInvite } from "@/server/store";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// Convites da equipe: listar, gerar e cancelar. Só o dono (validado no servidor).
export async function GET(request: Request) {
  try {
    const user = requireUser(request);
    const workspace = new URL(request.url).searchParams.get("workspace") || "";
    return json({ invites: listInvites(db(), user, workspace) });
  } catch (e) {
    return fail(e);
  }
}
export async function POST(request: Request) {
  try {
    const user = requireUser(request);
    const body = await readBody(request);
    const workspace = String(body.workspaceId || "");
    if (body.action === "revoke") {
      revokeInvite(db(), user, workspace, String(body.token || ""));
      return json({ ok: true });
    }
    return json({
      ok: true,
      ...createInvite(db(), user, workspace, {
        teamId: body.teamId ? String(body.teamId) : undefined,
        roleId: body.roleId ? String(body.roleId) : undefined,
        newEmployee: body.newEmployee === true,
      }),
    });
  } catch (e) {
    return fail(e);
  }
}
