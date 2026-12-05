import {
  validateSettings as validateBase,
  type Settings,
  type Event,
} from "../instagram/rules";
export {
  emptySettings,
  chooseRule,
  handoff,
  type Rule,
  type Settings,
  type Event,
} from "../instagram/rules";
export function validateSettings(value: unknown): Settings {
  const settings = validateBase(value);
  if (settings.rules.some((r) => r.channel !== "direct"))
    throw Error(
      "As regras do WhatsApp respondem somente a mensagens recebidas.",
    );
  return settings;
}
export function eventsFromWebhook(payload: unknown, phoneId: string): Event[] {
  if (!payload || typeof payload !== "object") return [];
  const p = payload as { object?: string; entry?: unknown[] };
  if (p.object !== "whatsapp_business_account" || !Array.isArray(p.entry))
    return [];
  const events: Event[] = [];
  for (const raw of p.entry) {
    if (!raw || typeof raw !== "object") continue;
    const entry = raw as { changes?: unknown[] };
    for (const item of Array.isArray(entry.changes) ? entry.changes : []) {
      if (!item || typeof item !== "object") continue;
      const change = item as {
        field?: string;
        value?: {
          metadata?: { phone_number_id?: string };
          messages?: unknown[];
        };
      };
      const value = change.value;
      if (
        change.field !== "messages" ||
        value?.metadata?.phone_number_id !== phoneId
      )
        continue;
      for (const rawMessage of Array.isArray(value.messages)
        ? value.messages
        : []) {
        if (!rawMessage || typeof rawMessage !== "object") continue;
        const m = rawMessage as {
          id?: string;
          from?: string;
          timestamp?: string;
          type?: string;
          text?: { body?: string };
        };
        if (
          m.type !== "text" ||
          typeof m.id !== "string" ||
          typeof m.from !== "string" ||
          !/^\d{5,20}$/.test(m.from) ||
          typeof m.text?.body !== "string" ||
          typeof m.timestamp !== "string" ||
          !/^\d+$/.test(m.timestamp)
        )
          continue;
        const timestamp = Number(m.timestamp) * 1000;
        if (!Number.isSafeInteger(timestamp) || timestamp <= 0) continue;
        events.push({
          id: "whatsapp:" + m.id,
          accountId: phoneId,
          senderId: m.from,
          targetId: m.from,
          channel: "direct",
          text: m.text.body,
          timestamp,
        });
      }
    }
  }
  return events.slice(0, 100);
}
