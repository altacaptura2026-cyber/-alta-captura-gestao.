import { db, fail, json, readBody, requireUser } from "@/server/http";
import { createApprovalLink } from "@/server/store";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// Gera o link de aprovação de um conteúdo (quem edita Demandas).
export async function POST(request: Request) {
  try {
    const user = requireUser(request);
    const body = await readBody(request);
    const link = createApprovalLink(db(), user, String(body.workspaceId || ""), String(body.taskId || ""), body.renew === true);
    return json(link);
  } catch (e) {
    return fail(e);
  }
}
