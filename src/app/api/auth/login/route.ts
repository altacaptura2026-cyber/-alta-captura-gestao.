import { db, fail, json, rateLimit, readBody, sessionCookie } from "@/server/http";
import { login } from "@/server/store";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function POST(request: Request) {
  try {
    const body = await readBody(request);
    const email = String(body.email || "");
    rateLimit(request, "login:" + email);
    const session = login(db(), email, String(body.password || ""));
    return json({ ok: true, email: email.trim().toLowerCase() }, 200, { "Set-Cookie": sessionCookie(session.token, session.expires) });
  } catch (e) {
    return fail(e);
  }
}
