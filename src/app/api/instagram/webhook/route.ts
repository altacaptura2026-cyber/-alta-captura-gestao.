import {
  config,
  validSignature,
  processEvent,
  isConfigured,
  apiError,
} from "@/lib/instagram/server";
import { eventsFromWebhook } from "@/lib/instagram/rules";
export const runtime = "nodejs";
export async function GET(request: Request) {
  const p = new URL(request.url).searchParams,
    c = config();
  if (
    c.verify &&
    p.get("hub.mode") === "subscribe" &&
    p.get("hub.verify_token") === c.verify
  )
    return new Response(p.get("hub.challenge") || "");
  return new Response("Forbidden", { status: 403 });
}
export async function POST(request: Request) {
  const c = config();
  if (!isConfigured() || !c.secret)
    return new Response("Not configured", { status: 503 });
  if (Number(request.headers.get("content-length") || 0) > 250000)
    return new Response("Too large", { status: 413 });
  const raw = await request.text();
  if (raw.length > 250000) return new Response("Too large", { status: 413 });
  if (
    !validSignature(raw, request.headers.get("x-hub-signature-256"), c.secret)
  )
    return new Response("Forbidden", { status: 403 });
  try {
    const events = eventsFromWebhook(JSON.parse(raw), c.accountId);
    for (const event of events) await processEvent(event);
    return Response.json({ received: true });
  } catch (e) {
    return apiError(e);
  }
}
