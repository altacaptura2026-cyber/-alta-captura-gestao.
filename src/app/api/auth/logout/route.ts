import { clearCookie, db, fail, json, readCookie } from "@/server/http";
import { logout } from "@/server/store";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function POST(request: Request) {
  try {
    logout(db(), readCookie(request));
    return json({ ok: true }, 200, { "Set-Cookie": clearCookie() });
  } catch (e) {
    return fail(e);
  }
}
