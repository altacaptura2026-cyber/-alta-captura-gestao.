import { db, fail, json, readCookie } from "@/server/http";
import { sessionUser, setupRequired } from "@/server/store";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  try {
    const user = sessionUser(db(), readCookie(request));
    return json({ email: user?.email || "", setupRequired: setupRequired(db()) });
  } catch (e) {
    return fail(e);
  }
}
