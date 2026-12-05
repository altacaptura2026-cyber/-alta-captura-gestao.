import { createClient } from "@supabase/supabase-js";
import { createHmac, timingSafeEqual } from "node:crypto";
import {
  validateSettings,
  emptySettings,
  chooseRule,
  handoff,
  type Event,
} from "./rules";
export class ConnectorError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}
export function config() {
  return {
    accountId: process.env.INSTAGRAM_ACCOUNT_ID || "",
    token: process.env.INSTAGRAM_ACCESS_TOKEN || "",
    version: process.env.META_GRAPH_VERSION || "",
    secret: process.env.INSTAGRAM_APP_SECRET || "",
    verify: process.env.INSTAGRAM_WEBHOOK_VERIFY_TOKEN || "",
    workspace: process.env.INSTAGRAM_WORKSPACE_ID || "",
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
export function apiError(e: unknown) {
  return Response.json(
    {
      error:
        e instanceof ConnectorError
          ? e.message
          : "Não foi possível concluir. Verifique a configuração e tente novamente.",
    },
    {
      status: e instanceof ConnectorError ? e.status : 500,
      headers: { "Cache-Control": "no-store" },
    },
  );
}
export async function authorize(
  request: Request,
  write = false,
  workspaceId = config().workspace,
  channel = "Instagram",
) {
  // O armazenamento dos conectores ainda usa o Supabase; sem ele configurado,
  // a conexão fica desligada (o simulador da tela continua funcionando).
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
    key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key || !workspaceId)
    throw new ConnectorError(
      "Conexão " + channel + " ainda não configurada.",
      503,
    );
  const token = request.headers
    .get("authorization")
    ?.match(/^Bearer (.+)$/)?.[1];
  if (!token)
    throw new ConnectorError(
      "Entre na gestão para acessar " + channel + ".",
      401,
    );
  const db = createClient(url, key, {
    global: { headers: { Authorization: "Bearer " + token } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: user, error } = await db.auth.getUser(token);
  if (error || !user.user)
    throw new ConnectorError("Sua sessão expirou. Entre novamente.", 401);
  const { data: member, error: failure } = await db
    .from("agency_members")
    .select("role")
    .eq("workspace_id", workspaceId)
    .eq("user_id", user.user.id)
    .maybeSingle();
  if (
    failure ||
    !member ||
    !["admin", "editor", "viewer"].includes(member.role) ||
    (write && !["admin", "editor"].includes(member.role))
  )
    throw new ConnectorError("Sua conta não tem acesso a esta operação.", 403);
  return db;
}
export async function graph(
  path: string,
  query: Record<string, string> = {},
  body?: object,
) {
  const c = config();
  if (!isConfigured())
    throw new ConnectorError("Configure a conta Instagram no servidor.", 503);
  if (!/^[\w/-]+$/.test(path)) throw new ConnectorError("Destino inválido.");
  const url = new URL("https://graph.instagram.com/" + c.version + "/" + path);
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
export function validSignature(
  raw: string,
  signature: string | null,
  secret: string,
) {
  if (!secret || !signature || !/^sha256=[a-f0-9]{64}$/.test(signature))
    return false;
  const expected = Buffer.from(
    createHmac("sha256", secret).update(raw).digest("hex"),
    "hex",
  );
  return timingSafeEqual(expected, Buffer.from(signature.slice(7), "hex"));
}
export function serviceDb() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
    key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key)
    throw new ConnectorError(
      "Armazenamento do bot ainda não configurado.",
      503,
    );
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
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
    .from("agency_instagram_settings")
    .select("settings")
    .eq("workspace_id", c.workspace)
    .maybeSingle();
  if (error) throw new ConnectorError("Instalação do Instagram pendente.", 503);
  const settings = validateSettings(row?.settings || emptySettings);
  if (!settings.enabled) return "paused";
  if (event.channel === "direct" && handoff(event.text)) {
    const { error } = await db.from("agency_instagram_handoffs").upsert({
      workspace_id: c.workspace,
      sender_id: event.senderId,
      until_at: new Date(now + 86400000).toISOString(),
    });
    if (error) throw new ConnectorError("Falha ao pausar atendimento.", 503);
    return "handoff";
  }
  if (event.channel === "direct") {
    const { data: pause, error } = await db
      .from("agency_instagram_handoffs")
      .select("until_at")
      .eq("workspace_id", c.workspace)
      .eq("sender_id", event.senderId)
      .maybeSingle();
    if (error) throw new ConnectorError("Falha ao verificar atendimento.", 503);
    if (pause && Date.parse(pause.until_at) > now) return "handoff";
  }
  const rule = chooseRule(settings, event.channel, event.text);
  if (!rule) return "unmatched";
  const { error: claim } = await db.from("agency_instagram_events").insert({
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
    .from("agency_instagram_events")
    .select("event_id", { head: true, count: "exact" })
    .eq("workspace_id", c.workspace)
    .eq("sender_id", event.senderId)
    .gte("created_at", new Date(now - 60000).toISOString());
  if (rateError || typeof count !== "number" || count > 1) {
    await db
      .from("agency_instagram_events")
      .update({ status: "limited" })
      .eq("workspace_id", c.workspace)
      .eq("event_id", event.id);
    return "limited";
  }
  try {
    const response =
      event.channel === "comment"
        ? await send(event.targetId + "/replies", {}, { message: rule.reply })
        : await send(
            c.accountId + "/messages",
            {},
            {
              recipient: { id: event.senderId },
              message: { text: rule.reply },
            },
          );
    if (!response.id && !response.message_id)
      throw new ConnectorError("A Meta não confirmou o envio.", 502);
    const { error } = await db
      .from("agency_instagram_events")
      .update({ status: "sent" })
      .eq("workspace_id", c.workspace)
      .eq("event_id", event.id);
    if (error)
      throw new ConnectorError("Envio sem confirmação no registro.", 503);
    return "sent";
  } catch (e) {
    await db
      .from("agency_instagram_events")
      .update({ status: "failed" })
      .eq("workspace_id", c.workspace)
      .eq("event_id", event.id);
    throw e;
  }
}
