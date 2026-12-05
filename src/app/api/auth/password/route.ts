import { clearCookie, db, fail, json, rateLimit, readBody, requireUser } from "@/server/http";
import { changeOwnPassword } from "@/server/store";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function POST(request: Request) {
  try {
    const user = requireUser(request);
    const body = await readBody(request);
    rateLimit(request, "password:" + user.id, 5);
    changeOwnPassword(db(), user, String(body.current || ""), String(body.next || ""));
    return json({ ok: true }, 200, { "Set-Cookie": clearCookie() });
  } catch (e) {
    return fail(e);
  }
}
