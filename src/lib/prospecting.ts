// Prospecção ativa pelo WhatsApp: fila do dia, sequência (abertura → retorno 1 → retorno 2),
// mensagens prontas por passo e números por nicho. Nada é enviado sozinho: cada envio é um
// clique que abre o wa.me com o texto pronto.
import type { Client, Data, Lead, LeadStage, LeadStep } from "./model";
import { phoneForWhatsapp } from "./whatsapp-link";
import { DEFAULT_OPENINGS } from "./prospecting-defaults";

export const LEAD_STAGES: { key: LeadStage; label: string }[] = [
  { key: "novo", label: "Novo" },
  { key: "abordado", label: "Abordado" },
  { key: "respondeu", label: "Respondeu" },
  { key: "reuniao", label: "Reunião marcada" },
  { key: "proposta", label: "Proposta enviada" },
  { key: "fechado", label: "Fechou" },
  { key: "sem_interesse", label: "Sem interesse" },
];
export const leadStageLabel = (s: LeadStage) => LEAD_STAGES.find((x) => x.key === s)?.label || s;

export const LEAD_STEPS: { key: LeadStep; label: string; hint: string }[] = [
  { key: "abertura", label: "Enviar abertura", hint: "Primeira mensagem" },
  { key: "retorno1", label: "Retorno 1", hint: "3 dias sem resposta" },
  { key: "retorno2", label: "Retorno 2", hint: "7 dias sem resposta" },
  { key: "portfolio", label: "Enviar portfólio", hint: "Quando pedir para ver trabalhos" },
  { key: "reuniao", label: "Marcar reunião", hint: "Propor dia e hora" },
  { key: "proposta", label: "Enviar proposta", hint: "Depois da reunião" },
];
export const stepLabel = (s: LeadStep | "resposta" | "mensagem" | "contato") =>
  s === "resposta" ? "Resposta do lead" : s === "mensagem" ? "Mensagem enviada" : s === "contato" ? "Contato" : (LEAD_STEPS.find((x) => x.key === s)?.label || s);

/** Dias depois da abertura em que cada retorno vence, e dias depois do Retorno 2 para encerrar. */
export const RETURN_1_DAYS = 3;
export const RETURN_2_DAYS = 7;
export const GIVE_UP_DAYS = 3;
/** Limite de leads novos abordados por dia. */
export const DAILY_NEW_LIMIT = 15;

const day = (stamp?: string) => (stamp || "").slice(0, 10);
export const addDays = (date: string, days: number) => new Date(Date.parse(day(date) + "T12:00:00Z") + days * 864e5).toISOString().slice(0, 10);

/** Chave do WhatsApp para comparar duplicados: só dígitos, sem o 55. "" = sem número válido. */
export function phoneKey(phone?: string) {
  const n = phoneForWhatsapp(phone);
  return n ? n.slice(2) : "";
}
/** Outro lead com o mesmo WhatsApp (arquivado também conta). */
export function duplicatePhone(leads: Lead[], phone: string | undefined, ignoreId?: string) {
  const key = phoneKey(phone);
  return key ? leads.find((l) => l.id !== ignoreId && phoneKey(l.phone) === key) : undefined;
}

/** Depois do Retorno 2 sem resposta por GIVE_UP_DAYS, o lead encerra como "Sem interesse". */
export const gaveUp = (l: Lead, today: string) => l.stage === "abordado" && Boolean(l.r2At) && today >= addDays(l.r2At!, GIVE_UP_DAYS);
/** Leads que precisam virar "Sem interesse" hoje (a tela grava quando o dono abre a Prospecção). */
export function expiredLeads(data: Data, today: string): Lead[] {
  return data.leads.filter((l) => !l.archived && gaveUp(l, today)).map((l) => ({ ...l, stage: "sem_interesse", lostReason: l.lostReason || "Sem resposta depois do Retorno 2", nextContact: undefined }));
}

export type NextAction = { step: LeadStep | "contato"; date: string };
/** O que falta fazer com o lead e quando. null = nada na fila (encerrado, fechado ou aguardando). */
export function nextAction(l: Lead, today: string): NextAction | null {
  if (l.archived || gaveUp(l, today)) return null;
  if (l.stage === "novo") return { step: "abertura", date: day(l.createdAt) || today };
  if (l.stage === "abordado") {
    const start = l.approachedAt || l.createdAt || today;
    if (!l.r1At) return { step: "retorno1", date: addDays(start, RETURN_1_DAYS) };
    if (!l.r2At) return { step: "retorno2", date: addDays(start, RETURN_2_DAYS) };
    return null;
  }
  if ((l.stage === "respondeu" || l.stage === "reuniao" || l.stage === "proposta") && l.nextContact) return { step: "contato", date: l.nextContact };
  return null;
}
/** Data do próximo contato para a tabela (calculada na sequência, manual depois dela). */
export const nextContactDate = (l: Lead, today: string) => nextAction(l, today)?.date || "";

export type QueueItem = { lead: Lead; action: NextAction };
/** Fila do dia: retornos e contatos vencidos (o mais atrasado primeiro) e os novos até o limite diário. */
export function dayQueue(data: Data, today: string) {
  const all = data.leads.map((lead) => ({ lead, action: nextAction(lead, today) })).filter((x): x is QueueItem => Boolean(x.action && x.action.date <= today));
  const returns = all.filter((x) => x.action.step !== "abertura").sort((a, b) => a.action.date.localeCompare(b.action.date) || a.lead.company.localeCompare(b.lead.company, "pt-BR"));
  const approachedToday = data.leads.filter((l) => day(l.approachedAt) === today).length;
  const room = Math.max(0, DAILY_NEW_LIMIT - approachedToday);
  const waiting = all.filter((x) => x.action.step === "abertura").sort((a, b) => a.action.date.localeCompare(b.action.date));
  const fresh = waiting.slice(0, room);
  const sentToday = data.leads.filter((l) => [l.approachedAt, l.r1At, l.r2At].some((s) => day(s) === today)).length;
  return {
    returns,
    fresh,
    approachedToday,
    /** Novos que ficaram para amanhã por causa do limite. */
    held: waiting.length - fresh.length,
    /** Terminou a fila de hoje (e fez alguma coisa nela). */
    done: !returns.length && !fresh.length && (sentToday > 0 || waiting.length > 0),
    total: returns.length + fresh.length,
  };
}

/** Registra o envio de um passo: status, data e hora, e histórico. */
export function recordStep(l: Lead, step: LeadStep, at: string, text?: string, opening?: { id: string; title: string }): Lead {
  const next: Lead = { ...l, log: [...(l.log || []), { at, step, ...(text ? { text: text.slice(0, 4000) } : {}) }].slice(-200) };
  if (step === "abertura") {
    // A primeira abertura enviada é a que conta no ranking de aberturas.
    if (opening && !next.openingId) {
      next.openingId = opening.id;
      next.openingTitle = opening.title.slice(0, 80);
    }
    if (next.stage === "novo") next.stage = "abordado";
    next.approachedAt = next.approachedAt || at;
  } else if (step === "retorno1") next.r1At = next.r1At || at;
  else if (step === "retorno2") {
    next.r1At = next.r1At || at;
    next.r2At = next.r2At || at;
  } else if (step === "proposta") {
    if (next.stage !== "fechado") next.stage = "proposta";
  }
  return next;
}
/** Troca manual de status, carimbando as datas usadas nos números. */
export function setStage(l: Lead, stage: LeadStage, at: string): Lead {
  const next: Lead = { ...l, stage };
  if (stage !== "novo" && !next.approachedAt) next.approachedAt = at;
  if (["respondeu", "reuniao", "proposta", "fechado"].includes(stage) && !next.repliedAt) next.repliedAt = at;
  if (["reuniao", "proposta", "fechado"].includes(stage) && !next.meetingAt) next.meetingAt = at.slice(0, 16);
  if (stage === "fechado" && !next.closedAt) next.closedAt = day(at);
  if (stage === "sem_interesse" || stage === "fechado") next.nextContact = undefined;
  return next;
}
/** Guarda o que o lead respondeu (colado pelo dono) e marca "Respondeu". */
export function recordReply(l: Lead, text: string, at: string): Lead {
  const base = l.stage === "novo" || l.stage === "abordado" || l.stage === "sem_interesse" ? setStage(l, "respondeu", at) : { ...l, repliedAt: l.repliedAt || at };
  return { ...base, log: [...(base.log || []), { at, step: "resposta" as const, text: text.slice(0, 4000) }].slice(-200) };
}

/** Mensagem avulsa enviada pelo WhatsApp (resposta sugerida pela IA ou texto livre). */
export function recordMessage(l: Lead, text: string, at: string): Lead {
  return { ...l, log: [...(l.log || []), { at, step: "mensagem" as const, text: text.slice(0, 4000) }].slice(-200) };
}

/** Abertura da biblioteca: título para escolher e texto com {nome}. */
export type Opening = { id: string; title: string; text: string };
export const MAX_OPENINGS = 30;
/** Sem biblioteca gravada, valem as aberturas do padrão inicial (a primeira é a principal). */
export function openingsOrDefault(openings: Opening[] | undefined): Opening[] {
  return openings?.length ? openings : DEFAULT_OPENINGS;
}

export type Templates = Record<LeadStep, string>;
/** Textos padrão. {nome} (ou {negocio}), {nicho}, {bairro} e {observacao} são trocados pelos dados do contato. */
export function defaultTemplates(agency = "Alta Captura"): Templates {
  return {
    abertura: `Oi, tudo bem? Aqui é da ${agency}. Vi o perfil da {negocio} e reparei em uma coisa: {observacao}. Posso te mandar uma ideia rápida de como melhorar isso?`,
    retorno1: "Oi, {nome}, tudo bem? Só para não deixar no ar: consigo passar aí quinze minutos ainda esta semana. Se não for o momento, pode me dizer sem problema.",
    retorno2: "Oi! Última mensagem para não te incomodar. Se quiser a ideia que separei para a {negocio}, é só me responder por aqui.",
    portfolio: "Segue nosso portfólio com trabalhos recentes: [link do portfólio]",
    reuniao: "Que tal uma conversa rápida de 20 minutos? Tenho [dia e hora] ou [dia e hora]. Qual fica melhor para você?",
    proposta: "Segue a proposta para a {negocio}: [link ou valor]. Qualquer dúvida, me chama.",
  };
}
/** Troca as variáveis pelos dados do lead. Sem observação, a frase que depende dela sai inteira. */
export function fillTemplate(template: string, l: Lead) {
  let t = template;
  if (!l.observation?.trim()) t = t.replace(/[^.!?\n]*\{observacao\}[^.!?\n]*[.!?]?\s*/g, "");
  return t
    .replace(/\{(negocio|nome)\}/gi, l.company.trim())
    .replace(/\{nicho\}/g, l.niche?.trim() || "seu segmento")
    .replace(/\{bairro\}/g, l.district?.trim() || "sua região")
    .replace(/\{observacao\}/g, (l.observation || "").trim().replace(/[.!?]+$/, ""))
    .replace(/[ \t]+/g, " ")
    .trim();
}
/** Texto do passo para este lead: o que foi ajustado no lead, senão o padrão preenchido. */
export function messageFor(step: LeadStep, l: Lead, templates: Templates) {
  if (step === "abertura" && l.opening?.trim()) return l.opening.trim();
  const own = l.messages?.[step]?.trim();
  return own || fillTemplate(templates[step] || defaultTemplates()[step], l);
}
/** Trechos entre colchetes ainda precisam ser trocados antes de enviar. */
export const hasPlaceholder = (text: string) => /\[[^\]]+\]/.test(text);

const weekStart = (today: string) => {
  const d = new Date(today + "T12:00:00Z");
  return addDays(today, -((d.getUTCDay() + 6) % 7)); // segunda-feira
};
const reached = {
  approached: (l: Lead) => Boolean(l.approachedAt) || l.stage !== "novo",
  replied: (l: Lead) => Boolean(l.repliedAt) || ["respondeu", "reuniao", "proposta", "fechado"].includes(l.stage),
  meeting: (l: Lead) => ["reuniao", "proposta", "fechado"].includes(l.stage),
  closed: (l: Lead) => l.stage === "fechado",
};
const rate = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : 0);
/** Números do topo e a quebra por nicho (para ver onde responde mais). */
export function prospectStats(data: Data, today: string) {
  const start = weekStart(today);
  const leads = data.leads.filter((l) => !l.archived);
  const approached = leads.filter(reached.approached);
  const replied = approached.filter(reached.replied);
  const niches = new Map<string, { niche: string; approached: number; replied: number; meetings: number; closed: number }>();
  for (const l of approached) {
    const niche = l.niche?.trim() || "Sem nicho";
    const key = niche.toLocaleLowerCase("pt-BR");
    const row = niches.get(key) || { niche, approached: 0, replied: 0, meetings: 0, closed: 0 };
    row.approached++;
    if (reached.replied(l)) row.replied++;
    if (reached.meeting(l)) row.meetings++;
    if (reached.closed(l)) row.closed++;
    niches.set(key, row);
  }
  // Quais aberturas respondem mais (só contatos abordados com uma abertura da biblioteca).
  const openings = new Map<string, { id: string; title: string; sent: number; replied: number }>();
  for (const l of approached) {
    if (!l.openingId) continue;
    const row = openings.get(l.openingId) || { id: l.openingId, title: l.openingTitle || "Abertura", sent: 0, replied: 0 };
    row.sent++;
    if (reached.replied(l)) row.replied++;
    openings.set(l.openingId, row);
  }
  return {
    start,
    /** Responderam nesta semana (pela data da resposta). */
    repliedWeek: leads.filter((l) => day(l.repliedAt) >= start && day(l.repliedAt) <= today).length,
    byOpening: [...openings.values()]
      .map((o) => ({ ...o, replyRate: rate(o.replied, o.sent) }))
      .sort((a, b) => b.replyRate - a.replyRate || b.sent - a.sent || a.title.localeCompare(b.title, "pt-BR")),
    approachedWeek: leads.filter((l) => day(l.approachedAt) >= start && day(l.approachedAt) <= today).length,
    approached: approached.length,
    replied: replied.length,
    replyRate: rate(replied.length, approached.length),
    meetings: leads.filter(reached.meeting).length,
    closed: leads.filter(reached.closed).length,
    byNiche: [...niches.values()]
      .map((n) => ({ ...n, replyRate: rate(n.replied, n.approached) }))
      .sort((a, b) => b.replyRate - a.replyRate || b.approached - a.approached || a.niche.localeCompare(b.niche, "pt-BR")),
  };
}

/** Lead fechado vira cliente (mesmo negócio e WhatsApp). */
export function leadToClient(l: Lead, today: string, id: string): { client: Client; lead: Lead } {
  const notes = [l.niche ? "Nicho: " + l.niche : "", l.district ? "Bairro: " + l.district : "", l.instagram ? "Instagram: " + l.instagram : "", l.contact ? "Contato: " + l.contact : "", l.observation || ""].filter(Boolean).join("\n");
  const client: Client = { id, name: l.company, phone: l.phone, startDate: today, active: true, ...(notes ? { notes } : {}) };
  return { client, lead: { ...setStage(l, "fechado", today + "T12:00"), clientId: id } };
}
export function instagramUrl(handle?: string) {
  const h = String(handle || "").trim().replace(/^(https?:\/\/)?(www\.)?instagram\.com\//i, "").replace(/^@/, "").split(/[/?]/)[0];
  return h ? "https://instagram.com/" + h : "";
}

// ---------- importação por CSV ----------
const HEADERS: Record<string, keyof CsvLead> = {
  nome: "company", negocio: "company", "nome do negocio": "company", empresa: "company", loja: "company",
  nicho: "niche", segmento: "niche", categoria: "niche",
  bairro: "district",
  whatsapp: "phone", telefone: "phone", celular: "phone", numero: "phone", fone: "phone",
  instagram: "instagram", insta: "instagram", perfil: "instagram",
  observacao: "observation", obs: "observation", fato: "observation", observacoes: "observation",
  mensagem: "opening", abertura: "opening", "mensagem de abertura": "opening",
};
export type CsvLead = { company: string; niche?: string; district?: string; phone?: string; instagram?: string; observation?: string; opening?: string };
export type CsvRow = { line: number; lead: CsvLead; problem?: string };
const plain = (v: string) => v.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

/** Lê o texto do CSV (vírgula, ponto e vírgula ou tab; aspas opcionais) em linhas de células. */
export function csvCells(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, "");
  const first = clean.split(/\r?\n/)[0] || "";
  const sep = [";", "\t", ","].sort((a, b) => first.split(b).length - first.split(a).length)[0];
  const rows: string[][] = [];
  let row: string[] = [], cell = "", quoted = false;
  for (let i = 0; i < clean.length; i++) {
    const c = clean[i];
    if (quoted) {
      if (c === '"' && clean[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === sep) { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && clean[i + 1] === "\n") i++;
      row.push(cell); cell = "";
      if (row.some((v) => v.trim())) rows.push(row);
      row = [];
    } else cell += c;
  }
  row.push(cell);
  if (row.some((v) => v.trim())) rows.push(row);
  return rows;
}
/** Converte o CSV em leads, marcando o que não entra: sem nome, WhatsApp inválido ou repetido. */
export function parseLeadsCsv(text: string, existing: Lead[]): { rows: CsvRow[]; missingColumns: string[] } {
  const cells = csvCells(text);
  if (!cells.length) return { rows: [], missingColumns: ["nome", "whatsapp"] };
  const map = cells[0].map((h) => HEADERS[plain(h)]);
  const missing = [!map.includes("company") ? "nome" : "", !map.includes("phone") ? "whatsapp" : ""].filter(Boolean);
  if (missing.length) return { rows: [], missingColumns: missing };
  const seen = new Set(existing.map((l) => phoneKey(l.phone)).filter(Boolean));
  const rows = cells.slice(1).map((line, i): CsvRow => {
    const lead: CsvLead = { company: "" };
    line.forEach((value, col) => {
      const field = map[col];
      const v = value.trim().slice(0, field === "opening" || field === "observation" ? 2000 : 200);
      if (field && v) lead[field] = v;
    });
    const key = phoneKey(lead.phone);
    let problem: string | undefined;
    if (!lead.company) problem = "Sem nome";
    else if (!lead.phone) problem = "Sem WhatsApp";
    else if (!key) problem = "WhatsApp inválido (use DDD + número)";
    else if (seen.has(key)) problem = "WhatsApp já cadastrado";
    if (!problem) seen.add(key);
    return { line: i + 2, lead, ...(problem ? { problem } : {}) };
  });
  return { rows, missingColumns: [] };
}
