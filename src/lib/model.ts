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
};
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
export type Task = Base & {
  title: string;
  clientId?: string;
  assigneeId?: string;
  dueDate?: string;
  status: "todo" | "doing" | "done";
  notes?: string;
};
export type Data = {
  schemaVersion: 1;
  clients: Client[];
  entries: Entry[];
  subscriptions: Subscription[];
  team: TeamMember[];
  tasks: Task[];
};
export type Collection =
  "clients" | "entries" | "subscriptions" | "team" | "tasks";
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
  const paid = data.entries.filter(
    (e) => !e.archived && e.paidDate?.startsWith(month),
  );
  const sum = (rows: Entry[]) => rows.reduce((n, e) => n + e.amount, 0);
  return {
    entries,
    received: sum(paid.filter((e) => e.type === "income")),
    spent: sum(paid.filter((e) => e.type === "expense")),
    receivable: sum(entries.filter((e) => e.type === "income" && !e.paidDate)),
    payable: sum(entries.filter((e) => e.type === "expense" && !e.paidDate)),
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
  const d = input as Record<string, unknown>;
  if (d.schemaVersion !== 1) throw new Error("Versão de backup incompatível.");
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
          ["dueDate", "paidDate", "startDate", "renewalDate"].includes(key) &&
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
      if (
        collection === "subscriptions" &&
        (!amount(r.amount) ||
          r.amount === 0 ||
          !validDate(r.renewalDate) ||
          !["monthly", "yearly"].includes(String(r.frequency)))
      )
        throw new Error("Assinatura inválida.");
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
