import { validateChannels, type ClientChannels } from "./client-channels";
export type Base = { id: string; archived?: boolean };
export type Client = Base & {
  channels?: ClientChannels;
  name: string;
  service?: string;
  email?: string;
  phone?: string;
  monthlyFee?: number;
  dueDay?: number;
  startDate?: string;
  active?: boolean;
  notes?: string;
  /** Quantos conteúdos foram combinados por mês com o cliente (escopo). */
  monthlyDeliverables?: number;
};
/** Pagamento parcial de um lançamento (valor em centavos, data em que o dinheiro entrou/saiu). */
export type Payment = { id: string; date: string; amount: number; notes?: string };
export type Entry = Base & {
  title: string;
  type: "income" | "expense";
  amount: number;
  dueDate: string;
  paidDate?: string;
  category?: string;
  clientId?: string;
  subscriptionId?: string;
  teamId?: string;
  notes?: string;
  /** Pagamentos parciais. Quitado = paidDate preenchido. */
  payments?: Payment[];
};
export type Subscription = Base & {
  name: string;
  amount: number;
  frequency: "monthly" | "yearly";
  renewalDate: string;
  category?: string;
  active?: boolean;
  notes?: string;
};
export type TeamMember = Base & {
  name: string;
  role?: string;
  email?: string;
  type?: string;
  amount?: number;
  dueDay?: number;
  startDate?: string;
  active?: boolean;
  notes?: string;
};
export type ChecklistItem = { id: string; text: string; done?: boolean };
export type Task = Base & {
  title: string;
  clientId?: string;
  assigneeId?: string;
  dueDate?: string;
  status: "todo" | "doing" | "done";
  notes?: string;
  /** "content" = peça do calendário de conteúdo de um cliente. */
  kind?: "task" | "content";
  format?: string;
  stage?: "ideia" | "roteiro" | "gravacao" | "edicao" | "aprovacao" | "agendado" | "postado";
  postDate?: string;
  checklist?: ChecklistItem[];
  /** Legenda do post (o cliente vê no link de aprovação). */
  caption?: string;
  /** Link do arquivo para o cliente ver (Drive, Instagram, etc.). */
  previewUrl?: string;
  /** Decisões do cliente pelo link de aprovação. */
  approvals?: Approval[];
};
export type Approval = { id: string; at: string; decision: "approved" | "changes"; name: string; comment?: string };
/** Lead de prospecção (negócio abordado antes de virar cliente). Só o dono enxerga. */
export type LeadStage = "novo" | "abordado" | "respondeu" | "reuniao" | "proposta" | "fechado" | "sem_interesse";
export type LeadChannel = "instagram" | "whatsapp" | "telefone" | "email" | "presencial";
/** Passos da conversa: cada um abre o WhatsApp com um texto pronto (sempre um clique por lead). */
export type LeadStep = "abertura" | "retorno1" | "retorno2" | "portfolio" | "reuniao" | "proposta";
export type LeadLog = { at: string; step: LeadStep | "resposta" | "mensagem"; text?: string };
export type Lead = Base & {
  /** Nome do negócio. */
  company: string;
  contact?: string;
  niche?: string;
  /** Bairro. */
  district?: string;
  city?: string;
  instagram?: string;
  /** WhatsApp (único entre os leads). */
  phone?: string;
  channel: LeadChannel;
  stage: LeadStage;
  /** Observação: um fato real do negócio, usado na abertura. */
  observation?: string;
  /** Mensagem de abertura deste lead (editável antes de enviar). */
  opening?: string;
  /** Qual abertura da biblioteca foi enviada (para saber quais respondem mais). */
  openingId?: string;
  openingTitle?: string;
  /** Textos dos outros passos ajustados só para este lead. */
  messages?: Partial<Record<LeadStep, string>>;
  /** Data e hora em que cada passo da sequência saiu. */
  approachedAt?: string;
  r1At?: string;
  r2At?: string;
  /** Próximo contato marcado à mão (AAAA-MM-DD); na sequência a data é calculada. */
  nextContact?: string;
  /** Histórico de envios e respostas coladas. */
  log?: LeadLog[];
  repliedAt?: string;
  meetingAt?: string;
  closedAt?: string;
  lostReason?: string;
  clientId?: string;
  createdAt?: string;
  /** Campos da versão anterior da Prospecção (lidos e convertidos por `migrateLead`). */
  audit?: string;
  touches?: string[];
  pain?: boolean;
  decisionMaker?: boolean;
  budget?: boolean;
  soon?: boolean;
};
/** Converte um lead do formato antigo (4 toques, "qualificado", "perdido") para o atual, sem perder nada. */
export function migrateLead(input: Lead): Lead {
  const l = { ...input } as Omit<Lead, "stage"> & { stage: string };
  if (l.stage === "qualificado") l.stage = "respondeu";
  if (l.stage === "perdido") l.stage = "sem_interesse";
  if (!l.channel) l.channel = "whatsapp";
  if (l.audit && !l.observation) l.observation = l.audit;
  delete l.audit;
  // Anotações livres do formato antigo viram parte da observação (nada se perde).
  const old = l as typeof l & { notes?: string };
  if (typeof old.notes === "string" && old.notes.trim()) l.observation = [l.observation, old.notes.trim()].filter(Boolean).join(" · ").slice(0, 600);
  delete old.notes;
  if (l.touches) {
    const t = l.touches;
    if (t[0] && !l.approachedAt) l.approachedAt = t[0];
    if (t[1] && !l.r1At) l.r1At = t[1];
    if (t[2] && !l.r2At) l.r2At = t[t.length - 1];
    // As datas dos toques antigos ficam no histórico do lead.
    if (!l.log?.length) l.log = t.map((at, i) => ({ at, step: (["abertura", "retorno1", "retorno2", "retorno2"] as const)[Math.min(i, 3)] }));
    delete l.touches;
  }
  return l as Lead;
}
export type Data = {
  schemaVersion: 1;
  clients: Client[];
  entries: Entry[];
  subscriptions: Subscription[];
  team: TeamMember[];
  tasks: Task[];
  leads: Lead[];
};
export type Collection =
  "clients" | "entries" | "subscriptions" | "team" | "tasks" | "leads";
export type ScheduledEntry = Entry & {
  origin: "entry" | "client" | "subscription" | "team";
  sourceId?: string;
};
export const emptyData = (): Data => ({
  schemaVersion: 1,
  clients: [],
  entries: [],
  subscriptions: [],
  team: [],
  tasks: [],
  leads: [],
});
export const categories = [
  "Software",
  "Equipe",
  "Produção",
  "Equipamentos",
  "Estrutura",
  "Tráfego",
  "Transporte",
  "Outros",
];
export function today() {
  const d = new Date();
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
}
export function validDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value))
    return false;
  const d = new Date(value + "T12:00:00Z");
  return (
    !Number.isNaN(d.valueOf()) &&
    d.toISOString().slice(0, 10) === value &&
    value >= "2020-01-01" &&
    value <= "2100-12-31"
  );
}
export function parseMoney(value: string) {
  const raw = value.trim().replace(/\s|R\$/g, "");
  const normalized = raw.includes(",")
    ? raw.replace(/\./g, "").replace(",", ".")
    : raw;
  if (!/^\d+(\.\d{1,2})?$/.test(normalized))
    throw new Error("Informe um valor válido, como 1200,50.");
  const amount = Math.round(Number(normalized) * 100);
  if (!Number.isSafeInteger(amount) || amount > 1e12)
    throw new Error("Valor fora do limite.");
  return amount;
}
export const money = (cents: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(
    cents / 100,
  );
export function monthLabel(month: string, short = false) {
  return new Intl.DateTimeFormat("pt-BR", {
    month: short ? "short" : "long",
    year: short ? undefined : "numeric",
    timeZone: "UTC",
  }).format(new Date(month + "-15T12:00:00Z"));
}
export function dateLabel(date: string) {
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "short",
    timeZone: "UTC",
  }).format(new Date(date + "T12:00:00Z"));
}
export function shiftMonth(month: string, offset: number) {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + offset, 15));
  return d.toISOString().slice(0, 7);
}
export function onDay(month: string, day: number) {
  const [y, m] = month.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return month + "-" + String(Math.min(day, last)).padStart(2, "0");
}
const partialSum = (e: Entry) => (e.payments || []).reduce((n, p) => n + p.amount, 0);
/** Quanto já foi pago/recebido deste lançamento. */
export function paidSoFar(e: Entry) {
  return e.paidDate ? e.amount : Math.min(e.amount, partialSum(e));
}
/** Quanto ainda falta pagar/receber. */
export function remaining(e: Entry) {
  return Math.max(0, e.amount - paidSoFar(e));
}
/** Movimentos de caixa pela data efetiva: cada parcial na sua data e o restante na data de quitação. */
export function cashMovements(e: Entry): { date: string; amount: number }[] {
  const moves = (e.payments || []).map((p) => ({ date: p.date, amount: p.amount }));
  const partial = partialSum(e);
  if (e.paidDate && e.amount > partial) moves.push({ date: e.paidDate, amount: e.amount - partial });
  return moves;
}
/** Registra um pagamento parcial; se completar o valor, o lançamento fica quitado nessa data. */
export function addPayment(e: Entry, amount: number, date: string, id: string): Entry {
  if (e.paidDate) throw new Error("Este lançamento já está quitado.");
  if (!Number.isSafeInteger(amount) || amount <= 0) throw new Error("Informe um valor maior que zero.");
  if (!validDate(date)) throw new Error("Data inválida.");
  if (date > today()) throw new Error("A data do pagamento não pode estar no futuro.");
  const left = remaining(e);
  if (amount > left) throw new Error("O valor passa do que falta (" + money(left) + ").");
  const payments = [...(e.payments || []), { id, date, amount }];
  return amount === left ? { ...e, payments, paidDate: date } : { ...e, payments };
}
/** Remove um pagamento parcial; se o lançamento estava quitado por ele, volta a ficar em aberto. */
export function removePayment(e: Entry, paymentId: string): Entry {
  const payments = (e.payments || []).filter((p) => p.id !== paymentId);
  const next: Entry = { ...e, payments: payments.length ? payments : undefined };
  if (e.paidDate && payments.reduce((n, p) => n + p.amount, 0) < e.amount) delete next.paidDate;
  return next;
}
export function status(entry: Entry, now = today()) {
  return entry.paidDate ? "paid" : entry.dueDate < now ? "overdue" : "pending";
}
export function scheduled(data: Data, month: string): ScheduledEntry[] {
  const result: ScheduledEntry[] = data.entries
    .filter((e) => !e.archived)
    .map((e) => ({ ...e, origin: "entry" }));
  const add = (entry: ScheduledEntry) => {
    if (
      !data.entries.some(
        (e) =>
          e.id === entry.id ||
          (entry.subscriptionId &&
            e.subscriptionId === entry.subscriptionId &&
            e.dueDate === entry.dueDate) ||
          (entry.teamId &&
            e.teamId === entry.teamId &&
            e.dueDate === entry.dueDate),
      )
    )
      result.push(entry);
  };
  for (const c of data.clients.filter(
    (c) => !c.archived && c.active !== false && c.monthlyFee && c.dueDay,
  )) {
    const date = onDay(month, c.dueDay!);
    if (month >= (c.startDate || today()).slice(0, 7))
      add({
        id: "client:" + c.id + ":" + month,
        title: "Mensalidade · " + c.name,
        type: "income",
        amount: c.monthlyFee!,
        dueDate: date,
        clientId: c.id,
        category: c.service || "Serviços",
        origin: "client",
        sourceId: c.id,
      });
  }
  for (const s of data.subscriptions.filter(
    (s) => !s.archived && s.active !== false,
  )) {
    if (
      month < s.renewalDate.slice(0, 7) ||
      (s.frequency === "yearly" && month.slice(5) !== s.renewalDate.slice(5, 7))
    )
      continue;
    const date = onDay(month, Number(s.renewalDate.slice(8)));
    add({
      id: "subscription:" + s.id + ":" + month,
      title: s.name,
      type: "expense",
      amount: s.amount,
      dueDate: date,
      category: s.category || "Software",
      subscriptionId: s.id,
      origin: "subscription",
      sourceId: s.id,
    });
  }
  for (const t of data.team.filter(
    (t) => !t.archived && t.active !== false && t.amount && t.dueDay,
  )) {
    if (month < (t.startDate || today()).slice(0, 7)) continue;
    add({
      id: "team:" + t.id + ":" + month,
      title: "Pagamento · " + t.name,
      type: "expense",
      amount: t.amount!,
      dueDate: onDay(month, t.dueDay!),
      category: "Equipe",
      teamId: t.id,
      origin: "team",
      sourceId: t.id,
    });
  }
  return result;
}
export function monthly(data: Data, month: string) {
  const entries = scheduled(data, month).filter((e) =>
    e.dueDate.startsWith(month),
  );
  const cash = (type: Entry["type"]) =>
    data.entries
      .filter((e) => !e.archived && e.type === type)
      .flatMap(cashMovements)
      .filter((m) => m.date.startsWith(month))
      .reduce((n, m) => n + m.amount, 0);
  const sum = (rows: Entry[]) => rows.reduce((n, e) => n + e.amount, 0);
  const open = (rows: Entry[]) => rows.reduce((n, e) => n + remaining(e), 0);
  return {
    entries,
    received: cash("income"),
    spent: cash("expense"),
    receivable: open(entries.filter((e) => e.type === "income" && !e.paidDate)),
    payable: open(entries.filter((e) => e.type === "expense" && !e.paidDate)),
    income: sum(entries.filter((e) => e.type === "income")),
    expense: sum(entries.filter((e) => e.type === "expense")),
  };
}
export function monthlySubscriptions(data: Data) {
  return Math.round(
    data.subscriptions
      .filter((s) => !s.archived && s.active !== false)
      .reduce((n, s) => n + s.amount / (s.frequency === "yearly" ? 12 : 1), 0),
  );
}
export function exportCsv(entries: Entry[]) {
  const cell = (v: string) =>
    '"' + (/^[=+\-@\t\r]/.test(v) ? "'" : "") + v.replace(/"/g, '""') + '"';
  return (
    "\uFEFF" +
    [
      [
        "Descrição",
        "Tipo",
        "Valor (BRL)",
        "Vencimento",
        "Pagamento",
        "Categoria",
      ],
      ...entries.map((e) => [
        e.title,
        e.type === "income" ? "Entrada" : "Saída",
        (e.amount / 100).toFixed(2).replace(".", ","),
        e.dueDate,
        e.paidDate || "",
        e.category || "",
      ]),
    ]
      .map((row) => row.map(cell).join(";"))
      .join("\r\n")
  );
}
export function validateData(input: unknown): Data {
  if (!input || typeof input !== "object") throw new Error("Backup inválido.");
  const d = { ...(input as Record<string, unknown>) };
  if (d.schemaVersion !== 1) throw new Error("Versão de backup incompatível.");
  if (d.leads === undefined) d.leads = []; // backups antigos não tinham prospecção
  if (Array.isArray(d.leads)) d.leads = (d.leads as Lead[]).map((l) => (l && typeof l === "object" ? migrateLead(l) : l));
  const text = (v: unknown, required = false) =>
    typeof v === "string" &&
    v.length <= 5000 &&
    (!required || v.trim().length > 0);
  const amount = (v: unknown) =>
    typeof v === "number" && Number.isSafeInteger(v) && v >= 0 && v <= 1e12;
  for (const collection of [
    "clients",
    "entries",
    "subscriptions",
    "team",
    "tasks",
    "leads",
  ] as const) {
    const rows = d[collection];
    if (!Array.isArray(rows) || rows.length > 20000)
      throw new Error("Coleção inválida: " + collection);
    const ids = new Set<string>();
    for (const raw of rows) {
      if (!raw || typeof raw !== "object")
        throw new Error("Registro inválido.");
      const r = raw as Record<string, unknown>;
      if (!text(r.id, true) || ids.has(r.id as string))
        throw new Error("Identificador inválido ou duplicado.");
      ids.add(r.id as string);
      for (const [key, value] of Object.entries(r)) {
        if (
          [
            "notes",
            "email",
            "phone",
            "service",
            "role",
            "category",
            "type",
            "clientId",
            "assigneeId",
            "subscriptionId",
            "teamId",
            "format",
          ].includes(key) &&
          value !== undefined &&
          !text(value)
        )
          throw new Error("Campo de texto inválido.");
        if (
          ["amount", "monthlyFee"].includes(key) &&
          value !== undefined &&
          !amount(value)
        )
          throw new Error("Valor inválido.");
        if (
          ["dueDate", "paidDate", "startDate", "renewalDate", "postDate"].includes(key) &&
          value !== undefined &&
          value !== "" &&
          !validDate(value)
        )
          throw new Error("Data inválida.");
      }
      if (
        (r.archived !== undefined && typeof r.archived !== "boolean") ||
        (r.active !== undefined && typeof r.active !== "boolean")
      )
        throw new Error("Estado inválido.");
      if (
        r.dueDay !== undefined &&
        (!Number.isInteger(r.dueDay) ||
          Number(r.dueDay) < 1 ||
          Number(r.dueDay) > 31)
      )
        throw new Error("Dia de vencimento inválido.");
      if (collection === "clients" && r.channels !== undefined) validateChannels(r.channels);
      if (
        collection === "clients" ||
        collection === "team" ||
        collection === "subscriptions"
      ) {
        if (!text(r.name, true)) throw new Error("Nome obrigatório.");
      }
      if (
        collection === "entries" &&
        (!text(r.title, true) ||
          !amount(r.amount) ||
          r.amount === 0 ||
          !validDate(r.dueDate) ||
          !["income", "expense"].includes(String(r.type)))
      )
        throw new Error("Lançamento inválido.");
      if (collection === "entries" && r.payments !== undefined) {
        const ps = r.payments;
        if (!Array.isArray(ps) || ps.length > 500) throw new Error("Pagamentos inválidos.");
        const seen = new Set<string>();
        let total = 0;
        for (const p of ps as Record<string, unknown>[]) {
          if (!p || typeof p !== "object" || !text(p.id, true) || seen.has(p.id as string) || !validDate(p.date) || !amount(p.amount) || p.amount === 0 || (p.notes !== undefined && !text(p.notes)))
            throw new Error("Pagamento parcial inválido.");
          seen.add(p.id as string);
          total += p.amount as number;
        }
        if (total > (r.amount as number)) throw new Error("Os pagamentos passam do valor do lançamento.");
      }
      if (
        collection === "subscriptions" &&
        (!amount(r.amount) ||
          r.amount === 0 ||
          !validDate(r.renewalDate) ||
          !["monthly", "yearly"].includes(String(r.frequency)))
      )
        throw new Error("Assinatura inválida.");
      if (collection === "leads") {
        const stamp = (v: unknown) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})?)?$/.test(v) && validDate(v.slice(0, 10));
        if (!text(r.company, true) || String(r.company).length > 200) throw new Error("Informe o nome do negócio do lead.");
        if (!["instagram", "whatsapp", "telefone", "email", "presencial"].includes(String(r.channel))) throw new Error("Canal do lead inválido.");
        if (!["novo", "abordado", "respondeu", "reuniao", "proposta", "fechado", "sem_interesse"].includes(String(r.stage))) throw new Error("Status do lead inválido.");
        for (const k of ["district", "observation", "opening", "niche", "instagram", "phone", "openingId", "openingTitle"]) if (r[k] !== undefined && !text(r[k])) throw new Error("Texto do lead inválido.");
        for (const k of ["pain", "decisionMaker", "budget", "soon"]) if (r[k] !== undefined && typeof r[k] !== "boolean") throw new Error("Qualificação inválida.");
        for (const k of ["closedAt", "createdAt", "nextContact"]) if (r[k] !== undefined && r[k] !== "" && !validDate(r[k])) throw new Error("Data do lead inválida.");
        for (const k of ["approachedAt", "r1At", "r2At", "repliedAt", "meetingAt"]) if (r[k] !== undefined && !stamp(r[k])) throw new Error("Data do lead inválida.");
        if (r.messages !== undefined) {
          if (!r.messages || typeof r.messages !== "object" || Array.isArray(r.messages)) throw new Error("Mensagens do lead inválidas.");
          for (const [k, v] of Object.entries(r.messages as Record<string, unknown>))
            if (!["abertura", "retorno1", "retorno2", "portfolio", "reuniao", "proposta"].includes(k) || !text(v)) throw new Error("Mensagens do lead inválidas.");
        }
        if (r.log !== undefined) {
          if (!Array.isArray(r.log) || r.log.length > 200) throw new Error("Histórico do lead inválido.");
          for (const g of r.log as Record<string, unknown>[])
            if (!g || typeof g !== "object" || !stamp(g.at) || !["abertura", "retorno1", "retorno2", "portfolio", "reuniao", "proposta", "resposta", "mensagem"].includes(String(g.step)) || (g.text !== undefined && !text(g.text)))
              throw new Error("Histórico do lead inválido.");
        }
      }
      if (collection === "clients" && r.monthlyDeliverables !== undefined && (!Number.isInteger(r.monthlyDeliverables) || Number(r.monthlyDeliverables) < 0 || Number(r.monthlyDeliverables) > 1000))
        throw new Error("Entregas por mês inválidas.");
      if (collection === "tasks") {
        if (r.kind !== undefined && !["task", "content"].includes(String(r.kind))) throw new Error("Tipo de demanda inválido.");
        if (r.stage !== undefined && !["ideia", "roteiro", "gravacao", "edicao", "aprovacao", "agendado", "postado"].includes(String(r.stage)))
          throw new Error("Etapa inválida.");
        if (r.caption !== undefined && !text(r.caption)) throw new Error("Legenda inválida.");
        if (r.previewUrl !== undefined && r.previewUrl !== "" && (typeof r.previewUrl !== "string" || r.previewUrl.length > 2000 || !/^https?:\/\/[^\s]+$/i.test(r.previewUrl)))
          throw new Error("Link do arquivo inválido. Use um endereço que comece com https://");
        if (r.approvals !== undefined) {
          if (!Array.isArray(r.approvals) || r.approvals.length > 200) throw new Error("Aprovações inválidas.");
          for (const a of r.approvals as Record<string, unknown>[])
            if (!a || typeof a !== "object" || !text(a.id, true) || typeof a.at !== "string" || !["approved", "changes"].includes(String(a.decision)) || !text(a.name, true) || (a.comment !== undefined && !text(a.comment)))
              throw new Error("Aprovação inválida.");
        }
        if (r.checklist !== undefined) {
          if (!Array.isArray(r.checklist) || r.checklist.length > 100) throw new Error("Checklist inválido.");
          const seen = new Set<string>();
          for (const c of r.checklist as Record<string, unknown>[]) {
            if (!c || typeof c !== "object" || !text(c.id, true) || seen.has(c.id as string) || !text(c.text, true) || String(c.text).length > 300 || (c.done !== undefined && typeof c.done !== "boolean"))
              throw new Error("Item de checklist inválido.");
            seen.add(c.id as string);
          }
        }
      }
      if (
        collection === "tasks" &&
        (!text(r.title, true) ||
          !["todo", "doing", "done"].includes(String(r.status)))
      )
        throw new Error("Demanda inválida.");
    }
  }
  return d as unknown as Data;
}
