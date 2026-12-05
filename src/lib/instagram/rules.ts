export type Rule = {
  id: string;
  name: string;
  channel: "comment" | "direct";
  keywords: string;
  reply: string;
  enabled: boolean;
};
export type Settings = { enabled: boolean; rules: Rule[] };
export const emptySettings: Settings = { enabled: false, rules: [] };
export function validateSettings(value: unknown): Settings {
  if (!value || typeof value !== "object")
    throw Error("Configuração inválida.");
  const v = value as Settings;
  if (
    typeof v.enabled !== "boolean" ||
    !Array.isArray(v.rules) ||
    v.rules.length > 30
  )
    throw Error("Use até 30 regras.");
  const ids = new Set<string>();
  for (const r of v.rules) {
    if (
      !r ||
      typeof r.id !== "string" ||
      !/^[a-zA-Z0-9_-]{1,80}$/.test(r.id) ||
      ids.has(r.id) ||
      typeof r.name !== "string" ||
      !r.name.trim() ||
      r.name.length > 100 ||
      !["comment", "direct"].includes(r.channel) ||
      typeof r.keywords !== "string" ||
      !r.keywords.trim() ||
      r.keywords.length > 500 ||
      typeof r.reply !== "string" ||
      !r.reply.trim() ||
      r.reply.length > 900 ||
      typeof r.enabled !== "boolean"
    )
      throw Error(
        "Confira nome, palavras-chave e resposta (até 900 caracteres).",
      );
    ids.add(r.id);
  }
  return {
    enabled: v.enabled,
    rules: v.rules.map((r) => ({
      ...r,
      name: r.name.trim(),
      keywords: r.keywords.trim(),
      reply: r.reply.trim(),
    })),
  };
}
const normalize = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
export function handoff(text: string) {
  return /(^| )(humano|atendente|pessoa|parar|cancelar)( |$)/.test(
    normalize(text),
  );
}
export function chooseRule(
  settings: Settings,
  channel: Rule["channel"],
  text: string,
) {
  if (channel === "direct" && handoff(text)) return undefined;
  const hay = " " + normalize(text) + " ";
  return settings.rules.find(
    (r) =>
      r.enabled &&
      r.channel === channel &&
      r.keywords
        .split(",")
        .some((k) => normalize(k) && hay.includes(" " + normalize(k) + " ")),
  );
}
export type Event = {
  id: string;
  accountId: string;
  senderId: string;
  channel: Rule["channel"];
  text: string;
  timestamp: number;
  targetId: string;
};
export function eventsFromWebhook(
  payload: unknown,
  accountId: string,
): Event[] {
  if (!payload || typeof payload !== "object") return [];
  const p = payload as { object?: string; entry?: unknown[] };
  if (p.object !== "instagram" || !Array.isArray(p.entry)) return [];
  const out: Event[] = [];
  const timestamp = (v: unknown) =>
    typeof v === "number" ? (v < 1e12 ? v * 1000 : v) : 0;
  for (const raw of p.entry) {
    if (!raw || typeof raw !== "object") continue;
    const e = raw as {
      id?: string;
      time?: number;
      messaging?: Array<{
        sender?: { id: string };
        recipient?: { id: string };
        timestamp?: number;
        message?: {
          mid?: string;
          text?: string;
          is_echo?: boolean;
          is_deleted?: boolean;
        };
      }>;
      changes?: Array<{
        field?: string;
        value?: {
          id?: string;
          text?: string;
          from?: { id?: string };
          parent_id?: string;
        };
      }>;
    };
    if (String(e.id) !== accountId) continue;
    for (const m of Array.isArray(e.messaging) ? e.messaging : []) {
      if (!m || typeof m !== "object") continue;
      const msg = m.message,
        sender = m.sender?.id;
      if (
        !msg?.mid ||
        typeof msg.text !== "string" ||
        msg.is_echo ||
        msg.is_deleted ||
        !sender ||
        sender === accountId ||
        m.recipient?.id !== accountId
      )
        continue;
      out.push({
        id: "direct:" + msg.mid,
        accountId,
        senderId: sender,
        channel: "direct",
        text: msg.text,
        timestamp: timestamp(m.timestamp),
        targetId: sender,
      });
    }
    for (const c of Array.isArray(e.changes) ? e.changes : []) {
      if (!c || typeof c !== "object") continue;
      const v = c.value;
      if (
        c.field !== "comments" ||
        !v?.id ||
        typeof v.text !== "string" ||
        !v.from?.id ||
        v.from.id === accountId ||
        v.parent_id
      )
        continue;
      out.push({
        id: "comment:" + v.id,
        accountId,
        senderId: v.from.id,
        channel: "comment",
        text: v.text,
        timestamp: timestamp(e.time),
        targetId: v.id,
      });
    }
  }
  return out.slice(0, 100);
}
