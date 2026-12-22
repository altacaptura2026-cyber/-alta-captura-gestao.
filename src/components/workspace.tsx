"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Fragment, useEffect, useId, useRef, useState, type ComponentType, type ReactNode } from "react";
import {
  ArrowUpRight,
  ArrowDownLeft,
  LayoutDashboard,
  Users,
  Target,
  Wallet,
  Receipt,
  Layers,
  UserRound,
  FolderCheck,
  Settings,
  Search,
  Plus,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  MoreHorizontal,
  ArrowRight,
  Check,
  Archive,
  Pause,
  Play,
  Download,
  Upload,
  X,
  Menu,
  CalendarDays,
  Clock,
  PencilLine,
  Send,
  Clapperboard,
  SlidersHorizontal,
  TrendingUp,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Eye,
  LogOut,
  Cloud,
  HardDrive,
  Instagram,
  MessageCircle,
} from "lucide-react";
import { useData } from "./data-provider";
import { CreateSheet, ThemeToggle, Wordmark } from "./brand";
import { cashFlow } from "@/lib/cashflow";
import { CashChart, Money } from "./cash-chart";
import { clientStories, storyInitials, storyLabel } from "@/lib/stories";
import { PersonAccess, TeamAccess, TeamAccessProvider, TeamInvite } from "./team-access";
import { dailyMissions, type Mission } from "@/lib/missions";
import { chargeMessage, whatsappUrl } from "@/lib/whatsapp-link";
import { CHECKLIST_TEMPLATES, FORMATS, STAGES, clientFeedback, deliveredInMonth, nextStage, stageLabel, statusForStage, workDate, type Stage } from "@/lib/content";
import { HistoryPanel, RolesPanel } from "./access-admin";
import { DeliveryList } from "./delivery-list";
import { OperationRhythm } from "./operation-rhythm";
import { LocalRecovery } from "./local-recovery";
import { nextRenewal, subscriptionWindow } from "@/lib/subscriptions";
import { matchesSearch } from "@/lib/search";
import {matchesDeliveryScope,orderDeliveries,type DeliveryScope} from "@/lib/deliveries";
import dynamic from "next/dynamic";
const ClientChannelsPanel = dynamic(() => import("./client-channels").then(m=>m.ClientChannelsPanel));
const Prospecting = dynamic(() => import("./prospecting").then(m=>m.Prospecting));
const ClientOverview = dynamic(() => import("./client-overview").then(m=>m.ClientOverview));
const WhatsAppArea = dynamic(() => import("./whatsapp-area").then(m=>m.WhatsAppArea), {loading:()=> <p role="status">Abrindo WhatsApp…</p>});
const InstagramArea = dynamic(() => import("./instagram-area").then(m => m.InstagramArea), {loading: () => <p role="status">Abrindo Instagram…</p>});
import {
  categories,
  dateLabel,
  emptyData,
  exportCsv,
  money,
  monthLabel,
  addPayment,
  removePayment,
  remaining,
  paidSoFar,
  monthly,
  monthlySubscriptions,
  onDay,
  parseMoney,
  scheduled,
  shiftMonth,
  status,
  today,
  validateData,
  type Base,
  type Client,
  type Collection,
  type Data,
  type Entry,
  type ScheduledEntry,
  type Subscription,
  type Task,
  type TeamMember,
} from "@/lib/model";
type Kind = "client" | "income" | "expense" | "subscription" | "team" | "task";
type Editing = { kind: Kind; record?: Base; initialStatus?: Task["status"]; initialClientId?: string; initialContent?: boolean; initialPostDate?: string };
const nav = [
  { path: "/", label: "Hoje", icon: LayoutDashboard, group: "" },
  { path: "/recebimentos", label: "A receber", icon: Wallet, group: "Dinheiro" },
  { path: "/despesas", label: "A pagar", icon: Receipt, group: "Dinheiro" },
  { path: "/assinaturas", label: "Assinaturas", icon: Layers, group: "Dinheiro" },
  { path: "/demandas", label: "Tarefas", icon: FolderCheck, group: "Trabalho" },
  { path: "/clientes", label: "Clientes", icon: Users, group: "Trabalho" },
  { path: "/prospeccao", label: "Prospecção", icon: Target, group: "Trabalho" },
  { path: "/equipe", label: "Equipe", icon: UserRound, group: "Trabalho" },
  { path: "/instagram", label: "Instagram", icon: Instagram, group: "Canais" },
  { path: "/whatsapp", label: "WhatsApp", icon: MessageCircle, group: "Canais" },
];
const moneyPaths = ["/recebimentos", "/despesas", "/assinaturas"];
/** Módulo de permissão de cada área (o servidor aplica a mesma regra). */
const pathModule: Record<string, "clientes" | "demandas" | "financeiro" | "equipe" | "admin"> = {
  "/clientes": "clientes",
  "/prospeccao": "admin",
  "/recebimentos": "financeiro",
  "/despesas": "financeiro",
  "/assinaturas": "financeiro",
  "/equipe": "equipe",
  "/demandas": "demandas",
  "/instagram": "admin",
  "/whatsapp": "admin",
};
const kindModule: Record<Kind, "clientes" | "demandas" | "financeiro" | "equipe"> = {
  client: "clientes",
  income: "financeiro",
  expense: "financeiro",
  subscription: "financeiro",
  team: "equipe",
  task: "demandas",
};
const names: Record<string, string> = {
  "/": "Hoje",
  "/clientes": "Clientes",
  "/prospeccao": "Prospecção",
  "/recebimentos": "A receber",
  "/despesas": "A pagar",
  "/assinaturas": "Assinaturas",
  "/equipe": "Equipe",
  "/demandas": "Tarefas",
  "/configuracoes": "Configurações",
  "/instagram": "Instagram",
  "/whatsapp": "WhatsApp",
};
const kinds: Record<string, Kind> = {
  "/clientes": "client",
  "/recebimentos": "income",
  "/despesas": "expense",
  "/assinaturas": "subscription",
  "/equipe": "team",
  "/demandas": "task",
};
const kindLabels: Record<Kind, string> = {
  client: "cliente",
  income: "recebimento",
  expense: "despesa",
  subscription: "assinatura",
  team: "pessoa",
  task: "tarefa",
};
const collection: Record<Kind, Collection> = {
  client: "clients",
  income: "entries",
  expense: "entries",
  subscription: "subscriptions",
  team: "team",
  task: "tasks",
};
const badgeLabels: Record<string, string> = {
  pending: "A vencer",
  overdue: "Atrasado",
  paid: "Confirmado",
  todo: "A fazer",
  doing: "Em andamento",
  done: "Concluído",
};
function initials(name: string) {
  return name
    .split(" ")
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
}
function download(body: string, name: string, type = "application/json") {
  const url = URL.createObjectURL(new Blob([body], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function Empty({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty">
      <div className="empty-symbol">
        <Layers size={24} />
      </div>
      <h2>{title}</h2>
      <p>{description}</p>
      {action}
    </div>
  );
}
function Badge({ value }: { value: string }) {
  return (
    <span className={"badge " + value}>{badgeLabels[value] || value}</span>
  );
}
function Panel({
  title,
  description,
  action,
  children,
  className = "",
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={"panel " + className}>
      <div className="panel-head">
        <div>
          <h2>{title}</h2>
          {description ? <p>{description}</p> : null}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}
export function Workspace() {
  const store = useData(),
    { data, commit } = store;
  const subscriptionForecast = subscriptionWindow(data);
  const path = usePathname(),
    router = useRouter();
  const canSee = (target: string) => {
    const mod = pathModule[target];
    if (!mod || store.role === "admin" || store.backend !== "cloud") return true;
    if (store.role === "employee") return target === "/demandas" || target === "/clientes";
    if (mod === "admin") return false;
    return store.permissions[mod] !== "none";
  };
  const [month, setMonth] = useState(today().slice(0, 7)),
    [selectedClient, setSelectedClient] = useState<string | null>(null),
    [channelClient, setChannelClient] = useState<string | null>(null),
    [search, setSearch] = useState(""),
    [editing, setEditing] = useState<Editing | null>(null),
    [quick, setQuick] = useState(false),
    [sheet, setSheet] = useState(false),
    [mounted, setMounted] = useState(false),
    [mobileMenu, setMobileMenu] = useState(false),
    [archived, setArchived] = useState(false),
    [category, setCategory] = useState("all"),
    [taskScope,setTaskScope] = useState<DeliveryScope>("all"),
    [deliveryView,setDeliveryView] = useState<"calendar"|"board"|"list">("calendar"),
    [deliveryClient,setDeliveryClient] = useState("all"),
    [deliveryAssignee,setDeliveryAssignee] = useState("all");
  useEffect(() => setMounted(true), []);
  useEffect(() => {
    setSelectedClient(null);
    setChannelClient(null);
    setMobileMenu(false);
    setQuick(false);
    setSheet(false);
    setSearch("");
    setArchived(false);
    setCategory("all");
    setTaskScope("all");
    setDeliveryClient("all");
    setDeliveryAssignee("all");
  }, [path]);
  const add = (kind: Kind, initialStatus?: Task["status"]) => {
    setQuick(false);
    if (kind === "task") { setTaskScope("all"); setSearch(""); }
    setEditing({ kind, initialStatus, ...(kind === "task" && deliveryClient !== "all" && deliveryClient !== "internal" ? {initialClientId:deliveryClient} : {}) });
  };
  const update = async <T extends Base>(group: Collection, record: T) => {
    const next = {
      ...data,
      [group]: data[group].map((row) => (row.id === record.id ? record : row)),
    } as Data;
    return commit(next);
  };
  const archive = async (group: Collection, record: Base) => {
    await update(group, { ...record, archived: !record.archived });
  };
  /** Pausa ou reativa (campo active) sem abrir o formulário. */
  const toggleActive = async (group: "clients" | "subscriptions" | "team", record: Base & { active?: boolean }, label: string) => {
    const pausing = record.active !== false;
    if (await update(group, { ...record, active: !pausing })) store.notify(label + (pausing ? " pausado(a)." : " reativado(a)."));
  };
  const canEditModule = (mod: "clientes" | "financeiro" | "equipe") => store.permissions[mod] === "edit" && store.role !== "viewer" && store.role !== "employee";
  /** Ativos primeiro; pausados vão para um bloco próprio no fim. */
  function splitPaused<T extends { active?: boolean }>(items: T[]): [T[], T[]] {
    return [items.filter((i) => i.active !== false), items.filter((i) => i.active === false)];
  }
  const financial = path === "/recebimentos" || path === "/despesas";
  // Atrasados de meses anteriores (até 2 meses antes) continuam aparecendo no mês atual até serem pagos.
  const currentMonth = today().slice(0, 7);
  const priorLate: ScheduledEntry[] =
    month === currentMonth
      ? [-2, -1].flatMap((i) => {
          const m = shiftMonth(month, i);
          return scheduled(data, m).filter((e) => e.dueDate.startsWith(m) && !e.paidDate && !e.archived);
        })
      : [];
  const ledgerBase = scheduled(data, month);
  const ledger = [...ledgerBase, ...priorLate.filter((e) => !ledgerBase.some((x) => x.id === e.id))],
    type = path === "/recebimentos" ? "income" : "expense";
  const matches = (text: string) => matchesSearch(text, search);
  const rows = ledger.filter(
    (e) =>
      e.type === type &&
      (e.dueDate.startsWith(month) || priorLate.some((p) => p.id === e.id)) &&
      (store.filter === "all" ||
        (store.filter === "unpaid"
          ? !e.paidDate
          : status(e) === store.filter)) &&
      (category === "all" || e.category === category) &&
      matches([e.title, data.clients.find(c => c.id === e.clientId)?.name, e.category].filter(Boolean).join(" ")),
  );
  const searchedTasks = data.tasks.filter(t => Boolean(t.archived) === archived && (deliveryClient === "all" || (deliveryClient === "internal" ? !t.clientId : t.clientId === deliveryClient)) && (deliveryAssignee === "all" || (deliveryAssignee === "unassigned" ? !t.assigneeId : t.assigneeId === deliveryAssignee)) && matches([t.title,data.clients.find(c=>c.id===t.clientId)?.name,data.team.find(p=>p.id===t.assigneeId)?.name].filter(Boolean).join(" ")));
  const visibleTasks = searchedTasks.filter(t=>matchesDeliveryScope(t,taskScope,today()));
  const archiveEntries = data.entries.filter(
    (e) => e.archived && e.type === type && matches([e.title, data.clients.find(c => c.id === e.clientId)?.name, e.category].filter(Boolean).join(" ")),
  );
  const settle = async (entry: ScheduledEntry) => {
    const { origin: _, sourceId: __, ...base } = entry;
    const nextEntry = {
      ...base,
      paidDate: entry.paidDate ? undefined : today(),
    };
    const exists = data.entries.some((e) => e.id === entry.id);
    const next = {
      ...data,
      entries: exists
        ? data.entries.map((e) => (e.id === entry.id ? nextEntry : e))
        : [...data.entries, nextEntry],
    };
    await commit(next);
  };
  /** Grava um lançamento (inclusive os recorrentes que ainda não existiam como registro). */
  const saveEntry = async (entry: ScheduledEntry, nextEntry: Entry) => {
    const exists = data.entries.some((e) => e.id === entry.id);
    return commit({
      ...data,
      entries: exists ? data.entries.map((e) => (e.id === entry.id ? nextEntry : e)) : [...data.entries, nextEntry],
    });
  };
  const payPart = async (entry: ScheduledEntry, amount: number, date: string) => {
    const { origin: _, sourceId: __, ...base } = entry;
    const next = addPayment(base as Entry, amount, date, crypto.randomUUID());
    if (await saveEntry(entry, next))
      store.notify(next.paidDate ? "Quitado." : "Parte registrada. Falta " + money(remaining(next)) + ".");
  };
  const unpayPart = async (entry: ScheduledEntry, paymentId: string) => {
    const { origin: _, sourceId: __, ...base } = entry;
    if (await saveEntry(entry, removePayment(base as Entry, paymentId))) store.notify("Parte removida.");
  };
  const goto = (url: string, filter = "all") => {
    store.setFilter(filter);
    router.push(url);
  };
  const firstAction = (
    <button
      className="primary small"
      onClick={() => add(kinds[path] || "client")}
      disabled={!store.ready || store.busy}
    >
      <Plus size={16} />
      Adicionar {kindLabels[kinds[path] || "client"]}
    </button>
  );
  return (
    <div className="app-shell">
      <a className="skip-link" href="#workspace">
        Ir para o conteúdo
      </a>
      <aside className={"sidebar " + (mobileMenu ? "mobile-open" : "")}>
        <Link className="logo" href="/">
          <Wordmark sub="Alta Captura" />
        </Link>
        <div className="workspace-switch">
          <span className="workspace-avatar">AC</span>
          <div>
            <strong>Alta Captura</strong>
            <small>Operação criativa</small>
          </div>
          <ChevronDown size={15} />
        </div>
        <span className="sidebar-label">Sua agência</span>
        <nav aria-label="Principal">
          {nav.filter((n) => canSee(n.path)).map((n, i, list) => (
            <Fragment key={n.path}>
            {n.group && n.group !== list[i - 1]?.group ? <span className="nav-group">{n.group}</span> : null}
            <Link
              href={n.path}
              className={path === n.path ? "active" : ""}
              aria-current={path === n.path ? "page" : undefined}
            >
              <n.icon size={19} />
              {n.label}
              {n.path === "/demandas" ? (
                <span className="nav-count">
                  {
                    data.tasks.filter((t) => !t.archived && t.status !== "done")
                      .length
                  }
                </span>
              ) : null}
            </Link>
            </Fragment>
          ))}
        </nav>
        <div className="sidebar-footer">
          <Link
            href="/configuracoes"
            className={path === "/configuracoes" ? "active" : ""}
          >
            <Settings size={18} />
            Configurações
          </Link>
          <div className="sidebar-note">
            <span className="status-dot" />
            {store.demo
              ? "Modo de exemplo"
              : store.backend === "cloud"
                ? "Dados sincronizados"
                : store.email ? "Conexão pendente" : "Dados neste dispositivo"}
          </div>
          <div className="profile">
            <span className="profile-avatar">AC</span>
            <div>
              <strong>Alta OS</strong>
              <small>O sistema da Alta Captura</small>
            </div>
          </div>
        </div>
      </aside>
      {mobileMenu ? (
        <button
          className="menu-backdrop"
          aria-label="Fechar navegação"
          onClick={() => setMobileMenu(false)}
        />
      ) : null}
      <div className="main-shell">
        <nav className="bottom-bar" aria-label="Atalhos">
          {[
            { path: "/", label: "Hoje", icon: LayoutDashboard, active: path === "/" },
            { path: "/demandas", label: "Agenda", icon: CalendarDays, active: path === "/demandas" },
          ]
            .filter((t) => canSee(t.path))
            .map((t) => (
              <Link key={t.path} href={t.path} className={t.active ? "active" : ""} aria-current={t.active ? "page" : undefined}>
                <t.icon size={22} />
                <span>{t.label}</span>
              </Link>
            ))}
          {store.role !== "viewer" && store.role !== "employee" ? (
            <button type="button" className="create-tab" onClick={() => setSheet(true)} aria-label="Criar" aria-haspopup="dialog">
              <Plus size={22} />
            </button>
          ) : null}
          {[
            { path: "/recebimentos", label: "Dinheiro", icon: Wallet, active: moneyPaths.includes(path) },
            { path: "/clientes", label: "Clientes", icon: Users, active: path === "/clientes" },
          ]
            .filter((t) => canSee(t.path))
            .map((t) => (
              <Link key={t.path} href={t.path} className={t.active ? "active" : ""} aria-current={t.active ? "page" : undefined}>
                <t.icon size={22} />
                <span>{t.label}</span>
              </Link>
            ))}
        </nav>
        {sheet ? (
          <CreateSheet
            onClose={() => setSheet(false)}
            options={[
              ...(store.permissions.demandas === "edit" ? [
                { label: "Conteúdo", hint: "Reels, carrossel, post, story", icon: Clapperboard, run: () => setEditing({ kind: "task", initialContent: true, initialPostDate: today() }) },
                { label: "Tarefa", hint: "Algo para fazer ou entregar", icon: FolderCheck, run: () => add("task") },
              ] : []),
              ...(store.permissions.clientes === "edit" ? [
                { label: "Cliente", hint: "Novo cliente da agência", icon: Users, run: () => add("client") },
              ] : []),
              ...(store.role === "admin" || store.backend !== "cloud" ? [
                { label: "Lead", hint: "Empresa para prospectar", icon: Target, run: () => router.push("/prospeccao") },
              ] : []),
              ...(store.permissions.financeiro === "edit" ? [
                { label: "Recebimento", hint: "Dinheiro que vai entrar", icon: ArrowDownLeft, run: () => add("income") },
                { label: "Despesa", hint: "Conta para pagar", icon: Receipt, run: () => add("expense") },
              ] : []),
            ]}
          />
        ) : null}
        <header className="topbar">
          <div className="breadcrumb">
            <button
              className="icon-button mobile-menu-button"
              onClick={() => setMobileMenu(!mobileMenu)}
              aria-label={mobileMenu ? "Fechar menu" : "Abrir menu"}
              aria-expanded={mobileMenu}
            >
              <Menu size={21} />
            </button>
            <span className="topbar-brand"><Wordmark /></span>
            <span className="crumb-root">Alta OS</span>
            <ChevronRight size={14} />
            <strong>{names[path]}</strong>
          </div>
          <div className="top-actions">
            <ThemeToggle />
            <span className="storage-badge">
              {store.demo ? (
                <Eye size={14} />
              ) : store.backend === "cloud" ? (
                <Cloud size={14} />
              ) : (
                <HardDrive size={14} />
              )}
              <span>
                {store.demo
                  ? "Exemplo"
                  : store.backend === "cloud"
                    ? "Servidor"
                    : store.email ? "Conexão pendente" : "Neste dispositivo"}
              </span>
            </span>
            <button
              className="example-button"
              onClick={store.toggleDemo}
              disabled={store.busy}
            >
              {store.demo ? "Sair do exemplo" : "Ver exemplo"}
            </button>
          </div>
        </header>
        <main id="workspace" className="workspace">
          {store.demo ? (
            <div className="demo-banner">
              <Eye size={17} />
              <span>
                <strong>Modo de exemplo.</strong> Dados fictícios. Alterações
                não entram na operação da agência.
              </span>
              <button onClick={store.toggleDemo}>
                Sair do exemplo <X size={16} />
              </button>
            </div>
          ) : null}
          {store.error && !store.demo ? (
            <div role="alert" className="error-banner">
              {store.error}
              <button onClick={() => void store.reload()}>
                Tentar novamente
              </button>
            </div>
          ) : null}
          <div className="page-heading">
            <div>
              <h1>{path === "/" && mounted ? greeting() : names[path]}</h1>
              <p>
                {path === "/"
                  ? mounted ? new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" }).replace(/^./, (c) => c.toUpperCase()) : "\u00a0"
                  : path === "/prospeccao"
                    ? "Sua lista de contatos: um clique abre a mensagem pronta no WhatsApp e você envia."
                  : path === "/clientes"
                    ? "Relacionamentos, serviços e datas de pagamento em um só lugar."
                    : path === "/recebimentos"
                      ? "Acompanhe valores previstos e confirme o que realmente entrou."
                      : path === "/despesas"
                        ? "Seus compromissos financeiros, com vencimentos à vista."
                        : path === "/assinaturas"
                          ? "Entenda quanto suas ferramentas custam e quando renovam."
                          : path === "/equipe"
                            ? "Quem trabalha com você, quanto recebe e quem entra no sistema."
                            : path === "/demandas"
                              ? "Organize entregas do seu jeito. Nenhuma etapa é obrigatória."
                              : path === "/instagram"
                                ? "Métricas e respostas automáticas, no mesmo lugar."
                                : path === "/whatsapp"
                                  ? "Atendimento por regras, quando sua empresa quiser."
                                  : "Seus dados, suas preferências e a conexão da operação."}
              </p>
            </div>
            <div className="heading-actions">
              {path === "/" || financial ? (
                <label className="month-selector">
                  <CalendarDays size={17} />
                  <span className="sr-only">Período</span>
                  <input
                    type="month"
                    min="2020-01"
                    max="2100-12"
                    aria-label="Período"
                    value={month}
                    onChange={(e) => {
                      if (e.target.value) setMonth(e.target.value);
                    }}
                  />
                </label>
              ) : null}
              {(path === "/" || financial) && month !== today().slice(0,7) ? <button className="quiet period-reset" onClick={() => setMonth(today().slice(0,7))}>Mês atual</button> : null}
              <div className="quick-wrapper" hidden={path === "/instagram" || path === "/whatsapp" || path === "/prospeccao" || store.role === "viewer" || store.role === "employee" || (kinds[path] ? store.permissions[kindModule[kinds[path]]] !== "edit" : false)}>
                <button
                  className="primary"
                  disabled={!store.ready || store.busy}
                  aria-expanded={quick}
                  onClick={() =>
                    path !== "/" && path !== "/configuracoes"
                      ? add(kinds[path])
                      : setQuick(!quick)
                  }
                >
                  <Plus size={18} />
                  {path === "/" || path === "/configuracoes"
                    ? "Adicionar"
                    : "Adicionar " + kindLabels[kinds[path]]}
                  {path === "/" || path === "/configuracoes" ? <ChevronDown size={14} /> : null}
                </button>
                {quick ? (
                  <div
                    className="quick-menu"
                    role="group"
                    aria-label="Adicionar registro"
                  >
                    {(
                      [
                        "client",
                        "income",
                        "expense",
                        "subscription",
                        "team",
                        "task",
                      ] as Kind[]
                    ).filter((kind) => store.permissions[kindModule[kind]] === "edit").map((kind) => (
                      <button key={kind} onClick={() => add(kind)}>
                        Adicionar {kindLabels[kind]}
                        <Plus size={14} />
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            </div>
          </div>
          {moneyPaths.includes(path) && canSee(path) ? (
            <nav className="segment-bar" aria-label="Dinheiro">
              {moneyPaths.filter(canSee).map((p) => (
                <Link key={p} href={p} className={path === p ? "active" : ""} aria-current={path === p ? "page" : undefined}>
                  {names[p]}
                </Link>
              ))}
            </nav>
          ) : null}
          {!store.ready && !store.error ? (
            <p className="loading" role="status">
              Abrindo os dados da agência…
            </p>
          ) : null}
          {channelClient && data.clients.find(c=>c.id===channelClient) ? <ClientChannelsPanel client={data.clients.find(c=>c.id===channelClient)!} onClose={()=>setChannelClient(null)}/> : null}
          {selectedClient && data.clients.find(c=>c.id===selectedClient) ? <ClientOverview data={data} client={data.clients.find(c=>c.id===selectedClient)!} month={month} onClose={()=>setSelectedClient(null)} disabled={store.busy || !store.ready || store.role === "viewer"} onStatus={(task,status)=>update("tasks",{...task,status})} onAdd={()=>{setSelectedClient(null);setEditing({kind:"task",initialClientId:selectedClient});}} onNewContent={()=>{setSelectedClient(null);setEditing({kind:"task",initialContent:true,initialPostDate:today(),initialClientId:selectedClient});}} onOpenTask={(task)=>{setSelectedClient(null);setEditing({kind:"task",record:task});}}/> : null}
          {!canSee(path) ? (
            <Empty
              title="Sem acesso a esta área"
              description="Seu cargo não inclui esta área. Peça ao dono para liberar, se precisar."
            />
          ) : path === "/" ? (
            <Dashboard
              data={data}
              month={month}
              setMonth={setMonth}
              add={add}
              goto={goto}
              settle={settle}
              pay={payPart}
              unpay={unpayPart}
              editTask={(task) => setEditing({ kind: "task", record: task })}
              updateTask={(task) => update("tasks", task)}
              newContent={(clientId) => setEditing({ kind: "task", initialContent: true, initialPostDate: today(), ...(clientId ? { initialClientId: clientId } : {}) })}
              openClient={(id) => setSelectedClient(id)}
            />
          ) : path === "/whatsapp" ? (
            <WhatsAppArea />
          ) : path === "/instagram" ? (
            <InstagramArea />
          ) : path === "/configuracoes" ? (
            <Preferences />
          ) : (
            <>
              <div className="list-toolbar" hidden={path === "/prospeccao"}>
                <label className="search">
                  <Search size={17} />
                  <span className="sr-only">Buscar nesta área</span>
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={"Buscar " + names[path].toLowerCase() + "…"}
                  />
                </label>
                <div className="filter-actions">
                  {financial ? (
                    <>
                      <label>
                        <span className="sr-only">Status do pagamento</span>
                        <select
                          aria-label="Status do pagamento"
                          value={store.filter}
                          onChange={(e) => store.setFilter(e.target.value)}
                        >
                          <option value="all">Todos os status</option>
                          <option value="unpaid">Em aberto</option>
                          <option value="pending">A vencer</option>
                          <option value="overdue">Atrasados</option>
                          <option value="paid">Confirmados</option>
                        </select>
                      </label>
                      <label>
                        <span className="sr-only">Categoria</span>
                        <select
                          aria-label="Categoria"
                          value={category}
                          onChange={(e) => setCategory(e.target.value)}
                        >
                          <option value="all">Todas as categorias</option>
                          {[
                            ...new Set(
                              ledger.map((e) => e.category || "Outros"),
                            ),
                          ].map((c) => (
                            <option key={c}>{c}</option>
                          ))}
                        </select>
                      </label>
                      <button
                        className="quiet"
                        onClick={() =>
                          download(
                            exportCsv(archived ? archiveEntries : rows),
                            "alta-captura-" + type + "-" + (archived ? "arquivados" : month) + ".csv",
                            "text/csv;charset=utf-8",
                          )
                        }
                      >
                        <Download size={16} />
                        Exportar
                      </button>
                    </>
                  ) : null}
                  <label className="archive-toggle">
                    <input
                      type="checkbox"
                      checked={archived}
                      onChange={(e) => setArchived(e.target.checked)}
                    />
                    Arquivados
                  </label>
                </div>
              </div>
              {(search.trim() || store.filter !== "all" && financial || category !== "all" || archived || (path === "/demandas" && (taskScope !== "all" || deliveryClient !== "all" || deliveryAssignee !== "all"))) ? (
                <div className="search-feedback" role="status">
                  <span>{search.trim() ? <>Busca: <strong>{search.trim()}</strong></> : "Visualização filtrada"}{archived ? " · Registros arquivados" : ""}</span>
                  <button onClick={() => {setSearch("");store.setFilter("all");setCategory("all");setArchived(false);setTaskScope("all");setDeliveryClient("all");setDeliveryAssignee("all");}}><X size={14}/>Limpar busca e filtros</button>
                </div>
              ) : null}
              {financial && !archived ? (
                <section className="finance-summary" aria-label="Resumo dos vencimentos do mês">
                  {[
                    {label:"Confirmados",filter:"paid",items:ledger.filter(e=>e.type===type&&Boolean(e.paidDate))},
                    {label:"Em aberto",filter:"unpaid",items:ledger.filter(e=>e.type===type&&!e.paidDate)},
                    {label:"Vencidos",filter:"overdue",items:ledger.filter(e=>e.type===type&&!e.paidDate&&e.dueDate<today()&&(e.dueDate.startsWith(month)||priorLate.some(p=>p.id===e.id)))}
                  ].map(item=><button key={item.filter} aria-pressed={store.filter===item.filter} onClick={()=>store.setFilter(store.filter===item.filter?"all":item.filter)}><span>{item.label}<ArrowUpRight size={14}/></span><strong>{money(item.items.reduce((sum,e)=>sum+(item.filter==="paid"?e.amount:remaining(e)),0))}</strong><small>{item.items.length} {item.items.length===1?"lançamento":"lançamentos"}</small></button>)}
                </section>
              ) : null}
              {financial ? (
                <Panel
                  title={
                    type === "income"
                      ? (archived ? "Recebimentos arquivados" : "Recebimentos do período")
                      : (archived ? "Despesas arquivadas" : "Despesas do período")
                  }
                  description={archived ? "Registros arquivados · todos os períodos" : "Vencimentos de " + monthLabel(month) + " · valores em reais"}
                  action={
                    <span className="total">
                      {money((archived ? archiveEntries : rows).reduce((sum, e) => sum + e.amount, 0))}
                    </span>
                  }
                >
                  <FinanceList
                    pay={payPart}
                    unpay={unpayPart}
                    rows={
                      archived
                        ? archiveEntries.map((e) => ({
                            ...e,
                            origin: "entry" as const,
                          }))
                        : rows
                    }
                    data={data}
                    settle={settle}
                    edit={(record) =>
                      setEditing({
                        kind: type === "income" ? "income" : "expense",
                        record,
                      })
                    }
                    archive={(record) => archive("entries", record)}
                    busy={store.busy}
                  />
                  {!rows.length && !archived ? (
                    <Empty
                      title="Tudo começa com um lançamento"
                      description="Registre um valor e uma data. Os detalhes podem ficar para depois."
                      action={firstAction}
                    />
                  ) : null}
                </Panel>
              ) : path === "/prospeccao" ? (
                <Prospecting data={data} busy={store.busy || !store.ready} canEdit={store.role === "admin" || store.backend !== "cloud"} commit={commit} notify={store.notify} workspaceId={store.workspaceId} cloud={store.backend === "cloud" && !store.demo} />
              ) : path === "/clientes" ? (
                <div className="record-grid">
                  {(() => {
                    const [on, off] = splitPaused<(typeof data.clients)[number]>(data.clients.filter(
                      (c) =>
                        Boolean(c.archived) === archived &&
                        matches([c.name, c.service, c.email, c.phone].filter(Boolean).join(" ")),
                    ));
                    const card = (c: (typeof data.clients)[number]) => (

                      <article className={"record-card" + (c.active === false && !c.archived ? " is-paused" : "")} key={c.id}>
                        <div className="record-top">
                          <span className="avatar gold-avatar">
                            {initials(c.name)}
                          </span>
                          <span
                            className={
                              "badge status " +
                              (c.archived ? "archived" : c.active === false ? "paused" : "active-status")
                            }
                          >
                            {c.archived
                              ? "Arquivado"
                              : c.active === false
                                ? "Pausado"
                                : "Ativo"}
                          </span>
                        </div>
                        <h2>{c.name}</h2>
                        <p className="record-subtitle">
                          {c.service || "Serviço ainda não definido"}
                        </p>
                        <div className="record-values">
                          <div>
                            <span>Mensalidade</span>
                            <strong>
                              {c.monthlyFee ? money(c.monthlyFee) : "A definir"}
                            </strong>
                          </div>
                          <div>
                            <span>Vencimento</span>
                            <strong>
                              {c.dueDay ? "Dia " + c.dueDay : "A definir"}
                            </strong>
                          </div>
                        </div>
                        {c.monthlyDeliverables ? (() => {
                          const thisMonth = today().slice(0, 7);
                          const done = deliveredInMonth(data, c.id, thisMonth);
                          return (
                            <div className={"deliverables" + (done >= c.monthlyDeliverables ? " complete" : "")}>
                              <span>Conteúdos do mês</span>
                              <strong>{done} de {c.monthlyDeliverables} postados</strong>
                              <div className="partial-bar" aria-hidden="true"><span style={{ width: Math.min(100, (done / c.monthlyDeliverables) * 100) + "%" }} /></div>
                            </div>
                          );
                        })() : null}
                        <button className="quiet client-channels-button" onClick={() => setChannelClient(c.id)}>Instagram e WhatsApp de {c.name} <ArrowUpRight size={15}/></button>
                        <button className="quiet" aria-label={"Abrir ficha de " + c.name} onClick={() => setSelectedClient(c.id)}>Abrir ficha <ArrowUpRight size={15}/></button>
                        {c.email ? (
                          <p className="record-email">{c.email}</p>
                        ) : null}
                        <div className="record-footer">
                          <button
                            className="text-button"
                            onClick={() =>
                              setEditing({ kind: "client", record: c })
                            }
                          >
                            Editar cliente <ArrowRight size={15} />
                          </button>
                          <div className="record-actions">
                          {!c.archived && canEditModule("clientes") ? (
                            <button className="quiet toggle-active" onClick={() => void toggleActive("clients", c, c.name)} disabled={store.busy}>
                              {c.active === false ? <Play size={15} /> : <Pause size={15} />}
                              {c.active === false ? "Reativar" : "Pausar"}
                            </button>
                          ) : null}
                          <button
                            className="icon-button"
                            onClick={() => void archive("clients", c)}
                            disabled={store.busy}
                            aria-label={
                              (c.archived ? "Restaurar " : "Arquivar ") + c.name
                            }
                          >
                            <Archive size={17} />
                          </button>
                          </div>
                        </div>
                      </article>
                    
                    );
                    return (
                      <>
                        {on.map(card)}
                        {off.length ? (
                          <h3 className="record-section-title">
                            Pausados <span>{off.length}</span>
                            <small>A mensalidade deles não entra nas previsões enquanto estiverem pausados.</small>
                          </h3>
                        ) : null}
                        {off.map(card)}
                      </>
                    );
                  })()}
                  {!data.clients.some(
                    (c) =>
                      Boolean(c.archived) === archived &&
                      matches([c.name, c.service, c.email, c.phone].filter(Boolean).join(" ")),
                  ) ? (
                    <Empty
                      title="Um espaço para seus clientes"
                      description="Comece pelo nome. Serviço e pagamentos podem ser adicionados depois."
                      action={firstAction}
                    />
                  ) : null}
                </div>
              ) : path === "/assinaturas" ? (
                <>
                  <div className="mini-metrics">
                    <div>
                      <span>Custo mensal equivalente</span>
                      <strong>{money(monthlySubscriptions(data))}</strong>
                      <small>
                        Anuais divididas por 12. Não é o desembolso do mês.
                      </small>
                    </div>
                    <div>
                      <span>Assinaturas ativas</span>
                      <strong>
                        {
                          data.subscriptions.filter(
                            (s) => !s.archived && s.active !== false,
                          ).length
                        }
                      </strong>
                      <small>
                        {data.subscriptions.filter((s) => !s.archived && s.active === false).length
                          ? data.subscriptions.filter((s) => !s.archived && s.active === false).length + " pausada(s), fora do custo"
                          : "Ferramentas da operação"}
                      </small>
                    </div>
                    <div>
                      <span>A pagar nos próximos 30 dias</span>
                      <strong>{money(subscriptionForecast.total)}</strong>
                      <small>{subscriptionForecast.entries.length} cobranças em aberto · de hoje até {dateLabel(subscriptionForecast.until)}. Não inclui atrasados.</small>
                    </div>
                  </div>
                  <div className="record-grid">
                    {(() => {
                      const list = data.subscriptions
                        .filter((s) => Boolean(s.archived) === archived && matches(s.name))
                        .sort((a,b)=>(nextRenewal(a)||"9999").localeCompare(nextRenewal(b)||"9999") || a.name.localeCompare(b.name,"pt-BR"));
                      const [on, off] = splitPaused<Subscription>(list);
                      const card = (s: Subscription) => {
                        const paused = s.active === false;
                        return (
                        <article key={s.id} className={"record-card" + (paused ? " is-paused" : "")}>
                          <div className="record-top">
                            <span className="app-icon">
                              <Layers size={23} />
                            </span>
                            <span className={"badge status " + (s.archived ? "archived" : paused ? "paused" : "active-status")}>
                              {s.archived ? "Arquivada" : paused ? "Pausada" : "Ativa"}
                            </span>
                          </div>
                          <h2>{s.name}</h2>
                          <p className="record-subtitle">
                            {s.frequency === "yearly" ? "Anual" : "Mensal"} · {s.category || "Software"}
                          </p>
                          <div className="record-values">
                            <div>
                              <span>Valor da cobrança</span>
                              <strong>{money(s.amount)}</strong>
                            </div>
                            <div>
                              <span>{paused ? "Cobrança" : "Próxima renovação"}</span>
                              <strong>{paused ? "Pausada" : nextRenewal(s) ? dateLabel(nextRenewal(s)!) : "Sem previsão"}</strong>
                            </div>
                          </div>
                          {paused ? <p className="paused-note">Fora dos custos e das previsões enquanto estiver pausada.</p> : null}
                          <div className="record-footer">
                            <button
                              className="text-button"
                              onClick={() =>
                                setEditing({ kind: "subscription", record: s })
                              }
                            >
                              Editar <ArrowRight size={15} />
                            </button>
                            <div className="record-actions">
                              {!s.archived && canEditModule("financeiro") ? (
                                <button
                                  className="quiet toggle-active"
                                  onClick={() => void toggleActive("subscriptions", s, s.name)}
                                  disabled={store.busy}
                                >
                                  {paused ? <Play size={15} /> : <Pause size={15} />}
                                  {paused ? "Reativar" : "Pausar"}
                                </button>
                              ) : null}
                              <button
                                className="icon-button"
                                onClick={() => void archive("subscriptions", s)}
                                disabled={store.busy}
                                aria-label={
                                  (s.archived ? "Restaurar " : "Arquivar ") +
                                  s.name
                                }
                              >
                                <Archive size={17} />
                              </button>
                            </div>
                          </div>
                        </article>
                        );
                      };
                      return (
                        <>
                          {on.map(card)}
                          {off.length ? (
                            <h3 className="record-section-title">
                              Pausadas <span>{off.length}</span>
                              <small>Não entram no custo mensal nem nas despesas previstas.</small>
                            </h3>
                          ) : null}
                          {off.map(card)}
                        </>
                      );
                    })()}
                    {!data.subscriptions.some(
                      (s) =>
                        Boolean(s.archived) === archived && matches(s.name),
                    ) ? (
                      <Empty
                        title="Quanto custa manter a agência?"
                        description="Cadastre softwares, hospedagem e outras assinaturas. Os vencimentos aparecem nas despesas."
                        action={firstAction}
                      />
                    ) : null}
                  </div>
                </>
              ) : path === "/equipe" ? (
                <TeamAccessProvider>
                <TeamInvite />
                <div className="record-grid">
                  {(() => {
                    const [on, off] = splitPaused<TeamMember>(data.team.filter(
                      (t) =>
                        Boolean(t.archived) === archived &&
                        matches(t.name + " " + (t.role || "")),
                    ));
                    const card = (t: TeamMember) => (

                      <article className={"record-card" + (t.active === false && !t.archived ? " is-paused" : "")} key={t.id}>
                        <div className="record-top">
                          <span className="avatar teal-avatar">
                            {initials(t.name)}
                          </span>
                          <span className={"badge status " + (t.archived ? "archived" : t.active === false ? "paused" : "active-status")}>{t.archived ? "Arquivado" : t.active === false ? "Inativo" : "Ativo"}</span>
                        </div>
                        <h2>{t.name}</h2>
                        <p className="record-subtitle">
                          {[t.role || "Função a definir", t.type].filter(Boolean).join(" · ")}
                        </p>
                        <div className="record-values">
                          <div>
                            <span>Pagamento previsto</span>
                            <strong>
                              {t.amount ? money(t.amount) : "A definir"}
                            </strong>
                          </div>
                          <div>
                            <span>Vencimento</span>
                            <strong>
                              {t.dueDay ? "Dia " + t.dueDay : "A definir"}
                            </strong>
                          </div>
                        </div>
                        <PersonAccess person={t} />
                        <div className="record-footer">
                          <button
                            className="text-button"
                            onClick={() =>
                              setEditing({ kind: "team", record: t })
                            }
                          >
                            Editar pessoa <ArrowRight size={15} />
                          </button>
                          <div className="record-actions">
                          {!t.archived && canEditModule("equipe") ? (
                            <button className="quiet toggle-active" onClick={() => void toggleActive("team", t, t.name)} disabled={store.busy}>
                              {t.active === false ? <Play size={15} /> : <Pause size={15} />}
                              {t.active === false ? "Reativar" : "Pausar"}
                            </button>
                          ) : null}
                          <button
                            className="icon-button"
                            onClick={() => void archive("team", t)}
                            disabled={store.busy}
                            aria-label={
                              (t.archived ? "Restaurar " : "Arquivar ") + t.name
                            }
                          >
                            <Archive size={17} />
                          </button>
                          </div>
                        </div>
                      </article>
                    
                    );
                    return (
                      <>
                        {on.map(card)}
                        {off.length ? (
                          <h3 className="record-section-title">
                            Inativos <span>{off.length}</span>
                            <small>O pagamento deles não entra nas despesas previstas.</small>
                          </h3>
                        ) : null}
                        {off.map(card)}
                      </>
                    );
                  })()}
                  {!data.team.some(
                    (t) =>
                      Boolean(t.archived) === archived &&
                      matches(t.name + " " + (t.role || "")),
                  ) ? (
                    <Empty
                      title="Quem faz a agência acontecer"
                      description="Funcionários e prestadores, com os dados que você precisa hoje."
                      action={firstAction}
                    />
                  ) : null}
                </div>
                <TeamAccess />
                </TeamAccessProvider>
              ) : path === "/demandas" ? (
                <div className="delivery-area">
                  <div className="delivery-toolbar">
                    <div className="delivery-view-switch" role="group" aria-label="Visualização das demandas">
                      <button aria-pressed={deliveryView === "calendar"} onClick={()=>setDeliveryView("calendar")}>Calendário</button>
                      <button aria-pressed={deliveryView === "board"} onClick={()=>setDeliveryView("board")}>Quadro</button>
                      <button aria-pressed={deliveryView === "list"} onClick={()=>setDeliveryView("list")}>Lista</button>
                    </div>
                    <label className="field">Filtrar por cliente<select value={deliveryClient} onChange={event=>setDeliveryClient(event.target.value)}><option value="all">Todos os clientes</option><option value="internal">Demandas internas</option>{data.clients.filter(client=>!client.archived || client.id===deliveryClient || data.tasks.some(t=>!t.archived && t.clientId===client.id)).map(client=><option key={client.id} value={client.id}>{client.name}{client.archived ? " (arquivado)" : ""}</option>)}</select></label>
                    <label className="field">Filtrar por responsável<select value={deliveryAssignee} onChange={event=>setDeliveryAssignee(event.target.value)}><option value="all">Toda a equipe</option><option value="unassigned">Sem responsável</option>{data.team.filter(person=>!person.archived || person.id===deliveryAssignee || data.tasks.some(t=>!t.archived && t.assigneeId===person.id)).map(person=><option key={person.id} value={person.id}>{person.name}{person.archived ? " (arquivado)" : ""}</option>)}</select></label>
                  </div>
                <div className="delivery-filters" role="group" aria-label="Filtrar entregas">
                  {([["all","Todas"],["today","Hoje"],["overdue","Atrasadas"],["unplanned","Sem prazo"]] as const).map(([scope,label])=><button key={scope} aria-pressed={taskScope===scope} onClick={()=>setTaskScope(scope)}>{label}<span>{searchedTasks.filter(t=>matchesDeliveryScope(t,scope,today())).length}</span></button>)}
                </div>

                {deliveryView === "calendar" ? <ContentCalendar data={data} tasks={searchedTasks} canEdit={store.permissions.demandas === "edit" && store.role !== "viewer"} busy={store.busy || !store.ready} onEdit={task=>setEditing({kind:"task",record:task})} onAdd={(postDate)=>setEditing({kind:"task",initialContent:true,initialPostDate:postDate,...(deliveryClient !== "all" && deliveryClient !== "internal" ? {initialClientId:deliveryClient} : {})})} onUpdate={task=>update("tasks",task)}/> : deliveryView === "list" ? <DeliveryList data={data} tasks={visibleTasks} disabled={store.busy || !store.ready || store.role === "viewer"} onEdit={task=>setEditing({kind:"task",record:task})} onStatus={(task,status)=>update("tasks",{...task,status})}/> : <div className="task-board">
                  {(["todo", "doing", "done"] as const).map((state) => (
                    <section className={"task-column " + state} key={state}>
                      <div className="column-title">
                        <h2>{badgeLabels[state]}</h2>
                        <span>
                          {
                            visibleTasks.filter(t=>t.status===state).length
                          }
                        </span>
                      </div>
                      {visibleTasks.filter(t=>t.status===state).sort(orderDeliveries)
                        .map((t) => (
                          <article className="task-card" key={t.id} data-overdue={t.status !== "done" && Boolean(t.dueDate && t.dueDate < today())}>
                            <p className="task-client">
                              {data.clients.find((c) => c.id === t.clientId)
                                ?.name || "Demanda interna"}
                            </p>
                            <button
                              className="task-title"
                              onClick={() =>
                                setEditing({ kind: "task", record: t })
                              }
                            >
                              {t.title}
                            </button>
                            <div className="task-meta">
                              {t.status !== "done" && t.dueDate && t.dueDate <= today() ? <span className="deadline-badge">{t.dueDate === today() ? "Hoje" : "Atrasada"}</span> : null}
                              {t.dueDate ? (
                                <span>
                                  <CalendarDays size={13} />
                                  {dateLabel(t.dueDate)}
                                </span>
                              ) : (
                                <span>Sem prazo definido</span>
                              )}
                              <span>
                                {data.team
                                  .find((p) => p.id === t.assigneeId)
                                  ?.name.split(" ")[0] || "Sem responsável"}
                              </span>
                            </div>
                            <div className="task-actions">
                              {!t.archived ? <button className="complete-task" aria-label={(t.status === "done" ? "Reabrir demanda " : "Concluir demanda ") + t.title} disabled={store.busy || !store.ready} onClick={()=>void update("tasks",{...t,status:t.status === "done" ? "todo" : "done"})}><Check size={15}/>{t.status === "done" ? "Reabrir" : "Concluir"}</button> : null}
                              <select
                                aria-label={"Status de " + t.title}
                                value={t.status}
                                onChange={(e) =>
                                  void update("tasks", {
                                    ...t,
                                    status: e.target.value as Task["status"],
                                  })
                                }
                                disabled={store.busy}
                              >
                                <option value="todo">A fazer</option>
                                <option value="doing">Em andamento</option>
                                <option value="done">Concluído</option>
                              </select>
                              <button
                                className="icon-button"
                                aria-label={
                                  (t.archived ? "Restaurar " : "Arquivar ") +
                                  t.title
                                }
                                onClick={() => void archive("tasks", t)}
                                disabled={store.busy}
                              >
                                <Archive size={15} />
                              </button>
                            </div>
                          </article>
                        ))}
                      <button className="add-task" onClick={() => add("task",state)} disabled={store.busy || !store.ready}>
                        <Plus size={15} />
                        Adicionar tarefa
                      </button>
                    </section>
                  ))}
                </div>}
                </div>
              ) : null}
            </>
          )}
          <footer className="app-footer">
            <span>Alta OS · Alta Captura</span>
            <span>
              {!store.ready
                ? "Dados indisponíveis"
                : store.demo
                  ? "Exemplo temporário"
                  : store.backend === "cloud"
                    ? "Salvo no workspace"
                    : "Dados salvos neste navegador"}{" "}
              · BRL
            </span>
          </footer>
        </main>
      </div>
      {editing ? (
        <RecordModal
          editing={editing}
          data={data}
          close={() => setEditing(null)}
          save={async (kind, record) => {
            const group = collection[kind],
              exists = data[group].some((r) => r.id === record.id);
            const next = {
              ...data,
              [group]: exists
                ? data[group].map((r) => (r.id === record.id ? record : r))
                : [...data[group], record],
            } as Data;
            if (await commit(next)) setEditing(null);
          }}
          busy={store.busy}
        />
      ) : null}
    </div>
  );
}
function greeting() {
  const hour = new Date().getHours();
  return hour < 12 ? "Bom dia" : hour < 18 ? "Boa tarde" : "Boa noite";
}
const MISSION_ICON: Record<Mission["kind"], ComponentType<{ size?: number }>> = {
  charge: ArrowDownLeft,
  "client-changes": PencilLine,
  "post-today": Send,
  "late-task": Clock,
  pay: ArrowUpRight,
  "send-approval": Send,
  "today-task": FolderCheck,
  "receive-today": ArrowDownLeft,
  "plan-client": CalendarDays,
  assign: UserRound,
  meeting: Users,
  prospect: Target,
};
function MissionsPanel({
  missions,
  data,
  busy,
  canEdit,
  settle,
  editTask,
  updateTask,
  newContent,
  chips,
  goto,
  pay,
}: {
  goto: (url: string) => void;
  pay: (entry: ScheduledEntry, amount: number, date: string) => Promise<void>;
  missions: Mission[];
  data: Data;
  busy: boolean;
  canEdit: boolean;
  settle: (entry: ScheduledEntry) => Promise<void>;
  editTask: (task: Task) => void;
  updateTask: (task: Task) => Promise<boolean>;
  newContent: (clientId?: string) => void;
  chips: ReactNode;
}) {
  const day = today();
  const key = "missoes-puladas-" + day;
  const [skipped, setSkipped] = useState<string[]>([]),
    [partOpen, setPartOpen] = useState<string | null>(null),
    [partError, setPartError] = useState("");
  useEffect(() => {
    try {
      setSkipped(JSON.parse(localStorage.getItem(key) || "[]"));
    } catch {}
  }, [key]);
  const skip = (id: string) => {
    const next = [...skipped, id];
    setSkipped(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {}
  };
  const list = missions.filter((m) => !skipped.includes(m.id));
  const urgent = list.filter((m) => m.urgent).length;
  return (
    <section className={"missions-panel " + (list.length ? "has-alerts" : "all-clear")} aria-label="Missões do dia">
      <div className="attention-head">
        <span className="attention-icon">{list.length ? <AlertCircle size={20} /> : <CheckCircle2 size={20} />}</span>
        <div>
          <strong>{list.length ? "Missões de hoje" : "Tudo feito por hoje"}{list.length ? <em className="count">{list.length}</em> : null}</strong>
          <span>
            {list.length
              ? (urgent ? urgent + " urgente" + (urgent > 1 ? "s" : "") + " · " : "") + "resolva de cima para baixo"
              : "Nada urgente para cobrar, postar, pagar ou ajustar. Agência em dia."}
          </span>
        </div>
        {chips}
      </div>
      {list.length ? (
        <ol className="missions-list">
          {list.slice(0, 12).map((m) => (
            <li key={m.id} className={"mission " + m.kind + (m.urgent ? " urgent" : "")}>
              <span className="mission-icon" aria-hidden="true">{(() => { const I = MISSION_ICON[m.kind]; return <I size={17} />; })()}</span>
              <div className="mission-text">
                <strong>{m.title}</strong>
                <small>{m.detail}</small>
              </div>
              <div className="mission-actions">
                {m.kind === "charge" && m.entry ? (
                  <a className="quiet" href={whatsappUrl(m.client?.phone, chargeMessage(m.entry, m.client, day))} target="_blank" rel="noopener noreferrer">
                    Cobrar no WhatsApp
                  </a>
                ) : null}
                {(m.kind === "charge" || m.kind === "receive-today") && m.entry && canEdit ? (
                  <button className="primary small" disabled={busy} onClick={() => void settle(m.entry!)}>Recebi tudo</button>
                ) : null}
                {m.kind === "pay" && m.entry && canEdit ? (
                  <button className="primary small" disabled={busy} onClick={() => void settle(m.entry!)}>Paguei tudo</button>
                ) : null}
                {(m.kind === "pay" || m.kind === "charge" || m.kind === "receive-today") && m.entry && canEdit ? (
                  <button className="quiet" disabled={busy} aria-expanded={partOpen === m.id} onClick={() => { setPartError(""); setPartOpen(partOpen === m.id ? null : m.id); }}>
                    {m.kind === "pay" ? "Paguei parte" : "Recebi parte"}
                  </button>
                ) : null}
                {m.kind === "post-today" && m.task && canEdit ? (
                  <button className="primary small" disabled={busy} onClick={() => void updateTask({ ...m.task!, stage: "postado", status: "done" })}>Postado ✓</button>
                ) : null}
                {(m.kind === "late-task" || m.kind === "today-task") && m.task && m.task.kind !== "content" && canEdit ? (
                  <button className="primary small" disabled={busy} onClick={() => void updateTask({ ...m.task!, status: "done" })}>Concluir ✓</button>
                ) : null}
                {m.kind === "plan-client" && canEdit ? (
                  <button className="primary small" disabled={busy} onClick={() => newContent(m.client?.id)}>Novo conteúdo</button>
                ) : null}
                {m.kind === "prospect" || m.kind === "meeting" ? (
                  <button className="primary small" onClick={() => goto("/prospeccao")}>{m.kind === "prospect" ? "Abrir fila" : "Abrir"}</button>
                ) : null}
                {m.task ? (
                  <button className="quiet" disabled={busy} onClick={() => editTask(m.task!)}>Abrir</button>
                ) : null}
                <button className="text-button mission-skip" onClick={() => skip(m.id)} aria-label={"Pular hoje: " + m.title}>Pular hoje</button>
              </div>
              {partOpen === m.id && m.entry ? (
                <form
                  className="partial-form mission-part"
                  onSubmit={async (ev) => {
                    ev.preventDefault();
                    const f = new FormData(ev.currentTarget);
                    setPartError("");
                    try {
                      await pay(m.entry!, parseMoney(String(f.get("amount") || "")), String(f.get("date") || ""));
                      setPartOpen(null);
                    } catch (err) {
                      setPartError(err instanceof Error ? err.message : "Confira o valor.");
                    }
                  }}
                >
                  <label className="field">Valor {m.kind === "pay" ? "pago" : "recebido"} agora<input name="amount" inputMode="decimal" placeholder={"Falta " + money(remaining(m.entry))} required autoFocus /></label>
                  <label className="field">Data<input name="date" type="date" defaultValue={day} max={day} required /></label>
                  <div className="partial-form-actions">
                    <button className="primary small" disabled={busy}>Registrar parte</button>
                    <button type="button" className="quiet" onClick={() => setPartOpen(null)}>Cancelar</button>
                  </div>
                  {partError ? <p role="alert">{partError}</p> : null}
                </form>
              ) : null}
            </li>
          ))}
        </ol>
      ) : null}
      {list.length > 12 ? <p className="attention-more">E mais {list.length - 12}. Resolva as de cima primeiro.</p> : null}
      {skipped.length ? (
        <button className="text-button attention-more" onClick={() => { setSkipped([]); try { localStorage.removeItem(key); } catch {} }}>
          Mostrar as {skipped.length} puladas hoje
        </button>
      ) : null}
    </section>
  );
}
function ApprovalShare({ task, data }: { task: Task; data: Data }) {
  const store = useData();
  const [url, setUrl] = useState(""),
    [msg, setMsg] = useState(""),
    [busy, setBusy] = useState(false);
  if (store.backend !== "cloud" || store.demo) return null;
  const client = data.clients.find((c) => c.id === task.clientId);
  const phone = (client?.phone || "").replace(/\D/g, "").slice(0, 13);
  const text = (link: string) =>
    "Olá" + (client?.name ? ", " + client.name.split(" - ")[0] : "") + "! Segue o conteúdo \"" + task.title + "\" para aprovação: " + link;
  async function generate(renew = false) {
    setBusy(true);
    setMsg("");
    try {
      const { createApprovalLink } = await import("@/lib/cloud");
      const r = await createApprovalLink(store.workspaceId, task.id, renew);
      setUrl(r.url);
      try {
        await navigator.clipboard.writeText(r.url);
        setMsg(renew ? "Novo link copiado. O anterior deixou de valer." : "Link copiado. Vale por 30 dias.");
      } catch {
        setMsg("Link pronto. Copie abaixo.");
      }
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Não foi possível gerar o link.");
    } finally {
      setBusy(false);
    }
  }
  const last = task.approvals?.[task.approvals.length - 1];
  return (
    <div className="approval-share">
      <strong>Aprovação do cliente</strong>
      {last ? (
        <p className={"approval-result " + last.decision}>
          {last.decision === "approved" ? "✓ Aprovado por " : "Ajuste pedido por "}
          {last.name} · {new Date(last.at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}
          {last.comment ? <span className="approval-comment">“{last.comment}”</span> : null}
        </p>
      ) : (
        <p className="settings-hint">O cliente abre o link no celular, vê o arquivo e a legenda, e aprova ou pede ajuste. Sem senha.</p>
      )}
      <div className="approval-share-actions">
        <button type="button" className="quiet" disabled={busy} onClick={() => void generate(false)}>
          {url ? "Copiar link de novo" : "Gerar link de aprovação"}
        </button>
        {url ? (
          <a className="quiet" href={"https://wa.me/" + (phone.length >= 10 ? (phone.length <= 11 ? "55" + phone : phone) : "") + "?text=" + encodeURIComponent(text(url))} target="_blank" rel="noopener noreferrer">
            Enviar no WhatsApp
          </a>
        ) : null}
        {url ? (
          <button type="button" className="text-button" disabled={busy} onClick={() => void generate(true)}>
            Gerar link novo
          </button>
        ) : null}
      </div>
      {url ? <input className="approval-url" readOnly value={url} onFocus={(e) => e.currentTarget.select()} aria-label="Link de aprovação" /> : null}
      {msg ? <p role="status" className="settings-hint">{msg}</p> : null}
      {task.approvals && task.approvals.length > 1 ? (
        <details>
          <summary>Histórico do cliente ({task.approvals.length})</summary>
          <ul className="approval-log">
            {task.approvals.slice().reverse().map((a) => (
              <li key={a.id}>
                <strong>{a.decision === "approved" ? "Aprovado" : "Ajuste"}</strong> · {a.name} · {new Date(a.at).toLocaleDateString("pt-BR")}
                {a.comment ? <p>{a.comment}</p> : null}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  );
}
function ContentCalendar({
  data,
  tasks,
  canEdit,
  busy,
  onEdit,
  onAdd,
  onUpdate,
}: {
  data: Data;
  tasks: Task[];
  canEdit: boolean;
  busy: boolean;
  onEdit: (task: Task) => void;
  onAdd: (postDate?: string) => void;
  onUpdate: (task: Task) => Promise<boolean>;
}) {
  const now = today();
  const days = Array.from({ length: 14 }, (_, i) => new Date(Date.parse(now + "T12:00:00Z") + i * 864e5).toISOString().slice(0, 10));
  const open = tasks.filter((t) => t.status !== "done" || (t.kind === "content" && t.stage !== "postado"));
  const late = open.filter((t) => (workDate(t) || "9999") < now);
  const undated = open.filter((t) => !workDate(t));
  const done = tasks.filter((t) => t.status === "done" && (workDate(t) || "") >= days[0] && (workDate(t) || "") <= days[13]);
  const weekday = (d: string) => new Date(d + "T12:00:00Z").toLocaleDateString("pt-BR", { weekday: "short", timeZone: "UTC" }).replace(".", "");
  const card = (t: Task) => {
    const client = data.clients.find((c) => c.id === t.clientId)?.name;
    const person = data.team.find((p) => p.id === t.assigneeId)?.name;
    const total = t.checklist?.length || 0,
      checked = t.checklist?.filter((c) => c.done).length || 0;
    const next = t.kind === "content" ? nextStage(t.stage) : null;
    return (
      <article key={t.id} className={"content-card " + (t.kind === "content" ? "is-content stage-" + (t.stage || "ideia") : "is-task")}>
        <button className="content-main" onClick={() => onEdit(t)} aria-label={"Abrir " + t.title}>
          <span className="content-meta">
            {t.kind === "content" ? <span className="content-format">{t.format || "Conteúdo"}</span> : <span className="content-format task">Tarefa</span>}
            {client ? <span>{client}</span> : <span>Interna</span>}
          </span>
          <strong>{t.title}</strong>
          <span className="content-foot">
            {t.kind === "content" ? <span className={"stage-pill stage-" + (t.stage || "ideia")}>{stageLabel(t.stage)}</span> : <span className={"badge " + t.status}>{badgeLabels[t.status]}</span>}
            {person ? <span>{person}</span> : <span className="muted">Sem responsável</span>}
            {total ? <span>✓ {checked}/{total}</span> : null}
            {t.approvals?.length ? (
              t.approvals[t.approvals.length - 1].decision === "approved" ? <span className="client-ok">Cliente aprovou</span> : <span className="client-changes">Cliente pediu ajuste</span>
            ) : null}
          </span>
          {t.approvals?.length && t.approvals[t.approvals.length - 1].decision === "changes" && t.approvals[t.approvals.length - 1].comment ? (
            <span className="client-feedback">“{t.approvals[t.approvals.length - 1].comment}”</span>
          ) : null}
        </button>
        {canEdit && t.kind === "content" && next ? (
          <button className="quiet next-stage" disabled={busy} onClick={() => void onUpdate({ ...t, stage: next, status: statusForStage(next) })}>
            Avançar para {stageLabel(next)} →
          </button>
        ) : null}
        {canEdit && t.kind !== "content" && t.status !== "done" ? (
          <button className="quiet next-stage" disabled={busy} onClick={() => void onUpdate({ ...t, status: "done" })}>
            Concluir ✓
          </button>
        ) : null}
      </article>
    );
  };
  return (
    <div className="content-calendar">
      <div className="calendar-legend">
        {STAGES.map((st) => (
          <span key={st.key} className={"stage-pill stage-" + st.key}>{st.label}</span>
        ))}
        {canEdit ? (
          <button className="primary small" onClick={() => onAdd(now)} disabled={busy}>
            <Plus size={15} /> Novo conteúdo
          </button>
        ) : null}
      </div>
      {late.length ? (
        <section className="calendar-day late">
          <h3>Atrasados <span>{late.length}</span></h3>
          <div className="calendar-items">{late.sort(orderByWork).map(card)}</div>
        </section>
      ) : null}
      {days.map((d) => {
        const items = open.filter((t) => workDate(t) === d).sort(orderByWork);
        if (!items.length && d !== now) return null;
        return (
          <section key={d} className={"calendar-day" + (d === now ? " today" : "")}>
            <h3>
              {d === now ? "Hoje" : weekday(d)} <small>{dateLabel(d)}</small> <span>{items.length}</span>
              {canEdit ? (
                <button className="text-button add-day" onClick={() => onAdd(d)} disabled={busy} aria-label={"Adicionar conteúdo em " + dateLabel(d)}>
                  <Plus size={14} />
                </button>
              ) : null}
            </h3>
            {items.length ? <div className="calendar-items">{items.map(card)}</div> : <p className="week-empty">Nada marcado para hoje.</p>}
          </section>
        );
      })}
      {undated.length ? (
        <section className="calendar-day">
          <h3>Sem data <span>{undated.length}</span></h3>
          <div className="calendar-items">{undated.map(card)}</div>
        </section>
      ) : null}
      {done.length ? <p className="calendar-done">{done.length} concluído(s)/postado(s) nestas duas semanas. Veja no Quadro ou na Lista.</p> : null}
    </div>
  );
}
function orderByWork(a: Task, b: Task) {
  return (workDate(a) || "9999").localeCompare(workDate(b) || "9999") || a.title.localeCompare(b.title, "pt-BR");
}
function FinanceList({
  rows,
  data,
  settle,
  edit,
  archive,
  busy,
  pay,
  unpay,
}: {
  rows: ScheduledEntry[];
  data: Data;
  settle: (entry: ScheduledEntry) => Promise<void>;
  edit?: (entry: ScheduledEntry) => void;
  archive?: (entry: ScheduledEntry) => Promise<void>;
  busy: boolean;
  pay?: (entry: ScheduledEntry, amount: number, date: string) => Promise<void>;
  unpay?: (entry: ScheduledEntry, paymentId: string) => Promise<void>;
}) {
  const [partOpen, setPartOpen] = useState<string | null>(null),
    [partError, setPartError] = useState("");
  return (
    <div className="finance-list">
      {rows
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
        .map((e) => (
          <div className="finance-row" key={e.id}>
            <span className={"finance-icon " + e.type}>
              {e.type === "income" ? (
                <ArrowDownLeft size={18} />
              ) : (
                <ArrowUpRight size={18} />
              )}
            </span>
            <div className="finance-description">
              <strong>{e.title}</strong>
              <small>
                {e.category || "Outros"}
                {e.origin !== "entry" ? " · Recorrente" : ""}
                {e.clientId
                  ? " · " +
                    (data.clients.find((c) => c.id === e.clientId)?.name ||
                      "Cliente")
                  : ""}
              </small>
              {e.paidDate ? <small className="payment-confirmed-date">{e.type === "income" ? "Recebido em " : "Pago em "}{dateLabel(e.paidDate)}</small> : null}
              {e.payments?.length ? (
                <div className="partial-progress">
                  <div className="partial-bar" aria-hidden="true"><span style={{ width: Math.min(100, (paidSoFar(e) / e.amount) * 100) + "%" }} /></div>
                  <small>{e.type === "income" ? "Recebido " : "Pago "}{money(paidSoFar(e))} de {money(e.amount)}{!e.paidDate ? " · falta " + money(remaining(e)) : ""}</small>
                  <ul className="partial-list">
                    {e.payments.map((p) => (
                      <li key={p.id}>
                        {dateLabel(p.date)} · {money(p.amount)}
                        {unpay ? (
                          <button type="button" aria-label={"Remover parte de " + money(p.amount) + " em " + dateLabel(p.date)} disabled={busy} onClick={() => void unpay(e, p.id)}>×</button>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              {partOpen === e.id && pay ? (
                <form
                  className="partial-form"
                  onSubmit={async (ev) => {
                    ev.preventDefault();
                    const f = new FormData(ev.currentTarget);
                    setPartError("");
                    try {
                      await pay(e, parseMoney(String(f.get("amount") || "")), String(f.get("date") || ""));
                      setPartOpen(null);
                    } catch (err) {
                      setPartError(err instanceof Error ? err.message : "Confira o valor.");
                    }
                  }}
                >
                  <label className="field">Valor {e.type === "income" ? "recebido" : "pago"} agora<input name="amount" inputMode="decimal" placeholder={"Falta " + money(remaining(e))} required autoFocus /></label>
                  <label className="field">Data<input name="date" type="date" defaultValue={today()} max={today()} required /></label>
                  <div className="partial-form-actions">
                    <button className="primary small" disabled={busy}>Registrar parte</button>
                    <button type="button" className="quiet" onClick={() => setPartOpen(null)}>Cancelar</button>
                  </div>
                  {partError ? <p role="alert">{partError}</p> : null}
                </form>
              ) : null}
            </div>
            <div className="finance-date">
              <span>Vence {dateLabel(e.dueDate)}</span>
              <Badge value={status(e)} />
            </div>
            <strong className="finance-amount">
              {money(!e.paidDate && e.payments?.length ? remaining(e) : e.amount)}
              {!e.paidDate && e.payments?.length ? <small>falta, de {money(e.amount)}</small> : null}
            </strong>
            <div className="row-actions">
              {e.archived ? (
                <button
                  className="quiet"
                  disabled={busy}
                  onClick={() => void archive?.(e)}
                >
                  Restaurar
                </button>
              ) : (
                <>
                  <button
                    className={"settle " + (e.paidDate ? "settled" : "")}
                    onClick={() => void settle(e)}
                    disabled={busy}
                    aria-label={
                      (e.paidDate
                        ? "Reabrir "
                        : e.type === "income"
                          ? "Marcar recebido: "
                          : "Marcar pago: ") + e.title
                    }
                  >
                    {e.paidDate ? (
                      <CheckCircle2 size={17} />
                    ) : (
                      <Check size={17} />
                    )}
                    <span>{e.paidDate ? "Reabrir" : e.type === "income" ? "Recebi tudo" : "Paguei tudo"}</span>
                  </button>
                  {!e.paidDate && e.type === "income" && e.clientId ? (
                    <a
                      className="quiet part-button charge-link"
                      href={whatsappUrl(data.clients.find((c) => c.id === e.clientId)?.phone, chargeMessage(e, data.clients.find((c) => c.id === e.clientId)))}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Cobrar
                    </a>
                  ) : null}
                  {!e.paidDate && pay ? (
                    <button
                      className="quiet part-button"
                      disabled={busy}
                      onClick={() => { setPartError(""); setPartOpen(partOpen === e.id ? null : e.id); }}
                      aria-expanded={partOpen === e.id}
                    >
                      {e.type === "income" ? "Recebi parte" : "Paguei parte"}
                    </button>
                  ) : null}
                  {edit ? (
                    <button
                      className="icon-button"
                      aria-label={"Editar " + e.title}
                      onClick={() => edit(e)}
                    >
                      <MoreHorizontal size={17} />
                    </button>
                  ) : null}
                  {archive && e.origin === "entry" ? (
                    <button
                      className="icon-button"
                      aria-label={"Arquivar " + e.title}
                      disabled={busy}
                      onClick={() => void archive(e)}
                    >
                      <Archive size={15} />
                    </button>
                  ) : null}
                </>
              )}
            </div>
          </div>
        ))}
    </div>
  );
}
function Dashboard({
  data,
  month,
  setMonth,
  add,
  goto,
  settle,
  pay,
  unpay,
  editTask,
  updateTask,
  newContent,
  openClient,
}: {
  openClient: (clientId: string) => void;
  editTask: (task: Task) => void;
  updateTask: (task: Task) => Promise<boolean>;
  newContent: (clientId?: string) => void;
  data: Data;
  month: string;
  setMonth: (month: string) => void;
  add: (kind: Kind) => void;
  goto: (url: string, filter?: string) => void;
  settle: (entry: ScheduledEntry) => Promise<void>;
  pay: (entry: ScheduledEntry, amount: number, date: string) => Promise<void>;
  unpay: (entry: ScheduledEntry, paymentId: string) => Promise<void>;
}) {
  const store = useData(),
    totals = monthly(data, month),
    cash = totals.received - totals.spent;
  const metrics = [
    {
      label: "Entrou",
      value: totals.received,
      note: "Recebido e confirmado no mês",
      icon: ArrowDownLeft,
      color: "teal",
      url: "/recebimentos",
      filter: "paid",
    },
    {
      label: "Falta receber",
      value: totals.receivable,
      note: "Previsto no mês, ainda não pago",
      icon: Wallet,
      color: "blue",
      url: "/recebimentos",
      filter: "unpaid",
    },
    {
      label: "Falta pagar",
      value: totals.payable,
      note: "Contas do mês ainda em aberto",
      icon: ArrowUpRight,
      color: "amber",
      url: "/despesas",
      filter: "unpaid",
    },
    {
      label: "Resultado do mês",
      value: cash,
      note: "Entrou menos o que já saiu",
      icon: TrendingUp,
      color: "ink",
      url: "/despesas",
      filter: "paid",
    },
  ];
  const chart = Array.from({ length: 6 }, (_, i) => {
    const m = shiftMonth(month, i - 5);
    return { month: m, ...monthly(data, m) };
  });
  const max = Math.max(...chart.flatMap((m) => [m.received, m.spent]), 1);
  const categoriesTotals = Object.entries(
    totals.entries
      .filter((e) => e.type === "expense")
      .reduce<Record<string, number>>((acc, e) => {
        const c = e.category || "Outros";
        acc[c] = (acc[c] || 0) + e.amount;
        return acc;
      }, {}),
  ).sort((a, b) => b[1] - a[1]);
  const totalCosts = categoriesTotals.reduce((n, [, v]) => n + v, 0);
  const colors = [
    "#080808",
    "#c6a667",
    "#606060",
    "#95753d",
    "#8c8c8c",
    "#bdbdbd",
  ];
  let offset = 0;
  const pending = totals.entries
    .filter((e) => !e.paidDate)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    .slice(0, 5);
  const tasks = data.tasks
    .filter((t) => !t.archived && t.status !== "done")
    .sort(orderDeliveries)
    .slice(0, 3);
  // Atrasados de verdade (não só do mês selecionado): mês atual e os 2 anteriores.
  const now = today(),
    currentMonth = now.slice(0, 7);
  const overdueMap = new Map<string, ScheduledEntry>();
  for (let i = -2; i <= 0; i++) {
    const m = shiftMonth(currentMonth, i);
    for (const e of scheduled(data, m))
      if (!e.paidDate && e.dueDate.startsWith(m) && e.dueDate < now) overdueMap.set(e.id, e);
  }
  const overdue = [...overdueMap.values()];
  const overdueIn = overdue.filter((e) => e.type === "income"),
    overdueOut = overdue.filter((e) => e.type === "expense");
  const sumOf = (rows: ScheduledEntry[]) => rows.reduce((n, e) => n + remaining(e), 0);
  const forecast = totals.received + totals.receivable - totals.spent - totals.payable;
  const receivedPct = Math.min(100, Math.round((totals.received / Math.max(totals.received + totals.receivable, 1)) * 100));
  const flow = cashFlow(data, month, now);
  const in7 = new Date(Date.parse(now + "T12:00:00Z") + 7 * 864e5).toISOString().slice(0, 10);
  const weekMap = new Map<string, ScheduledEntry>();
  for (const m of [currentMonth, shiftMonth(currentMonth, 1)])
    for (const e of scheduled(data, m))
      if (!e.paidDate && e.dueDate.startsWith(m) && e.dueDate >= now && e.dueDate <= in7) weekMap.set(e.id, e);
  const weekMoney = [...weekMap.values()].sort((x, y) => x.dueDate.localeCompare(y.dueDate));
  const weekTasks = data.tasks
    .filter((t) => !t.archived && t.status !== "done" && (workDate(t) || "9999") <= in7)
    .sort(orderByWork);
  const feedback = clientFeedback(data.tasks).filter((f) => f.last.decision === "approved");
  const missions = dailyMissions(data, now);
  const stories = clientStories(data, now);
  const activeClients = data.clients.filter((c) => !c.archived && c.active !== false).length,
    openTasks = data.tasks.filter((t) => !t.archived && t.status !== "done").length;
  return (
    <>
      {stories.length ? (
        <nav className="stories" aria-label="Clientes">
          {stories.map(({ client, reasons }) => (
            <button
              key={client.id}
              className={"story " + (reasons.length ? "alert" : "")}
              onClick={() => openClient(client.id)}
              aria-label={client.name + (reasons.length ? ": " + reasons.join(", ") : "")}
              title={reasons.join(" · ") || client.name}
            >
              <span className="story-ring"><span className="story-face">{storyInitials(client.name)}</span></span>
              <small>{storyLabel(client.name)}</small>
            </button>
          ))}
        </nav>
      ) : null}
      <section className={"pulse " + (forecast < 0 ? "negative" : "")} aria-label={"Resumo de " + monthLabel(month)}>
        <div className="pulse-main">
          <div className="pulse-figure">
            <span className="pulse-label">{monthLabel(month)} fecha em</span>
            <strong className="pulse-value"><Money cents={forecast} /></strong>
            <div className="pulse-progress">
              <div className="pulse-bar" role="img" aria-label={"Recebido " + receivedPct + "% do previsto"}>
                <span style={{ width: receivedPct + "%" }} />
              </div>
              <small>{receivedPct}% do previsto já entrou</small>
            </div>
          </div>
          <CashChart flow={flow} label={"Saldo do caixa em " + monthLabel(month) + ", dia a dia, com a previsão até o fim do mês"} />
        </div>
        <div className="pulse-metrics">
          {metrics.map((m) => (
            <button key={m.label} className="pulse-metric" onClick={() => goto(m.url, m.filter)} title={m.note}>
              <small>{m.label}</small>
              <b><Money cents={m.value} /></b>
            </button>
          ))}
        </div>
      </section>
      <div className="daily-actions" role="group" aria-label="Ações rápidas">
        <span>O que você precisa fazer?</span>
        <button onClick={() => add("client")} disabled={!store.ready || store.busy}><Users size={17}/>Adicionar cliente<Plus size={15}/></button>
        <button onClick={() => add("income")} disabled={!store.ready || store.busy}><ArrowDownLeft size={17}/>Adicionar recebimento<Plus size={15}/></button>
        <button onClick={() => add("expense")} disabled={!store.ready || store.busy}><Receipt size={17}/>Adicionar despesa<Plus size={15}/></button>
      </div>
      <MissionsPanel
        missions={missions}
        data={data}
        busy={store.busy || !store.ready}
        canEdit={store.role !== "viewer"}
        settle={settle}
        editTask={editTask}
        updateTask={updateTask}
        newContent={newContent}
        goto={(url) => goto(url)}
        pay={pay}
        chips={
          <div className="attention-chips">
            {overdueIn.length ? (
              <button className="chip overdue-in" onClick={() => goto("/recebimentos", "overdue")}>
                <small>A receber atrasado</small>
                <strong>{money(sumOf(overdueIn))}</strong>
              </button>
            ) : null}
            {overdueOut.length ? (
              <button className="chip overdue-out" onClick={() => goto("/despesas", "overdue")}>
                <small>A pagar atrasado</small>
                <strong>{money(sumOf(overdueOut))}</strong>
              </button>
            ) : null}
            <button className="chip" onClick={() => goto("/clientes")}>
              <small>Clientes ativos</small>
              <strong>{activeClients}</strong>
            </button>
            <button className="chip" onClick={() => goto("/demandas")}>
              <small>Tarefas abertas</small>
              <strong>{openTasks}</strong>
            </button>
          </div>
        }
      />
      {feedback.length ? (
        <section className="feedback-panel" aria-label="Retorno dos clientes">
          <div className="week-head">
            <strong>Retorno dos clientes</strong>
            <span>Aprovações dos últimos 7 dias pelo link</span>
          </div>
          <ul className="week-tasks">
            {feedback.slice(0, 6).map(({ task, last }) => (
              <li key={task.id}>
                <Link href="/demandas">
                  <span className={"week-date " + (last.decision === "changes" ? "late" : "ok")}>{last.decision === "changes" ? "Ajuste" : "Aprovado"}</span>
                  <span className="week-title">
                    <strong>{task.title}</strong>
                    <small>
                      {[data.clients.find((c) => c.id === task.clientId)?.name, last.name, new Date(last.at).toLocaleDateString("pt-BR")].filter(Boolean).join(" · ")}
                      {last.comment ? " — “" + last.comment + "”" : ""}
                    </small>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <section className="week-panel" aria-label="Próximos 7 dias">
        <div className="week-head">
          <strong>Próximos 7 dias</strong>
          <span>O que vence e o que precisa ser entregue até {dateLabel(in7)}</span>
        </div>
        <div className="week-columns">
          <div>
            <h3>Tarefas e conteúdos <span>{weekTasks.length}</span></h3>
            {weekTasks.length ? (
              <ul className="week-tasks">
                {weekTasks.slice(0, 8).map((t) => (
                  <li key={t.id}>
                    <Link href="/demandas">
                      <span className={"week-date " + (workDate(t)! < now ? "late" : workDate(t) === now ? "today" : "")}>
                        {workDate(t)! < now ? "Atrasada" : workDate(t) === now ? "Hoje" : dateLabel(workDate(t)!)}
                      </span>
                      <span className="week-title">
                        <strong>{t.kind === "content" ? (t.format || "Conteúdo") + " · " : ""}{t.title}{t.kind === "content" ? " — " + stageLabel(t.stage) : ""}</strong>
                        <small>
                          {[data.clients.find((c) => c.id === t.clientId)?.name || "Interna", data.team.find((p) => p.id === t.assigneeId)?.name].filter(Boolean).join(" · ")}
                        </small>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="week-empty">Nenhuma tarefa com prazo nesta semana.</p>
            )}
            <button className="text-button" onClick={() => add("task")} disabled={!store.ready || store.busy}>
              <Plus size={15} /> Nova tarefa
            </button>
          </div>
          <div>
            <h3>Contas a vencer <span>{weekMoney.length}</span></h3>
            {weekMoney.length ? (
              <FinanceList rows={weekMoney} data={data} settle={settle} busy={store.busy} pay={pay} unpay={unpay} />
            ) : (
              <p className="week-empty">Nada para receber ou pagar nos próximos 7 dias.</p>
            )}
          </div>
        </div>
      </section>
      <details className="month-report">
        <summary>Relatório do mês <small>gráficos, categorias, compromissos e equipe</small></summary>
      <div className="dashboard-columns">
        <Panel
          title="O movimento da agência"
          description="Entradas e saídas confirmadas nos últimos seis meses"
          action={
            <div className="chart-legend">
              <span>
                <i className="legend-income" />
                Entradas
              </span>
              <span>
                <i className="legend-expense" />
                Saídas
              </span>
            </div>
          }
        >
          <div className="cash-insight"><div><span>Saldo confirmado no período</span><strong>{money(cash)}</strong></div><span className="insight-period">{monthLabel(month)}</span></div>
          <div className="cash-chart">
            <div className="chart-grid-lines" aria-hidden="true">
              <span>{money(max)}</span>
              <span>{money(max / 2)}</span>
              <span>R$ 0</span>
            </div>
            <div className="chart-bars">
              {chart.map((m) => (
                <button
                  key={m.month}
                  className={
                    "chart-month " + (m.month === month ? "selected" : "")
                  }
                  onClick={() => setMonth(m.month)}
                  aria-pressed={m.month === month}
                  aria-label={
                    monthLabel(m.month) +
                    ": entradas " +
                    money(m.received) +
                    ", saídas " +
                    money(m.spent)
                  }
                  title={
                    monthLabel(m.month) +
                    " · " +
                    money(m.received) +
                    " / " +
                    money(m.spent)
                  }
                >
                  <span className="chart-tooltip" aria-hidden="true"><strong>{monthLabel(m.month)}</strong><span>Entradas: {money(m.received)}</span><span>Saídas: {money(m.spent)}</span></span>
                  <div className="bar-pair" aria-hidden="true">
                    <span
                      className={"bar income " + (!m.received ? "zero" : "")}
                      style={{
                        height: Math.max(3, (m.received / max) * 100) + "%",
                      }}
                    />
                    <span
                      className={"bar expense " + (!m.spent ? "zero" : "")}
                      style={{
                        height: Math.max(3, (m.spent / max) * 100) + "%",
                      }}
                    />
                  </div>
                  <span className="chart-month-label">
                    {monthLabel(m.month, true)}
                  </span>
                </button>
              ))}
            </div>
          </div>
          <div className="chart-bottom">
            <span>
              <span className="status-dot" /> Somente pagamentos confirmados
            </span>
            <button
              className="text-button"
              onClick={() => goto("/recebimentos")}
            >
              Ver financeiro <ArrowRight size={14} />
            </button>
          </div>
        </Panel>
        <Panel
          title="Para onde vai o investimento"
          description="Despesas previstas para o período"
        >
          <div className="cost-visual">
            <div className="donut">
              <svg viewBox="0 0 120 120" aria-hidden="true">
                <circle
                  cx="60"
                  cy="60"
                  r="48"
                  fill="none"
                  stroke="#eaeaea"
                  strokeWidth="13"
                />
                {categoriesTotals.map(([name, value], i) => {
                  const length = (value / totalCosts) * 301.6;
                  const start = offset;
                  offset += length;
                  return (
                    <circle
                      key={name}
                      cx="60"
                      cy="60"
                      r="48"
                      fill="none"
                      stroke={colors[i % colors.length]}
                      strokeWidth="13"
                      strokeDasharray={
                        Math.max(0, length - 2) +
                        " " +
                        (301.6 - Math.max(0, length - 2))
                      }
                      strokeDashoffset={-start}
                      transform="rotate(-90 60 60)"
                    />
                  );
                })}
              </svg>
              <div>
                <span>Total previsto</span>
                <strong>{money(totalCosts)}</strong>
              </div>
            </div>
            <div className="cost-legend">
              {categoriesTotals.length ? (
                categoriesTotals.slice(0, 5).map(([name, value], i) => (
                  <button key={name} onClick={() => goto("/despesas")}>
                    <i style={{ background: colors[i % colors.length] }} />
                    <span>{name}</span>
                    <strong>
                      {totalCosts ? Math.round((value / totalCosts) * 100) : 0}%
                    </strong>
                  </button>
                ))
              ) : (
                <p>
                  Suas categorias aparecerão aqui após os primeiros cadastros.
                </p>
              )}
            </div>
          </div>
          <div className="cost-footer">
            <span>Assinaturas / mês equivalente</span>
            <strong>{money(monthlySubscriptions(data))}</strong>
          </div>
        </Panel>
      </div>
      <div className="dashboard-columns lower">
        <Panel
          title="Próximos compromissos"
          description="Pendências de pagamento do período"
          action={
            <button className="text-button" onClick={() => goto("/despesas")}>
              Ver todos <ArrowRight size={14} />
            </button>
          }
        >
          {pending.length ? (
            <FinanceList
              rows={pending}
              data={data}
              settle={settle}
              busy={store.busy}
              pay={pay}
              unpay={unpay}
            />
          ) : (
            <Empty
              title="Nenhum vencimento por aqui"
              description="Cadastre pagamentos de clientes, despesas ou assinaturas para acompanhar as datas."
              action={
                <button
                  className="quiet"
                  onClick={() => add("expense")}
                  disabled={!store.ready}
                >
                  <Plus size={16} />
                  Adicionar despesa
                </button>
              }
            />
          )}
        </Panel>
        <Panel
          title="No radar da equipe"
          description="O que precisa de atenção"
          action={
            <Link
              className="icon-button"
              aria-label="Ver demandas"
              href="/demandas"
            >
              <ArrowUpRight size={17} />
            </Link>
          }
        >
          {tasks.length ? (
            <div className="radar-list">
              {tasks.map((t) => (
                <Link href="/demandas" key={t.id}>
                  <span className="radar-check">
                    <FolderCheck size={18} />
                  </span>
                  <div>
                    <strong>{t.title}</strong>
                    <small>
                      {data.clients.find((c) => c.id === t.clientId)?.name ||
                        "Demanda interna"}
                    </small>
                  </div>
                  {t.dueDate ? (
                    <span className="radar-date">{dateLabel(t.dueDate)}</span>
                  ) : null}
                </Link>
              ))}
            </div>
          ) : (
            <Empty
              title="Espaço para organizar as entregas"
              description="Adicione demandas com ou sem prazo e responsável."
              action={
                <button
                  className="quiet"
                  onClick={() => add("task")}
                  disabled={!store.ready}
                >
                  <Plus size={16} />
                  Adicionar tarefa
                </button>
              }
            />
          )}
          <div className="team-strip">
            <div className="avatar-stack">
              {data.team
                .filter((t) => !t.archived)
                .slice(0, 3)
                .map((t) => (
                  <span className="mini-avatar" key={t.id}>
                    {initials(t.name)}
                  </span>
                ))}
            </div>
            <span>
              {data.team.filter((t) => !t.archived).length} pessoas na operação
            </span>
            <Link href="/equipe" aria-label="Ver equipe">
              <ArrowUpRight size={15} />
            </Link>
          </div>
        </Panel>
      </div>
      <OperationRhythm data={data} onOpen={()=>goto("/demandas")} onAdd={()=>add("task")} disabled={!store.ready || store.busy}/>
      </details>
    </>
  );
}
function Field({
  label,
  name,
  defaultValue = "",
  required = false,
  type = "text",
  min,
  max,
  placeholder,
  children,
}: {
  label: string;
  name: string;
  defaultValue?: string | number;
  required?: boolean;
  type?: string;
  min?: number | string;
  max?: number | string;
  placeholder?: string;
  children?: ReactNode;
}) {
  const id = useId();
  return (
    <label className="field" htmlFor={id}>
      <span>
        {label}
        {required ? <small aria-hidden="true">Obrigatório</small> : null}
      </span>
      {children ? (
        <select id={id} aria-label={label} name={name} defaultValue={defaultValue} required={required}>
          {children}
        </select>
      ) : type === "textarea" ? (
        <textarea
          id={id}
          aria-label={label}
          name={name}
          defaultValue={defaultValue}
          rows={3}
          maxLength={5000}
          placeholder={placeholder}
        />
      ) : (
        <input
          id={id}
          aria-label={label}
          name={name}
          type={type}
          autoFocus={name === "name" || name === "title"}
          required={required}
          defaultValue={defaultValue}
          min={min}
          max={max}
          maxLength={type === "text" ? 200 : undefined}
          inputMode={
            name === "amount" || name === "monthlyFee" ? "decimal" : undefined
          }
          placeholder={placeholder}
        />
      )}
    </label>
  );
}
function RecordModal({
  editing,
  data,
  close,
  save,
  busy,
}: {
  editing: Editing;
  data: Data;
  close: () => void;
  save: (kind: Kind, record: Base) => Promise<void>;
  busy: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null),
    form = useRef<HTMLFormElement>(null),
    [error, setError] = useState(""),
    [paid, setPaid] = useState(Boolean((editing.record as Entry)?.paidDate));
  const r = (editing.record || {}) as Record<string, unknown>;
  const [content, setContent] = useState(r.kind === "content" || (!editing.record && Boolean(editing.initialContent)));
  const val = (key: string) => String(r[key] ?? (key === "clientId" ? editing.initialClientId : undefined) ?? "");
  const amount = (key: string) =>
    r[key] === undefined
      ? ""
      : (Number(r[key]) / 100).toFixed(2).replace(".", ",");
  const kind = editing.kind;
  useEffect(() => {
    dialog.current?.showModal();
    form.current?.querySelector<HTMLInputElement>('input[name="name"], input[name="title"]')?.focus();
    return () => dialog.current?.close();
  }, []);
  const clientField = (
    <Field
      label="Cliente (opcional)"
      name="clientId"
      defaultValue={val("clientId")}
    >
      <option value="">Sem vínculo</option>
      {data.clients
        .filter((c) => !c.archived || c.id === val("clientId"))
        .map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
    </Field>
  );
  const categoryField = (
    <Field
      label="Categoria"
      name="category"
      defaultValue={val("category") || "Outros"}
    >
      {categories.map((c) => (
        <option key={c}>{c}</option>
      ))}
    </Field>
  );
  return (
    <dialog
      ref={dialog}
      className="record-dialog"
      aria-label={
        (editing.record ? "Editar " : "Adicionar ") + kindLabels[kind]
      }
      onCancel={(e) => {
        if (busy) e.preventDefault();
        else close();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) close();
      }}
    >
      <div className="modal-head">
        <div>
          <span className="overline">CADASTRO RÁPIDO</span>
          <h2>
            {editing.record ? "Editar " : "Adicionar "}
            {kindLabels[kind]}
          </h2>
          <p>Preencha o essencial. Você pode completar depois.</p>
        </div>
        <button
          className="icon-button"
          aria-label="Fechar cadastro"
          onClick={close}
          disabled={busy}
        >
          <X size={21} />
        </button>
      </div>
      <form
        ref={form}
        onSubmit={async (e) => {
          e.preventDefault();
          setError("");
          try {
            const fields = new FormData(e.currentTarget),
              get = (key: string) => String(fields.get(key) || "").trim(),
              number = (key: string) =>
                get(key) ? parseMoney(get(key)) : undefined,
              day = (key: string) => (get(key) ? Number(get(key)) : undefined);
            const id = editing.record?.id || crypto.randomUUID();
            let record: Base;
            if (kind === "client")
              record = {
                ...editing.record,
                id,
                name: get("name"),
                service: get("service"),
                email: get("email"),
                phone: get("phone"),
                monthlyFee: number("monthlyFee"),
                dueDay: day("dueDay"),
                startDate: get("startDate") || today(),
                active: get("active") !== "false",
                notes: get("notes"),
                monthlyDeliverables: get("monthlyDeliverables") ? Number(get("monthlyDeliverables")) : undefined,
              } as Client;
            else if (kind === "team")
              record = {
                ...editing.record,
                id,
                name: get("name"),
                role: get("role"),
                type: get("type"),
                email: get("email"),
                amount: number("amount"),
                dueDay: day("dueDay"),
                startDate: get("startDate") || today(),
                active: get("active") !== "false",
                notes: get("notes"),
              } as TeamMember;
            else if (kind === "subscription")
              record = {
                ...editing.record,
                id,
                name: get("name"),
                amount: number("amount")!,
                frequency: get("frequency") as Subscription["frequency"],
                renewalDate: get("renewalDate"),
                category: get("category"),
                active: get("active") !== "false",
                notes: get("notes"),
              } as Subscription;
            else if (kind === "task") {
              const old = ((editing.record as Task | undefined)?.checklist || []);
              const lines = get("checklist").split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 100);
              const checklist = lines.map((text, i) => {
                const same = old.find((c) => c.text === text);
                return same ? same : { id: crypto.randomUUID().slice(0, 8) + i, text: text.slice(0, 300) };
              });
              const stage = (get("stage") || "ideia") as Stage;
              record = {
                ...editing.record,
                id,
                title: get("title"),
                status: content ? statusForStage(stage) : (get("status") as Task["status"]),
                clientId: get("clientId"),
                assigneeId: get("assigneeId"),
                dueDate: get("dueDate") || undefined,
                notes: get("notes"),
                kind: content ? "content" : undefined,
                format: content ? get("format") || undefined : undefined,
                stage: content ? stage : undefined,
                postDate: content ? get("postDate") || undefined : undefined,
                caption: content ? get("caption") || undefined : undefined,
                previewUrl: content ? get("previewUrl") || undefined : undefined,
                checklist: checklist.length ? checklist : undefined,
              } as Task;
            }
            else {
              if (paid && get("paidDate") > today())
                throw new Error(
                  "A data de confirmação não pode estar no futuro.",
                );
              record = {
                ...editing.record,
                id,
                title: get("title"),
                amount: number("amount")!,
                type: kind === "income" ? "income" : "expense",
                dueDate: get("dueDate"),
                paidDate: paid ? get("paidDate") : undefined,
                category: get("category"),
                clientId: get("clientId"),
                notes: get("notes"),
              } as Entry;
            }
            const group = collection[kind];
            validateData({
              ...data,
              [group]: [
                ...data[group].filter((item) => item.id !== id),
                record,
              ],
            });
            await save(kind, record);
          } catch (err) {
            setError(err instanceof Error ? err.message : "Confira os campos.");
          }
        }}
      >
        {kind === "client" || kind === "team" || kind === "subscription" ? (
          <Field
            label={
              kind === "client"
                ? "Nome do cliente"
                : kind === "team"
                  ? "Nome da pessoa"
                  : "Nome da assinatura"
            }
            name="name"
            required
            defaultValue={val("name")}
            placeholder={
              kind === "subscription"
                ? "Ex.: ferramenta de edição"
                : "Como podemos identificar?"
            }
          />
        ) : (
          <Field
            label={kind === "task" ? "O que precisa ser feito?" : "Descrição"}
            name="title"
            required
            defaultValue={val("title")}
          />
        )}
        {kind === "income" || kind === "expense" ? (
          <>
            <div className="form-grid">
              <Field
                label="Valor em reais"
                name="amount"
                required
                defaultValue={amount("amount")}
                placeholder="0,00"
              />
              <Field
                label="Vencimento"
                name="dueDate"
                type="date"
                required
                defaultValue={val("dueDate") || today()}
              />
            </div>
            <label className="paid-checkbox">
              <input
                type="checkbox"
                checked={paid}
                onChange={(e) => setPaid(e.target.checked)}
              />
              Já foi {kind === "income" ? "recebido" : "pago"}
            </label>
            {paid ? (
              <Field
                label="Data da confirmação"
                name="paidDate"
                type="date"
                required
                defaultValue={val("paidDate") || today()}
                max={today()}
              />
            ) : null}
          </>
        ) : null}
        {kind === "subscription" ? (
          <>
            <div className="form-grid">
              <Field
                label="Valor da cobrança (BRL)"
                name="amount"
                required
                defaultValue={amount("amount")}
                placeholder="0,00"
              />
              <Field
                label="Frequência"
                name="frequency"
                defaultValue={val("frequency") || "monthly"}
              >
                <option value="monthly">Mensal</option>
                <option value="yearly">Anual</option>
              </Field>
            </div>
            <Field
              label="Primeira renovação"
              name="renewalDate"
              type="date"
              required
              defaultValue={val("renewalDate") || today()}
            />
          </>
        ) : null}
        {kind === "task" ? (
          <>
            <div className="type-switch" role="group" aria-label="Tipo">
              <button type="button" aria-pressed={!content} onClick={() => setContent(false)}>Tarefa</button>
              <button type="button" aria-pressed={content} onClick={() => setContent(true)}>Conteúdo de cliente</button>
            </div>
            {content ? (
              <>
                <div className="form-grid">
                  <Field label="Formato" name="format" defaultValue={val("format") || "Reels"}>
                    {FORMATS.map((f) => (
                      <option key={f}>{f}</option>
                    ))}
                  </Field>
                  <Field label="Data de postagem" name="postDate" type="date" defaultValue={val("postDate") || editing.initialPostDate || ""} />
                </div>
                <Field label="Etapa" name="stage" defaultValue={val("stage") || "ideia"}>
                  {STAGES.map((st) => (
                    <option key={st.key} value={st.key}>
                      {st.label}
                    </option>
                  ))}
                </Field>
                {clientField}
                <Field label="Link do arquivo para o cliente ver (Drive, Instagram…)" name="previewUrl" type="url" defaultValue={val("previewUrl")} placeholder="https://" />
                <Field label="Legenda do post" name="caption" type="textarea" defaultValue={val("caption")} placeholder="O cliente vê a legenda no link de aprovação" />
                {editing.record ? <ApprovalShare task={editing.record as Task} data={data} /> : <p className="settings-hint">Salve o conteúdo para gerar o link de aprovação do cliente.</p>}
              </>
            ) : (
              <Field
                label="Status"
                name="status"
                defaultValue={val("status") || editing.initialStatus || "todo"}
              >
                <option value="todo">A fazer</option>
                <option value="doing">Em andamento</option>
                <option value="done">Concluído</option>
              </Field>
            )}
            <Field
              label="Responsável"
              name="assigneeId"
              defaultValue={val("assigneeId")}
            >
              <option value="">Definir depois</option>
              {data.team
                .filter((t) => (!t.archived && t.active !== false) || t.id === val("assigneeId"))
                .map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
            </Field>
            <Field
              label="Checklist (um item por linha)"
              name="checklist"
              type="textarea"
              defaultValue={((r.checklist as { text: string }[] | undefined) || []).map((c) => c.text).join("\n")}
              placeholder={content ? "Ex.: Roteiro aprovado\nGravar 3 takes\nLegenda e hashtags" : "Ex.: Ligar para o cliente\nEnviar orçamento"}
            />
            {content ? (
              <button
                type="button"
                className="text-button checklist-template"
                onClick={() => {
                  const f = form.current;
                  if (!f) return;
                  const format = (f.elements.namedItem("format") as HTMLSelectElement | null)?.value || "Reels";
                  const box = f.elements.namedItem("checklist") as HTMLTextAreaElement | null;
                  if (!box) return;
                  const current = box.value.split("\n").map((l) => l.trim()).filter(Boolean);
                  const add = (CHECKLIST_TEMPLATES[format] || CHECKLIST_TEMPLATES.Reels).filter((l) => !current.includes(l));
                  box.value = [...current, ...add].join("\n");
                }}
              >
                <Plus size={14} /> Usar checklist padrão do formato
              </button>
            ) : null}
          </>
        ) : null}
        <details className="optional-fields">
          <summary>
            Mais detalhes <span>Opcional</span>
            <ChevronDown size={16} />
          </summary>
          <div>
            {kind === "client" ? (
              <>
                <Field
                  label="Serviço contratado"
                  name="service"
                  defaultValue={val("service")}
                  placeholder="Ex.: social media e audiovisual"
                />
                <div className="form-grid">
                  <Field
                    label="Mensalidade (BRL)"
                    name="monthlyFee"
                    defaultValue={amount("monthlyFee")}
                    placeholder="0,00"
                  />
                  <Field
                    label="Dia do vencimento"
                    name="dueDay"
                    type="number"
                    min={1}
                    max={31}
                    defaultValue={val("dueDay")}
                  />
                </div>
                <Field
                  label="Início das mensalidades"
                  name="startDate"
                  type="date"
                  defaultValue={val("startDate") || today()}
                />
                <Field
                  label="Conteúdos combinados por mês (opcional)"
                  name="monthlyDeliverables"
                  type="number"
                  min={0}
                  max={1000}
                  defaultValue={val("monthlyDeliverables")}
                  placeholder="Ex.: 12"
                />
                <Field
                  label="Telefone"
                  name="phone"
                  defaultValue={val("phone")}
                />
              </>
            ) : null}
            {kind === "team" ? (
              <>
                <Field label="Função" name="role" defaultValue={val("role")} />
                <Field
                  label="Vínculo"
                  name="type"
                  defaultValue={val("type") || "Funcionário"}
                >
                  <option>Funcionário</option>
                  <option>Freelancer</option>
                  <option>Sócio</option>
                  <option>Prestador</option>
                </Field>
                <div className="form-grid">
                  <Field
                    label="Pagamento mensal (BRL)"
                    name="amount"
                    defaultValue={amount("amount")}
                  />
                  <Field
                    label="Dia do pagamento"
                    name="dueDay"
                    type="number"
                    min={1}
                    max={31}
                    defaultValue={val("dueDay")}
                  />
                </div>
                <Field
                  label="Início dos pagamentos"
                  name="startDate"
                  type="date"
                  defaultValue={val("startDate") || today()}
                />
              </>
            ) : null}
            {kind === "client" || kind === "team" ? (
              <Field
                label="E-mail"
                name="email"
                type="email"
                defaultValue={val("email")}
              />
            ) : null}
            {kind === "income" || kind === "expense" || kind === "subscription"
              ? categoryField
              : null}
            {kind === "income" || kind === "expense" || (kind === "task" && !content)
              ? clientField
              : null}
            {kind === "task" ? (
              <Field
                label={content ? "Prazo interno (opcional, antes da postagem)" : "Prazo (opcional)"}
                name="dueDate"
                type="date"
                defaultValue={val("dueDate")}
              />
            ) : null}
            {kind === "client" || kind === "team" || kind === "subscription" ? (
              <Field
                label="Situação"
                name="active"
                defaultValue={r.active === false ? "false" : "true"}
              >
                <option value="true">Ativo</option>
                <option value="false">Pausado</option>
              </Field>
            ) : null}
            <Field
              label="Observações"
              name="notes"
              type="textarea"
              defaultValue={val("notes")}
            />
          </div>
        </details>
        {error ? (
          <p className="form-error" role="alert">
            {error}
          </p>
        ) : null}
        <div className="modal-footer">
          <button
            type="button"
            className="quiet"
            onClick={close}
            disabled={busy}
          >
            Cancelar
          </button>
          <button className="primary" disabled={busy} type="submit">
            {busy ? "Salvando…" : "Salvar " + kindLabels[kind]}
            <Check size={17} />
          </button>
        </div>
      </form>
    </dialog>
  );
}
function Preferences() {
  const store = useData(),
    file = useRef<HTMLInputElement>(null),
    [importing, setImporting] = useState<Data | null>(null),
    [loginError, setLoginError] = useState(""),
    confirm = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (importing) confirm.current?.showModal();
  }, [importing]);
  return (
    <div className="settings-grid">
      <Panel
        title="Seus dados"
        description={
          store.demo
            ? "Modo de exemplo · dados temporários"
            : store.backend === "cloud"
              ? "Dados sincronizados no workspace"
              : "Armazenamento neste navegador"
        }
      >
        <div className="settings-content">
          <p>
            Exporte um backup antes de trocar de computador ou limpar os dados
            do navegador. O arquivo contém os cadastros e lançamentos, sem
            credenciais.
          </p>
          <div className="settings-actions">
            <button
              className="quiet"
              onClick={() =>
                download(
                  JSON.stringify(
                    {
                      application: "alta-captura-gestao",
                      exportedAt: new Date().toISOString(),
                      example: store.demo,
                      data: store.data,
                    },
                    null,
                    2,
                  ),
                  "alta-captura-" +
                    (store.demo ? "exemplo-" : "backup-") +
                    today() +
                    ".json",
                )
              }
              disabled={!store.ready}
            >
              <Download size={17} />
              Exportar backup
            </button>
            <button
              className="quiet"
              onClick={() => file.current?.click()}
              disabled={!store.ready || store.busy || store.demo}
            >
              <Upload size={17} />
              Importar backup
            </button>
          </div>
          <input
            ref={file}
            hidden
            type="file"
            accept=".json,application/json"
            onChange={async (e) => {
              const selected = e.target.files?.[0];
              e.target.value = "";
              if (!selected) return;
              try {
                if (selected.size > 10_000_000)
                  throw new Error("Arquivo muito grande.");
                const raw = JSON.parse(await selected.text());
                if (raw.example)
                  throw new Error(
                    "Um backup de exemplo não pode substituir dados reais.",
                  );
                setImporting(validateData(raw.data || raw));
              } catch (err) {
                store.notify(
                  err instanceof Error ? err.message : "Backup inválido.",
                );
              }
            }}
          />
          <div className="settings-info">
            <HardDrive size={18} />
            <span>
              {store.backend === "local"
                ? "Dados locais não são compartilhados automaticamente com a equipe."
                : "Use somente contas autorizadas para o workspace."}
            </span>
          </div>
        </div>
      </Panel>
      <Panel
        title="Conexão com o servidor"
        description="Acesso autenticado para trabalhar em conjunto"
      >
        <div className="settings-content">
          {!store.configured ? (
            <>
              <div className="connection-state">
                <span className="cloud-symbol">
                  <Cloud size={30} />
                </span>
                <h3>Conexão preparada</h3>
                <p>
                  O servidor da gestão não está ativo nesta versão. O sistema
                  segue funcionando só neste dispositivo.
                </p>
              </div>
              <p className="settings-hint">
                Em produção, o build usa NEXT_PUBLIC_SERVER_DATA=true e os dados
                ficam no servidor da Alta Captura.
              </p>
            </>
          ) : (
            <>
              {store.email ? (
                <>
                  <p>
                    Conta: <strong>{store.email}</strong>
                  </p>
                  <p className="settings-hint">{store.backend === "cloud" ? (store.role === "viewer" ? "Acesso de consulta: sua conta pode visualizar os dados." : "Acesso de edição: clientes, pagamentos e demandas são salvos no servidor.") : "A conexão precisa ser concluída. Use Preparar meu acesso para tentar novamente."}</p>
                  <div className="settings-actions">
                    {store.backend !== "cloud" ? (
                      <button
                        className="primary"
                        onClick={() => void store.createWorkspace()}
                        disabled={store.busy}
                      >
                        Preparar meu acesso
                      </button>
                    ) : null}
                    <button
                      className="quiet"
                      onClick={() => void store.disconnect()}
                      disabled={store.busy}
                    >
                      <LogOut size={16} />
                      Sair da conta
                    </button>
                    <button
                      className="quiet"
                      onClick={() => void store.reload()}
                      disabled={store.busy}
                    >
                      <RefreshCw size={16} />
                      Recarregar dados
                    </button>
                  </div>
                  <form
                    className="password-form"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const form = e.currentTarget;
                      const fields = new FormData(form);
                      try {
                        const cloud = await import("@/lib/cloud");
                        await cloud.changePassword(
                          String(fields.get("current")),
                          String(fields.get("next")),
                        );
                        form.reset();
                        store.notify(
                          "Senha alterada. Entre novamente com a nova senha.",
                        );
                        await store.disconnect();
                      } catch (err) {
                        store.notify(
                          err instanceof Error
                            ? err.message
                            : "Não foi possível trocar a senha.",
                        );
                      }
                    }}
                  >
                    <h3>Trocar minha senha</h3>
                    <Field
                      label="Senha atual"
                      name="current"
                      type="password"
                      required
                    />
                    <Field
                      label="Nova senha (mínimo 8 caracteres)"
                      name="next"
                      type="password"
                      required
                    />
                    <button className="quiet" disabled={store.busy}>
                      Trocar senha
                    </button>
                  </form>
                </>
              ) : (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setLoginError("");
                    const fields = new FormData(e.currentTarget);
                    try {
                      await store.connect(
                        String(fields.get("email")),
                        String(fields.get("password")),
                      );
                    } catch (err) {
                      setLoginError(
                        err instanceof Error
                          ? err.message
                          : "Falha na conexão.",
                      );
                    }
                  }}
                >
                  <Field
                    label="E-mail de acesso"
                    name="email"
                    type="email"
                    required
                  />
                  <Field
                    label="Senha"
                    name="password"
                    type="password"
                    required
                  />
                  <button className="primary" disabled={store.busy}>
                    Entrar na gestão <ArrowRight size={17} />
                  </button>
                  {loginError ? <p role="alert">{loginError}</p> : null}
                </form>
              )}
            </>
          )}
        </div>
      </Panel>
      <LocalRecovery />
      {store.role === "admin" && store.backend === "cloud" ? (
        <Panel title="Acessos da equipe" description="Convites, senhas e remoção de acesso ficam na tela Equipe, no cartão de cada pessoa.">
          <div className="settings-content"><Link className="quiet" href="/equipe">Abrir Equipe</Link></div>
        </Panel>
      ) : null}
      <RolesPanel />
      <HistoryPanel />
      <Panel
        title="Como usar sem burocracia"
        description="Uma operação organizada, no seu ritmo"
      >
        <div className="settings-content tips">
          <div>
            <span>01</span>
            <p>
              <strong>Cadastre o essencial.</strong> Nome, valor e vencimento
              resolvem a maioria dos registros.
            </p>
          </div>
          <div>
            <span>02</span>
            <p>
              <strong>Confirme o que aconteceu.</strong> Previsão e pagamento
              confirmado são informações diferentes.
            </p>
          </div>
          <div>
            <span>03</span>
            <p>
              <strong>Use as recorrências.</strong> Mensalidades, ferramentas e
              pagamentos da equipe aparecem nas datas configuradas.
            </p>
          </div>
          <div>
            <span>04</span>
            <p>
              <strong>Complete quando fizer sentido.</strong> Notas, vínculos e
              responsáveis continuam opcionais.
            </p>
          </div>
        </div>
      </Panel>
      {importing ? (
        <dialog
          ref={confirm}
          className="record-dialog import-dialog"
          aria-label="Confirmar importação"
          onCancel={() => setImporting(null)}
        >
          <h2>Substituir os dados atuais?</h2>
          <p>
            O backup validado contém {importing.clients.length} clientes e{" "}
            {importing.entries.length} lançamentos. Exporte um backup dos dados
            atuais antes de continuar.
          </p>
          <div className="settings-actions">
            <button
              className="quiet"
              disabled={store.busy}
              onClick={() => setImporting(null)}
            >
              Cancelar
            </button>
            <button
              className="primary"
              disabled={store.busy}
              onClick={async () => {
                if (await store.commit(importing)) setImporting(null);
              }}
            >
              Confirmar importação
            </button>
          </div>
        </dialog>
      ) : null}
    </div>
  );
}
