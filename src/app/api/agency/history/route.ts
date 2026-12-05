import { db, fail, json, requireUser } from "@/server/http";
import { listHistory } from "@/server/store";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// Histórico de alterações (quem, o quê, quando). Só o dono.
export async function GET(request: Request) {
  try {
    const user = requireUser(request);
    const params = new URL(request.url).searchParams;
    return json({
      items: listHistory(db(), user, params.get("workspace") || "", Number(params.get("limit")) || 50, params.get("entity") || undefined),
    });
  } catch (e) {
    return fail(e);
  }
}
