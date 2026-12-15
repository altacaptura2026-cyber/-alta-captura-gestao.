// Clientes como "stories" na Hoje: anel dourado quando há algo pendente com o cliente.
import { workDate } from "./content";
import { scheduled, shiftMonth, type Client, type Data } from "./model";

export type ClientStory = { client: Client; reasons: string[] };

/** Clientes ativos, com os motivos de atenção (vazio = anel apagado). Pendentes primeiro. */
export function clientStories(data: Data, now: string): ClientStory[] {
  const month = now.slice(0, 7);
  const lateMoney = new Set<string>();
  for (let i = -2; i <= 0; i++) {
    const m = shiftMonth(month, i);
    for (const e of scheduled(data, m))
      if (e.type === "income" && e.clientId && !e.paidDate && !e.archived && e.dueDate.startsWith(m) && e.dueDate < now)
        lateMoney.add(e.clientId);
  }
  return data.clients
    .filter((c) => !c.archived && c.active !== false)
    .map((client) => {
      const reasons: string[] = [];
      if (lateMoney.has(client.id)) reasons.push("Pagamento atrasado");
      const contents = data.tasks.filter((t) => !t.archived && t.kind === "content" && t.clientId === client.id);
      const open = contents.filter((t) => t.stage !== "postado");
      if (open.some((t) => (workDate(t) || "9999") < now)) reasons.push("Conteúdo atrasado");
      if (open.some((t) => workDate(t) === now)) reasons.push("Post hoje");
      if (open.some((t) => t.approvals?.length && t.approvals[t.approvals.length - 1].decision === "changes"))
        reasons.push("Pediu ajuste");
      return { client, reasons };
    })
    .sort((a, b) => (b.reasons.length ? 1 : 0) - (a.reasons.length ? 1 : 0) || a.client.name.localeCompare(b.client.name, "pt-BR"));
}

/** Iniciais para o círculo (até 2 letras). */
export function storyInitials(name: string) {
  const words = name.replace(/[^\p{L}\p{N} ]/gu, " ").split(/\s+/).filter(Boolean);
  return ((words[0]?.[0] || "") + (words.length > 1 ? words[1][0] : words[0]?.[1] || "")).toUpperCase();
}

/** Nome curto para baixo do círculo. */
export function storyLabel(name: string) {
  return name.split(/[\s-]+/).filter(Boolean)[0] || name;
}
