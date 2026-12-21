import { db, fail, json, rateLimit, readBody, sessionCookie } from "@/server/http";
import { acceptInvite, createSession, readInvite } from "@/server/store";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// Convite da equipe: sem login, só com o link (token) gerado pelo dono.
export async function GET(request: Request, ctx: { params: Promise<{ token: string }> }) {
  try {
    const { token } = await ctx.params;
    rateLimit(request, "invite-read", 60);
    return json(readInvite(db(), token));
  } catch (e) {
    return fail(e);
  }
}
export async function POST(request: Request, ctx: { params: Promise<{ token: string }> }) {
  try {
    const { token } = await ctx.params;
    rateLimit(request, "invite-accept", 15);
    const body = await readBody(request);
    const user = acceptInvite(db(), token, String(body.email || ""), String(body.password || ""), String(body.name || ""));
    const session = createSession(db(), user.id);
    return json({ ok: true, email: user.email, kind: user.kind }, 201, { "Set-Cookie": sessionCookie(session.token, session.expires) });
  } catch (e) {
    return fail(e);
  }
}
