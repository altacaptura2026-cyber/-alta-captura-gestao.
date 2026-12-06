// Prospecção ativa: sequência de 4 toques, qualificação em 4 perguntas, metas da semana.
// Ideia trazida do CRM de prospecção antigo, agora dentro da gestão e para qualquer nicho.
import type { Client, Data, Lead, LeadStage } from "./model";

export const LEAD_STAGES: { key: LeadStage; label: string }[] = [
  { key: "novo", label: "Novo" },
  { key: "abordado", label: "Abordado" },
  { key: "respondeu", label: "Respondeu" },
  { key: "qualificado", label: "Qualificado" },
  { key: "reuniao", label: "Reunião" },
  { key: "proposta", label: "Proposta" },
  { key: "fechado", label: "Fechado" },
  { key: "perdido", label: "Perdido" },
];
export const leadStageLabel = (s: LeadStage) => LEAD_STAGES.find((x) => x.key === s)?.label || s;
/** Dias depois do 1º toque em que cada toque deve sair. */
export const TOUCH_OFFSETS = [0, 2, 5, 9];
export const WEEKLY_GOALS = { touches: 100, replies: 15, meetings: 5 };
export const QUALIFIERS = [
  { key: "pain", label: "Tem dor clara" },
  { key: "decisionMaker", label: "Fala com quem decide" },
  { key: "budget", label: "Tem verba" },
  { key: "soon", label: "Quer começar em 30 dias" },
] as const;

const addDays = (date: string, days: number) => new Date(Date.parse(date + "T12:00:00Z") + days * 864e5).toISOString().slice(0, 10);
export const isQualified = (l: Lead) => Boolean(l.pain && l.decisionMaker && l.budget && l.soon);
/** A sequência só roda enquanto o lead não respondeu nem foi encerrado. */
export const inSequence = (l: Lead) => !l.archived && (l.stage === "novo" || l.stage === "abordado");

/** Próximo toque devido: número (1–4) e data. null = sequência terminou ou não se aplica. */
export function nextTouch(l: Lead, today: string): { n: number; date: string } | null {
  if (!inSequence(l)) return null;
  const sent = l.touches || [];
  if (sent.length >= 4) return null;
  const n = sent.length + 1;
  const date = n === 1 ? l.createdAt || today : addDays(sent[0], TOUCH_OFFSETS[n - 1]);
  return { n, date };
}
/** Fila do dia: leads com toque vencido ou de hoje, o mais atrasado primeiro. */
export function touchQueue(data: Data, today: string) {
  return data.leads
    .map((lead) => ({ lead, touch: nextTouch(lead, today) }))
    .filter((x): x is { lead: Lead; touch: { n: number; date: string } } => Boolean(x.touch && x.touch.date <= today))
    .sort((a, b) => b.touch.n - a.touch.n || a.touch.date.localeCompare(b.touch.date));
}
export function recordTouch(l: Lead, today: string): Lead {
  const touches = [...(l.touches || []), today].slice(0, 4);
  return { ...l, touches, stage: l.stage === "novo" ? "abordado" : l.stage };
}
export function markReplied(l: Lead, today: string): Lead {
  return { ...l, stage: "respondeu", repliedAt: l.repliedAt || today };
}

const firstName = (l: Lead) => (l.contact || "").trim().split(/\s+/)[0] || "";
/** Mensagens padrão (o texto abre no WhatsApp/Instagram para você ajustar antes de enviar). */
export function touchMessage(n: number, l: Lead) {
  const hi = firstName(l) ? "Oi, " + firstName(l) + "!" : "Oi, tudo bem?";
  const points = l.audit?.trim() || "[ponto 1] e [ponto 2]";
  const niche = l.niche?.trim() || "empresas como a sua";
  return [
    `${hi} Vi o perfil da ${l.company} e notei ${l.audit?.trim() ? "alguns pontos que dá para melhorar no digital" : "[ponto de melhoria]"}. A Alta Captura cuida da presença digital de ${niche} aqui em Natal. Posso te mandar uma análise rápida e gratuita?`,
    `${firstName(l) || "Oi"}, separei 2 pontos no digital da ${l.company} que podem estar custando clientes: ${points}. Quer que eu te mostre a análise?`,
    `Faz sentido uma conversa de 20 minutos? Tenho [dia e hora] ou [dia e hora].`,
    `Vou encerrar por aqui para não incomodar. Se quiser a análise depois, é só me chamar. Abraço!`,
  ][n - 1];
}

const weekStart = (today: string) => {
  const d = new Date(today + "T12:00:00Z");
  const back = (d.getUTCDay() + 6) % 7; // segunda-feira
  return addDays(today, -back);
};
/** Números da semana (segunda a hoje): abordados (1º toque), respostas e reuniões marcadas. */
export function weekStats(data: Data, today: string) {
  const start = weekStart(today);
  const inWeek = (d?: string) => Boolean(d && d.slice(0, 10) >= start && d.slice(0, 10) <= today);
  const leads = data.leads.filter((l) => !l.archived);
  return {
    start,
    touches: leads.reduce((n, l) => n + (l.touches || []).filter(inWeek).length, 0),
    firstTouches: leads.filter((l) => inWeek(l.touches?.[0])).length,
    replies: leads.filter((l) => inWeek(l.repliedAt)).length,
    meetings: leads.filter((l) => inWeek(l.meetingAt)).length,
    closed: leads.filter((l) => l.stage === "fechado" && inWeek(l.closedAt)).length,
  };
}
/** Lead fechado vira cliente (mesma empresa, contato e telefone). */
export function leadToClient(l: Lead, today: string, id: string): { client: Client; lead: Lead } {
  const notes = [l.niche ? "Nicho: " + l.niche : "", l.instagram ? "Instagram: " + l.instagram : "", l.contact ? "Contato: " + l.contact : "", l.notes || ""].filter(Boolean).join("\n");
  const client: Client = { id, name: l.company, phone: l.phone, startDate: today, active: true, ...(notes ? { notes } : {}) };
  return { client, lead: { ...l, stage: "fechado", closedAt: l.closedAt || today, clientId: id } };
}
export function instagramUrl(handle?: string) {
  const h = String(handle || "").trim().replace(/^(https?:\/\/)?(www\.)?instagram\.com\//i, "").replace(/^@/, "").split(/[/?]/)[0];
  return h ? "https://instagram.com/" + h : "";
}
