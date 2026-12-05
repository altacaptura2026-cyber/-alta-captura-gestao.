import { db, fail, json, rateLimit, readBody } from "@/server/http";
import { decideApproval, readApproval } from "@/server/store";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// Página pública de aprovação do cliente: sem login, só com o link (token) gerado pela agência.
export async function GET(request: Request, ctx: { params: Promise<{ token: string }> }) {
  try {
    const { token } = await ctx.params;
    rateLimit(request, "approval-read:" + token, 120);
    return json(readApproval(db(), token));
  } catch (e) {
    return fail(e);
  }
}
export async function POST(request: Request, ctx: { params: Promise<{ token: string }> }) {
  try {
    const { token } = await ctx.params;
    rateLimit(request, "approval-decide:" + token, 20);
    const body = await readBody(request);
    const result = decideApproval(db(), token, {
      decision: String(body.decision || ""),
      name: String(body.name || ""),
      comment: body.comment === undefined ? undefined : String(body.comment),
    });
    return json({ ok: true, ...result });
  } catch (e) {
    return fail(e);
  }
}
