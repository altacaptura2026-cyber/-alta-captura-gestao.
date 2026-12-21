// Missões do dia: tudo que precisa de ação hoje, numa lista só, em ordem de prioridade.
// Calculado a partir dos dados reais; some sozinho quando a ação é feita.
import { scheduled, shiftMonth, remaining, money, dateLabel, type Data, type ScheduledEntry, type Task, type Client } from "./model";
import { plannedInMonth, workDate } from "./content";
import { dayQueue, stepLabel } from "./prospecting";

export type MissionKind =
  | "charge" // cobrar atrasado
  | "client-changes" // cliente pediu ajuste
  | "post-today" // postar hoje
  | "late-task" // tarefa/conteúdo atrasado
  | "pay" // conta a pagar vencida ou vencendo hoje
  | "send-approval" // conteúdo em aprovação sem resposta do cliente
  | "today-task" // tarefa de hoje
  | "receive-today" // recebimento que vence hoje
  | "plan-client" // cliente com menos conteúdo planejado que o combinado
  | "assign" // conteúdo da semana sem responsável
  | "meeting" // reunião de prospecção hoje
  | "prospect"; // fila de abordagens do dia (agrupada)
export type Mission = {
  id: string;
  kind: MissionKind;
  title: string;
  detail: string;
  urgent: boolean;
  entry?: ScheduledEntry;
  task?: Task;
  client?: Client;
};
const ORDER: MissionKind[] = ["charge", "client-changes", "post-today", "meeting", "late-task", "pay", "send-approval", "today-task", "receive-today", "prospect", "plan-client", "assign"];

export function dailyMissions(data: Data, now: string): Mission[] {
  const out: Mission[] = [];
  const month = now.slice(0, 7);
  const clientOf = (id?: string) => data.clients.find((c) => c.id === id);
  // Dinheiro: atrasados dos últimos 3 meses + o que vence hoje.
  const seen = new Map<string, ScheduledEntry>();
  for (let i = -2; i <= 0; i++) {
    const m = shiftMonth(month, i);
    for (const e of scheduled(data, m)) if (!e.paidDate && e.dueDate.startsWith(m) && e.dueDate <= now) seen.set(e.id, e);
  }
  for (const e of seen.values()) {
    const client = clientOf(e.clientId);
    const value = money(remaining(e));
    if (e.type === "income")
      out.push(
        e.dueDate < now
          ? { id: "charge:" + e.id, kind: "charge", urgent: true, entry: e, client, title: "Cobrar " + (client?.name || e.title), detail: value + " em aberto desde " + dateLabel(e.dueDate) }
          : { id: "receive:" + e.id, kind: "receive-today", urgent: false, entry: e, client, title: "Recebe hoje: " + (client?.name || e.title), detail: value + " · confirme quando cair" },
      );
    else out.push({ id: "pay:" + e.id, kind: "pay", urgent: e.dueDate < now, entry: e, title: "Pagar " + e.title, detail: value + (e.dueDate < now ? " · venceu em " + dateLabel(e.dueDate) : " · vence hoje") });
  }
  // Trabalho.
  const in7 = new Date(Date.parse(now + "T12:00:00Z") + 7 * 864e5).toISOString().slice(0, 10);
  for (const t of data.tasks) {
    if (t.archived) continue;
    const client = clientOf(t.clientId);
    const date = workDate(t);
    const last = t.approvals?.[t.approvals.length - 1];
    const open = t.kind === "content" ? t.stage !== "postado" : t.status !== "done";
    if (!open) continue;
    const label = (t.kind === "content" ? (t.format || "Conteúdo") + " · " : "") + t.title;
    if (t.kind === "content" && last?.decision === "changes" && t.stage !== "agendado") {
      out.push({ id: "changes:" + t.id, kind: "client-changes", urgent: true, task: t, client, title: "Ajustar " + label, detail: (client?.name ? client.name + " pediu" : "Cliente pediu") + (last.comment ? ": “" + last.comment + "”" : " ajuste") });
      continue;
    }
    if (t.kind === "content" && t.postDate === now) {
      out.push({ id: "post:" + t.id, kind: "post-today", urgent: true, task: t, client, title: "Postar hoje: " + label, detail: (client?.name || "Interno") + (last?.decision === "approved" ? " · aprovado pelo cliente" : t.stage === "agendado" ? " · agendado" : " · etapa: " + (t.stage || "ideia")) });
      continue;
    }
    if (date && date < now) {
      out.push({ id: "late:" + t.id, kind: "late-task", urgent: true, task: t, client, title: "Atrasado: " + label, detail: (client?.name || "Interno") + " · era para " + dateLabel(date) });
      continue;
    }
    if (t.kind === "content" && t.stage === "aprovacao") {
      if (!last || last.decision !== "approved")
        out.push({ id: "approval:" + t.id, kind: "send-approval", urgent: false, task: t, client, title: "Mandar para aprovação: " + label, detail: (client?.name || "") + " · gere o link e envie no WhatsApp" });
      continue;
    }
    if (date === now) {
      out.push({ id: "today:" + t.id, kind: "today-task", urgent: false, task: t, client, title: "Fazer hoje: " + label, detail: (client?.name || "Interno") + (t.assigneeId ? " · " + (data.team.find((p) => p.id === t.assigneeId)?.name || "") : "") });
      continue;
    }
    if (t.kind === "content" && date && date <= in7 && !t.assigneeId)
      out.push({ id: "assign:" + t.id, kind: "assign", urgent: false, task: t, client, title: "Definir responsável: " + label, detail: (client?.name || "") + " · posta em " + dateLabel(date) });
  }
  // Prospecção: reuniões de hoje e a fila de abordagens (uma missão só, para não lotar a lista).
  for (const l of data.leads || [])
    if (!l.archived && l.meetingAt?.slice(0, 10) === now && l.stage === "reuniao")
      out.push({ id: "meeting:" + l.id, kind: "meeting", urgent: true, title: "Reunião hoje: " + l.company, detail: (l.meetingAt.length > 10 ? "às " + l.meetingAt.slice(11, 16) + " · " : "") + "revise a observação do lead antes" });
  const queue = dayQueue(data, now);
  const line = [...queue.returns, ...queue.fresh];
  if (line.length)
    out.push({ id: "prospect:" + now, kind: "prospect", urgent: false, title: "Prospecção: " + line.length + (line.length === 1 ? " contato" : " contatos") + " para hoje", detail: line.slice(0, 3).map((q) => q.lead.company + " (" + (q.action.step === "contato" ? "contato marcado" : stepLabel(q.action.step).replace("Enviar abertura", "abertura").toLowerCase()) + ")").join(", ") + (line.length > 3 ? " e mais " + (line.length - 3) : "") });
  // Organização: clientes com menos conteúdo planejado no mês do que o combinado.
  for (const c of data.clients) {
    if (c.archived || c.active === false || !c.monthlyDeliverables) continue;
    const planned = plannedInMonth(data, c.id, month);
    if (planned < c.monthlyDeliverables)
      out.push({ id: "plan:" + c.id + ":" + month, kind: "plan-client", urgent: false, client: c, title: "Planejar conteúdos de " + c.name, detail: planned + " de " + c.monthlyDeliverables + " combinados no calendário deste mês" });
  }
  return out.sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || (a.entry?.dueDate || workDate(a.task || ({} as Task)) || "").localeCompare(b.entry?.dueDate || workDate(b.task || ({} as Task)) || ""));
}
