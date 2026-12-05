import {
  ConnectorError,
  apiError,
  validSignature,
  serviceDb,
  authorize as authorizeBase,
} from "../instagram/server";
export {
  ConnectorError,
  apiError,
  validSignature,
  serviceDb,
} from "../instagram/server";
import {
  validateSettings,
  emptySettings,
  chooseRule,
  handoff,
  type Event,
} from "./rules";
export function config() {
  return {
    accountId: process.env.WHATSAPP_PHONE_NUMBER_ID || "",
    token: process.env.WHATSAPP_ACCESS_TOKEN || "",
    version:
      process.env.WHATSAPP_GRAPH_VERSION ||
      process.env.META_GRAPH_VERSION ||
      "",
    secret: process.env.WHATSAPP_APP_SECRET || "",
    verify: process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN || "",
    workspace: process.env.WHATSAPP_WORKSPACE_ID || "",
  };
}
export function isConfigured() {
  const c = config();
  return Boolean(
    c.accountId && c.token && /^v\d+\.0$/.test(c.version) && c.workspace,
  );
}
export function botReady() {
  const c = config();
  return Boolean(
    isConfigured() &&
    c.secret &&
    c.verify &&
    process.env.SUPABASE_SERVICE_ROLE_KEY,
  );
}
export async function authorize(request: Request, write = false) {
  return authorizeBase(request, write, config().workspace, "WhatsApp");
}
export async function graph(
  path: string,
  query: Record<string, string> = {},
  body?: object,
) {
  const c = config();
  if (!isConfigured())
    throw new ConnectorError("Configure a conta WhatsApp no servidor.", 503);
  if (!/^[\w/-]+$/.test(path)) throw new ConnectorError("Destino inválido.");
  const url = new URL("https://graph.facebook.com/" + c.version + "/" + path);
  for (const [k, v] of Object.entries(query)) url.searchParams.set(k, v);
  const response = await fetch(url, {
    method: body ? "POST" : "GET",
    headers: {
      Authorization: "Bearer " + c.token,
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(12000),
  });
  const json = await response.json();
  if (!response.ok || json.error)
    throw new ConnectorError(
      response.status === 429
        ? "Limite da Meta atingido. Tente novamente mais tarde."
        : "A Meta recusou a solicitação. Confira token e permissões.",
      response.status === 429 ? 429 : 502,
    );
  return json;
}
export async function verifyActivation(dependencies?: {
  db?: ReturnType<typeof serviceDb>;
  readAccount?: typeof graph;
}) {
  if (!botReady()) throw new ConnectorError("Configuração do WhatsApp incompleta no servidor.", 503);
  const db = dependencies?.db || serviceDb();
  const results = await Promise.all([
    db.from("agency_whatsapp_settings").select("workspace_id").eq("workspace_id", config().workspace).limit(1),
    db.from("agency_whatsapp_events").select("event_id").eq("workspace_id", config().workspace).limit(1),
    db.from("agency_whatsapp_handoffs").select("sender_id").eq("workspace_id", config().workspace).limit(1),
  ]);
  if (results.some(result => result.error)) throw new ConnectorError("Armazenamento do WhatsApp indisponível. Solicite a revisão da instalação.", 503);
  const profile = await (dependencies?.readAccount || graph)(config().accountId, { fields: "id,display_phone_number" });
  if (String(profile.id || "") !== config().accountId || !profile.display_phone_number)
    throw new ConnectorError("A Meta não confirmou o número configurado. Revise a conexão.", 502);
}
export async function processEvent(
  event: Event,
  dependencies?: {
    db?: ReturnType<typeof serviceDb>;
    send?: typeof graph;
    now?: number;
  },
) {
  const c = config(),
    db = dependencies?.db || serviceDb(),
    now = dependencies?.now ?? Date.now(),
    send = dependencies?.send || graph;
  if (
    !event.timestamp ||
    event.timestamp > now + 60000 ||
    now - event.timestamp > 24 * 60 * 60 * 1000
  )
    return "expired";
  const { data: row, error } = await db
    .from("agency_whatsapp_settings")
    .select("settings")
    .eq("workspace_id", c.workspace)
    .maybeSingle();
  if (error) throw new ConnectorError("Instalação do WhatsApp pendente.", 503);
  const settings = validateSettings(row?.settings || emptySettings);
  if (!settings.enabled) return "paused";
  if (event.channel === "direct" && handoff(event.text)) {
    const { error } = await db.from("agency_whatsapp_handoffs").upsert({
      workspace_id: c.workspace,
      sender_id: event.senderId,
      until_at: new Date(now + 86400000).toISOString(),
    });
    if (error) throw new ConnectorError("Falha ao pausar atendimento.", 503);
    return "handoff";
  }
  if (event.channel === "direct") {
    const { data: pause, error } = await db
      .from("agency_whatsapp_handoffs")
      .select("until_at")
      .eq("workspace_id", c.workspace)
      .eq("sender_id", event.senderId)
      .maybeSingle();
    if (error) throw new ConnectorError("Falha ao verificar atendimento.", 503);
    if (pause && Date.parse(pause.until_at) > now) return "handoff";
  }
  const rule = chooseRule(settings, event.channel, event.text);
  if (!rule) return "unmatched";
  const { error: claim } = await db.from("agency_whatsapp_events").insert({
    workspace_id: c.workspace,
    event_id: event.id,
    sender_id: event.senderId,
    channel: event.channel,
    rule_name: rule.name,
    status: "processing",
  });
  if (claim?.code === "23505") return "duplicate";
  if (claim) throw new ConnectorError("Falha ao registrar evento.", 503);
  const { count, error: rateError } = await db
    .from("agency_whatsapp_events")
    .select("event_id", { head: true, count: "exact" })
    .eq("workspace_id", c.workspace)
    .eq("sender_id", event.senderId)
    .gte("created_at", new Date(now - 60000).toISOString());
  if (rateError || typeof count !== "number" || count > 10) {
    await db
      .from("agency_whatsapp_events")
      .update({ status: "limited" })
      .eq("workspace_id", c.workspace)
      .eq("event_id", event.id);
    return "limited";
  }
  try {
    const response = await send(
      c.accountId + "/messages",
      {},
      {
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to: event.senderId,
        type: "text",
        text: { body: rule.reply, preview_url: false },
      },
    );
    if (!response.messages?.[0]?.id)
      throw new ConnectorError("A Meta não confirmou o envio.", 502);
    const { error } = await db
      .from("agency_whatsapp_events")
      .update({ status: "sent" })
      .eq("workspace_id", c.workspace)
      .eq("event_id", event.id);
    if (error)
      throw new ConnectorError("Envio sem confirmação no registro.", 503);
    return "sent";
  } catch (e) {
    await db
      .from("agency_whatsapp_events")
      .update({ status: "failed" })
      .eq("workspace_id", c.workspace)
      .eq("event_id", event.id);
    throw e;
  }
}
