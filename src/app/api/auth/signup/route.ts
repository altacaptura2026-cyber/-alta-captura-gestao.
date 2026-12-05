import { db, fail, json, rateLimit, readBody, sessionCookie } from "@/server/http";
import { createSession, signUp } from "@/server/store";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// Cria a conta. A primeira conta do sistema vira o dono; as demais só entram depois
// que o dono vincula o e-mail a uma pessoa da equipe.
export async function POST(request: Request) {
  try {
    const body = await readBody(request);
    rateLimit(request, "signup", 5, 60 * 60_000);
    const user = signUp(db(), String(body.email || ""), String(body.password || ""));
    const session = createSession(db(), user.id);
    return json({ ok: true, email: user.email, owner: user.owner }, 201, { "Set-Cookie": sessionCookie(session.token, session.expires) });
  } catch (e) {
    return fail(e);
  }
}
