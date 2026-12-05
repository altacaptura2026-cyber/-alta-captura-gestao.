"use client";
import { useEffect, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import { useData } from "./data-provider";
import { employeeStatus, getSession, signUp } from "@/lib/cloud";
import { dateLabel, type Task } from "@/lib/model";
export function AccessBoundary({ children }: { children: ReactNode }) {
  const store = useData(),
    path = usePathname();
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
        <small>ALTA CAPTURA / GESTÃO</small>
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
            O cadastro não libera acesso à empresa. O dono precisa vincular seu
            e-mail a uma pessoa da equipe.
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
  async function change(id: string, status: Task["status"]) {
    setBusy(true);
    setError("");
    try {
      await employeeStatus(store.workspaceId, id, status, store.revision);
      await store.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao salvar.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="employee-shell">
      <header className="employee-header">
        <div>
          <small>ALTA CAPTURA / EQUIPE</small>
          <h1>Minhas demandas</h1>
          <p>{store.email} · Acesso de funcionário</p>
        </div>
        <div>
          <button
            className="quiet"
            disabled={busy}
            onClick={() => void store.reload()}
          >
            Recarregar
          </button>
          <button
            className="quiet"
            disabled={busy}
            onClick={() => void store.disconnect()}
          >
            Sair da conta
          </button>
        </div>
      </header>
      {error || store.error ? <p role="alert">{error || store.error}</p> : null}
      <p>Você pode consultar suas entregas e atualizar o andamento.</p>
      <div className="record-grid">
        {store.data.tasks.map((task) => (
          <article className="record-card" key={task.id}>
            <h2>{task.title}</h2>
            <p>
              {store.data.clients.find((c) => c.id === task.clientId)?.name ||
                "Demanda interna"}
            </p>
            <p>
              {task.dueDate ? "Prazo: " + dateLabel(task.dueDate) : "Sem prazo"}
            </p>
            {task.notes ? <p className="client-notes">{task.notes}</p> : null}
            <label className="field">
              Andamento de {task.title}
              <select
                value={task.status}
                disabled={busy || !store.ready}
                onChange={(e) =>
                  void change(task.id, e.target.value as Task["status"])
                }
              >
                <option value="todo">A fazer</option>
                <option value="doing">Em andamento</option>
                <option value="done">Concluído</option>
              </select>
            </label>
          </article>
        ))}
      </div>
      {!store.data.tasks.length ? (
        <p>Nenhuma demanda atribuída a você.</p>
      ) : null}
      <h2>Clientes associados</h2>
      <div className="record-grid">
        {store.data.clients.map((client) => (
          <article className="record-card" key={client.id}>
            <h3>{client.name}</h3>
            <p>{client.service || "Serviço não informado"}</p>
          </article>
        ))}
      </div>
    </main>
  );
}
