"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Wordmark } from "./brand";
import { acceptInvite, readInvite, type InviteView } from "@/lib/cloud";

/** Página pública do convite: a pessoa cria a senha e já entra. */
export function InvitePage({ token }: { token: string }) {
  const [view, setView] = useState<InviteView | null>(null),
    [gone, setGone] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    readInvite(token).then(setView).catch((e) => setGone(e instanceof Error ? e.message : "Convite indisponível."));
  }, [token]);
  if (gone)
    return (
      <main className="access-shell">
        <section className="access-card">
          <Wordmark />
          <h1>Convite indisponível</h1>
          <p>{gone}</p>
          <Link className="quiet" href="/entrar?perfil=funcionario">Já tenho acesso: entrar</Link>
        </section>
      </main>
    );
  if (!view)
    return (
      <main className="access-shell">
        <section className="access-card">
          <Wordmark />
          <p role="status">Abrindo o convite…</p>
        </section>
      </main>
    );
  const first = view.name.trim().split(/\s+/)[0];
  return (
    <main className="access-shell">
      <section className="access-card">
        <Wordmark sub={view.agency} />
        <h1>{first ? "Olá, " + first + "." : "Você foi convidado."}</h1>
        <p>
          A {view.agency} liberou seu acesso ao sistema{view.kind === "member" ? " como " + view.access : ""}. {view.askName ? "Preencha seu nome, seu e-mail e crie uma senha" : "Informe seu e-mail e crie uma senha"} para entrar.
        </p>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const fields = new FormData(e.currentTarget);
            setBusy(true);
            setError("");
            try {
              const done = await acceptInvite(token, String(fields.get("email")), String(fields.get("password")), String(fields.get("name") || ""));
              try {
                localStorage.setItem("alta-access-mode", done.kind === "employee" ? "employee" : "owner");
              } catch {}
              window.location.href = "/";
            } catch (err) {
              setError(err instanceof Error ? err.message : "Não foi possível criar o acesso.");
              setBusy(false);
            }
          }}
        >
          {view.askName ? (
            <label className="field">
              Seu nome
              <input name="name" autoComplete="name" minLength={2} maxLength={80} required />
            </label>
          ) : null}
          <label className="field">
            Seu e-mail
            <input name="email" type="email" autoComplete="username" required />
          </label>
          <label className="field">
            Crie uma senha (mínimo 8 caracteres)
            <input name="password" type="password" autoComplete="new-password" minLength={8} required />
          </label>
          {error ? <p role="alert">{error}</p> : null}
          <button className="primary" disabled={busy}>{busy ? "Criando acesso…" : "Criar acesso e entrar"}</button>
        </form>
        <p className="settings-hint">Guarde o e-mail e a senha: é com eles que você entra nas próximas vezes.</p>
      </section>
    </main>
  );
}
