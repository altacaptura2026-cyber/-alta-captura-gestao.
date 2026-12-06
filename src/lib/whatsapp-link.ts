// Links de WhatsApp (wa.me) montados no aparelho: nada é enviado sozinho, a pessoa revisa e envia.
import { dateLabel, money, monthLabel, remaining, type Client, type Data, type Entry } from "./model";
import { stageLabel, workDate } from "./content";

/** Normaliza telefone brasileiro: só dígitos; 10 ou 11 dígitos ganham o 55. Sem número válido = "". */
export function phoneForWhatsapp(phone?: string) {
  const digits = String(phone || "").replace(/\D/g, "");
  // Telefones com vários números ("... // ..."): usa o primeiro.
  const first = String(phone || "").split(/\/\/|,|;| ou /i)[0].replace(/\D/g, "") || digits;
  const d = first.length >= 10 ? first : digits;
  if (d.length === 10 || d.length === 11) return "55" + d;
  if ((d.length === 12 || d.length === 13) && d.startsWith("55")) return d;
  return "";
}
export function whatsappUrl(phone: string | undefined, text: string) {
  const number = phoneForWhatsapp(phone);
  return "https://wa.me/" + number + "?text=" + encodeURIComponent(text);
}
const firstName = (client?: Client) => (client?.name || "").split(/ - | – |,/)[0].trim();

/** Mensagem de cobrança educada, com valor que falta e vencimento. */
export function chargeMessage(entry: Entry, client?: Client, today = new Date().toISOString().slice(0, 10)) {
  const late = entry.dueDate < today;
  const value = money(remaining(entry));
  const who = firstName(client);
  return (
    "Olá" + (who ? ", " + who : "") + "! Tudo bem? " +
    (late
      ? "Passando para lembrar do pagamento de " + value + " referente a \"" + entry.title.replace(/^Mensalidade · .*/, "mensalidade") + "\", que venceu em " + dateLabel(entry.dueDate) + "."
      : "Lembrete do pagamento de " + value + " referente a \"" + entry.title.replace(/^Mensalidade · .*/, "mensalidade") + "\", com vencimento em " + dateLabel(entry.dueDate) + ".") +
    " Se já pagou, me avisa que eu dou baixa por aqui. Obrigado!"
  );
}

/** Resumo do mês para o cliente: o que foi postado e o que está programado. Sem valores. */
export function monthReportMessage(data: Data, client: Client, month: string) {
  const items = data.tasks.filter((t) => !t.archived && t.kind === "content" && t.clientId === client.id && (workDate(t) || "").startsWith(month));
  const posted = items.filter((t) => t.stage === "postado");
  const next = items.filter((t) => t.stage !== "postado").sort((a, b) => (workDate(a) || "").localeCompare(workDate(b) || ""));
  const who = firstName(client);
  const lines = ["Olá" + (who ? ", " + who : "") + "! Segue o resumo de " + monthLabel(month) + ":", ""];
  lines.push("✅ Publicados: " + posted.length + (client.monthlyDeliverables ? " de " + client.monthlyDeliverables + " combinados" : ""));
  for (const t of posted) lines.push("• " + (t.format ? t.format + " — " : "") + t.title + (workDate(t) ? " (" + dateLabel(workDate(t)!) + ")" : ""));
  if (next.length) {
    lines.push("", "🗓️ Em produção / programados: " + next.length);
    for (const t of next) lines.push("• " + (t.format ? t.format + " — " : "") + t.title + " · " + stageLabel(t.stage) + (workDate(t) ? " · " + dateLabel(workDate(t)!) : ""));
  }
  lines.push("", "Qualquer ajuste, é só falar. Obrigado pela parceria!");
  return lines.join("\n");
}
