"use client";
import { useEffect, useState, type ReactNode } from "react";
import { Wordmark } from "./brand";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import { useData } from "./data-provider";
import { employeeUpdate, getSession, signUp } from "@/lib/cloud";
import { dateLabel, today, type Task } from "@/lib/model";
import { nextStage, stageLabel, workDate } from "@/lib/content";
export function AccessBoundary({ children }: { children: ReactNode }) {
  const store = useData(),
    path = usePathname();
  if (path?.startsWith("/aprovar/")) return children; // página pública do cliente, sem login
  if (path?.startsWith("/convite/")) return children; // convite da equipe: cria a senha pelo link
  if (store.role === "employee") return <EmployeePortal />;
  if (
    path === "/entrar" ||
    (process.env.NEXT_PUBLIC_REQUIRE_LOGIN === "true" &&
      store.configured &&
      !store.role)
  )
    return <Login />;
  return children;
}
function Login() {
  const store = useData(),
    router = useRouter();
  const [mode, setMode] = useState("owner"),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState(""),
    [setup, setSetup] = useState(false);
  useEffect(() => {
    if (
      new URLSearchParams(window.location.search).get("perfil") ===
      "funcionario"
    )
      setMode("employee");
    if (store.configured)
      void getSession()
        .then((s) => setSetup(s.setupRequired))
        .catch(() => undefined);
  }, [store.configured]);
  async function createAccount(form: HTMLFormElement | null, owner: boolean) {
    if (!form?.reportValidity()) return;
    const fields = new FormData(form);
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (String(fields.get("password")).length < 8)
        throw Error("Use pelo menos 8 caracteres para criar a senha.");
      localStorage.setItem("alta-access-mode", owner ? "owner" : "employee");
      const created = await signUp(
        String(fields.get("email")),
        String(fields.get("password")),
      );
      if (created.owner) {
        await store.connect(
          String(fields.get("email")),
          String(fields.get("password")),
          "owner",
        );
        router.push("/");
        return;
      }
      setNotice(
        "Conta criada. Agora peça ao dono para liberar seu acesso e depois toque em Entrar.",
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha no cadastro.");
    } finally {
      setBusy(false);
    }
  }
  if (store.role && store.role !== "employee")
    return (
      <main className="access-shell">
        <section className="access-card">
          <h1>Acesso do gestor</h1>
          <p>Você já está conectado.</p>
          <Link className="primary" href="/">
            Abrir painel
          </Link>
        </section>
      </main>
    );
  return (
    <main className="access-shell">
      <section className="access-card">
        <Wordmark sub="Alta Captura" />
        <h1>Entre na sua operação.</h1>
        <p>
          Cada pessoa tem sua conta. As permissões são definidas pelo dono e
          verificadas no servidor.
        </p>
        {setup ? (
          <p role="status">
            Primeiro acesso: crie a conta do dono. Ela administra a agência e
            libera o acesso da equipe.
          </p>
        ) : null}
        <div className="access-tabs">
          <button
            aria-pressed={mode === "owner"}
            onClick={() => setMode("owner")}
          >
            Sou dono
          </button>
          <button
            aria-pressed={mode === "employee"}
            onClick={() => setMode("employee")}
          >
            Sou funcionário
          </button>
        </div>
        {store.error ? <p role="alert">{store.error}</p> : null}
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setError("");
            setNotice("");
            setBusy(true);
            const fields = new FormData(e.currentTarget);
            try {
              await store.connect(
                String(fields.get("email")),
                String(fields.get("password")),
                mode === "employee" ? "employee" : "owner",
              );
              router.push("/");
            } catch (err) {
              setError(
                err instanceof Error ? err.message : "Não foi possível entrar.",
              );
            } finally {
              setBusy(false);
            }
          }}
        >
          <label className="field">
            E-mail
            <input name="email" type="email" autoComplete="username" required />
          </label>
          <label className="field">
            Senha
            <input
              name="password"
              type="password"
              autoComplete="current-password"
              required
              minLength={6}
            />
          </label>
          <button
            className="primary"
            disabled={busy || store.busy || !store.configured}
          >
            Entrar
          </button>
          {mode === "owner" && setup ? (
            <button
              className="quiet"
              type="button"
              disabled={busy || store.busy || !store.configured}
              onClick={(event) =>
                void createAccount(event.currentTarget.form, true)
              }
            >
              Criar a conta do dono
            </button>
          ) : null}
          {mode === "employee" ? (
            <button
              className="quiet"
              type="button"
              disabled={busy || store.busy || !store.configured}
              onClick={(event) =>
                void createAccount(event.currentTarget.form, false)
              }
            >
              Criar minha conta de funcionário
            </button>
          ) : null}
        </form>
        {mode === "employee" ? (
          <p>
            Recebeu um link de convite? Abra o link: é por ele que você cria a
            senha e já entra. Sem convite, a conta criada aqui só funciona
            depois que o dono liberar.
          </p>
        ) : null}
        {error ? <p role="alert">{error}</p> : null}
        {notice ? <p role="status">{notice}</p> : null}
        {store.email ? (
          <button className="quiet" onClick={() => void store.disconnect()}>
            Sair desta conta
          </button>
        ) : null}
        <Link href="/">Voltar</Link>
      </section>
    </main>
  );
}
function EmployeePortal() {
  const store = useData();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function change(id: string, patch: { status?: Task["status"]; stage?: string; checklist?: { id: string; done: boolean } }) {
    setBusy(true);
    setError("");
    try {
      await employeeUpdate(store.workspaceId, id, patch, store.revision);
      await store.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao salvar.");
    } finally {
      setBusy(false);
    }
  }
  const now = today();
  const in7 = new Date(Date.parse(now + "T12:00:00Z") + 7 * 864e5).toISOString().slice(0, 10);
  const tasks = store.data.tasks;
  const isDone = (t: Task) => t.status === "done";
  const order = (a: Task, b: Task) => (workDate(a) || "9999").localeCompare(workDate(b) || "9999");
  const todayList = tasks.filter((t) => !isDone(t) && ((workDate(t) && workDate(t)! <= now) || (!workDate(t) && t.status === "doing"))).sort(order);
  const nextList = tasks.filter((t) => !isDone(t) && workDate(t) && workDate(t)! > now && workDate(t)! <= in7).sort(order);
  const laterList = tasks.filter((t) => !isDone(t) && !todayList.includes(t) && !nextList.includes(t)).sort(order);
  const doneCount = tasks.filter(isDone).length;
  const clientOf = (t: Task) => store.data.clients.find((c) => c.id === t.clientId);
  const card = (t: Task) => {
    const client = clientOf(t);
    const date = workDate(t);
    const next = t.kind === "content" ? nextStage(t.stage) : null;
    const total = t.checklist?.length || 0,
      checked = t.checklist?.filter((c) => c.done).length || 0;
    return (
      <article className={"my-task" + (date && date < now ? " late" : "")} key={t.id}>
        <div className="my-task-top">
          <span className="content-meta">
            <span className="content-format">{t.kind === "content" ? t.format || "Conteúdo" : "Tarefa"}</span>
            <span>{client?.name || "Interna"}</span>
          </span>
          <span className={"week-date " + (date && date < now ? "late" : date === now ? "today" : "")}>
            {!date ? "Sem prazo" : date < now ? "Atrasada · " + dateLabel(date) : date === now ? "Hoje" : dateLabel(date)}
          </span>
        </div>
        <h3>{t.title}</h3>
        {t.kind === "content" ? (
          <p className="my-stage">
            Etapa: <span className={"stage-pill stage-" + (t.stage || "ideia")}>{stageLabel(t.stage)}</span>
            {t.kind === "content" && t.postDate ? <small> · posta em {dateLabel(t.postDate)}</small> : null}
          </p>
        ) : null}
        {client?.service ? <p className="my-client">Serviço do cliente: {client.service}</p> : null}
        {t.approvals?.length && t.approvals[t.approvals.length - 1].decision === "changes" ? (
          <p className="my-brief client-ask"><strong>Ajuste pedido pelo cliente</strong>{t.approvals[t.approvals.length - 1].comment}</p>
        ) : null}
        {t.notes ? <p className="my-brief"><strong>Briefing</strong>{t.notes}</p> : null}
        {t.caption ? <p className="my-brief"><strong>Legenda</strong>{t.caption}</p> : null}
        {t.previewUrl ? <a className="text-button" href={t.previewUrl} target="_blank" rel="noopener noreferrer">Abrir arquivo ↗</a> : null}
        {total ? (
          <div className="my-checklist">
            <span>Checklist {checked}/{total}</span>
            {t.checklist!.map((c) => (
              <label key={c.id} className={c.done ? "done" : ""}>
                <input type="checkbox" checked={Boolean(c.done)} disabled={busy} onChange={(e) => void change(t.id, { checklist: { id: c.id, done: e.target.checked } })} />
                {c.text}
              </label>
            ))}
          </div>
        ) : null}
        <div className="my-actions">
          {t.kind === "content" ? (
            next ? (
              <button className="primary" disabled={busy} onClick={() => void change(t.id, { stage: next })}>
                Terminei · ir para {stageLabel(next)}
              </button>
            ) : null
          ) : t.status === "todo" ? (
            <>
              <button className="quiet" disabled={busy} onClick={() => void change(t.id, { status: "doing" })}>Comecei</button>
              <button className="primary" disabled={busy} onClick={() => void change(t.id, { status: "done" })}>Concluí</button>
            </>
          ) : (
            <button className="primary" disabled={busy} onClick={() => void change(t.id, { status: "done" })}>Concluí</button>
          )}
        </div>
      </article>
    );
  };
  return (
    <main className="employee-shell my-day">
      <header className="employee-header">
        <div>
          <small>ALTA CAPTURA · MEU DIA</small>
          <h1>{new Date(now + "T12:00:00Z").toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" })}</h1>
          <p>
            {todayList.length
              ? todayList.length + (todayList.length === 1 ? " coisa para hoje" : " coisas para hoje")
              : "Nada pendente para hoje"}
            {doneCount ? " · " + doneCount + " concluída(s)" : ""}
          </p>
        </div>
        <div>
          <button className="quiet" disabled={busy} onClick={() => void store.reload()}>Atualizar</button>
          <button className="quiet" disabled={busy} onClick={() => void store.disconnect()}>Sair</button>
        </div>
      </header>
      {error || store.error ? <p role="alert" className="error-banner">{error || store.error}</p> : null}
      <section className="my-section">
        <h2>Para hoje <span>{todayList.length}</span></h2>
        {todayList.length ? todayList.map(card) : <p className="week-empty">Tudo em dia por aqui.</p>}
      </section>
      {nextList.length ? (
        <section className="my-section">
          <h2>Próximos dias <span>{nextList.length}</span></h2>
          {nextList.map(card)}
        </section>
      ) : null}
      {laterList.length ? (
        <details className="my-section month-report">
          <summary>Mais adiante e sem prazo <small>{laterList.length}</small></summary>
          {laterList.map(card)}
        </details>
      ) : null}
    </main>
  );
}
