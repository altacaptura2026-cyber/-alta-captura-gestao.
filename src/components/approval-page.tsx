"use client";
// Página que o cliente abre pelo link: vê o conteúdo e aprova ou pede ajuste. Sem login.
import { useEffect, useState } from "react";
import { AltaMark } from "./brand";
import { dateLabel } from "@/lib/model";

type View = {
  agency: string;
  client: string;
  title: string;
  format: string;
  postDate: string | null;
  caption: string;
  previewUrl: string;
  stage: string;
  approvals: { at: string; decision: "approved" | "changes"; name: string; comment: string }[];
};

export function ApprovalPage({ token }: { token: string }) {
  const [view, setView] = useState<View | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [done, setDone] = useState<"" | "approved" | "changes">(""),
    [mode, setMode] = useState<"" | "changes">(""),
    [name, setName] = useState(""),
    [comment, setComment] = useState("");
  async function load() {
    const r = await fetch("/api/public/approval/" + encodeURIComponent(token), { cache: "no-store" });
    const body = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(body.error || "Link indisponível.");
    setView(body as View);
  }
  useEffect(() => {
    try {
      setName(localStorage.getItem("aprovacao-nome") || "");
    } catch {}
    void load().catch((e) => setError(e.message));
  }, [token]);
  async function decide(decision: "approved" | "changes") {
    setBusy(true);
    setError("");
    try {
      const r = await fetch("/api/public/approval/" + encodeURIComponent(token), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision, name, comment: decision === "changes" ? comment : comment || undefined }),
      });
      const body = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(body.error || "Não foi possível enviar.");
      try {
        localStorage.setItem("aprovacao-nome", name);
      } catch {}
      setDone(decision);
      setMode("");
      setComment("");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível enviar.");
    } finally {
      setBusy(false);
    }
  }
  const last = view?.approvals[view.approvals.length - 1];
  return (
    <main className="approval-shell">
      <header className="approval-brand">
        <AltaMark size={26} />
        <span>{view?.agency || "Alta Captura"}</span>
        <small>Aprovação de conteúdo</small>
      </header>
      {!view && !error ? <p className="approval-loading">Carregando…</p> : null}
      {error && !view ? (
        <section className="approval-card">
          <h1>Link indisponível</h1>
          <p>{error}</p>
        </section>
      ) : null}
      {view ? (
        <section className="approval-card">
          {view.client ? <p className="approval-client">{view.client}</p> : null}
          <h1>{view.title}</h1>
          <p className="approval-meta">
            <span className="content-format">{view.format}</span>
            {view.postDate ? <span>Postagem prevista: {dateLabel(view.postDate)}</span> : null}
          </p>
          {view.previewUrl ? (
            <a className="primary approval-open" href={view.previewUrl} target="_blank" rel="noopener noreferrer">
              Ver o conteúdo ↗
            </a>
          ) : (
            <p className="approval-note">A agência ainda não anexou o arquivo. Você pode aprovar pelo que foi combinado ou pedir para ver antes.</p>
          )}
          {view.caption ? (
            <div className="approval-caption">
              <strong>Legenda</strong>
              <p>{view.caption}</p>
            </div>
          ) : null}
          {done ? (
            <div className={"approval-result " + done}>
              {done === "approved" ? "Obrigado! Conteúdo aprovado. A agência já foi avisada." : "Recebido! A agência vai fazer os ajustes que você pediu."}
            </div>
          ) : last ? (
            <div className={"approval-result " + last.decision}>
              {last.decision === "approved" ? "Aprovado por " + last.name : "Ajuste pedido por " + last.name}
              {" em " + new Date(last.at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}. Você pode responder de novo se mudou algo.
            </div>
          ) : null}
          <div className="approval-form">
            <label className="field">
              Seu nome
              <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder="Como você se chama?" />
            </label>
            {mode === "changes" ? (
              <label className="field">
                O que precisa ajustar?
                <textarea value={comment} onChange={(e) => setComment(e.target.value)} maxLength={2000} rows={4} placeholder="Ex.: trocar a música, corrigir o preço na legenda…" autoFocus />
              </label>
            ) : null}
            <div className="approval-actions">
              {mode === "changes" ? (
                <>
                  <button className="primary" disabled={busy || !name.trim() || !comment.trim()} onClick={() => void decide("changes")}>
                    Enviar ajuste
                  </button>
                  <button className="quiet" disabled={busy} onClick={() => setMode("")}>
                    Voltar
                  </button>
                </>
              ) : (
                <>
                  <button className="primary approve" disabled={busy || !name.trim()} onClick={() => void decide("approved")}>
                    ✓ Aprovar
                  </button>
                  <button className="quiet" disabled={busy} onClick={() => setMode("changes")}>
                    Pedir ajuste
                  </button>
                </>
              )}
            </div>
            {error ? <p role="alert" className="approval-error">{error}</p> : null}
          </div>
          {view.approvals.length > 1 ? (
            <details className="approval-history">
              <summary>Histórico ({view.approvals.length})</summary>
              <ul>
                {view.approvals
                  .slice()
                  .reverse()
                  .map((a, i) => (
                    <li key={i}>
                      <strong>{a.decision === "approved" ? "Aprovado" : "Ajuste"}</strong> · {a.name} ·{" "}
                      {new Date(a.at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}
                      {a.comment ? <p>{a.comment}</p> : null}
                    </li>
                  ))}
              </ul>
            </details>
          ) : null}
        </section>
      ) : null}
    </main>
  );
}
