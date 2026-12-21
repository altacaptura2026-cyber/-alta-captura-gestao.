"use client";
// Prospecção (só o dono): fila do dia, leads, ficha com mensagens de um clique e IA para escrever.
// Nada é enviado sozinho: cada botão abre o wa.me com o texto pronto para aquele lead.
import { useEffect, useMemo, useRef, useState } from "react";
import { Check, MessageCircle, Plus, Search, Sparkles, Upload, X } from "lucide-react";
import { dateLabel, today, type Data, type Lead, type LeadStage, type LeadStep } from "@/lib/model";
import {
  DAILY_NEW_LIMIT,
  LEAD_STAGES,
  LEAD_STEPS,
  dayQueue,
  defaultTemplates,
  duplicatePhone,
  expiredLeads,
  hasPlaceholder,
  instagramUrl,
  leadStageLabel,
  leadToClient,
  messageFor,
  nextAction,
  nextContactDate,
  parseLeadsCsv,
  prospectStats,
  recordReply,
  recordStep,
  setStage,
  stepLabel,
  type CsvRow,
  type QueueItem,
  type Templates,
} from "@/lib/prospecting";
import { phoneForWhatsapp, whatsappUrl } from "@/lib/whatsapp-link";
import { getProspectingSettings, saveProspectingSettings, suggestMessage, type AiSuggestInput, type ProspectingSettings } from "@/lib/cloud";

type Props = {
  data: Data;
  busy: boolean;
  canEdit: boolean;
  commit: (next: Data) => Promise<boolean>;
  notify: (message: string) => void;
  workspaceId: string;
  /** Mensagens padrão e IA ficam no servidor; no modo local valem só os textos padrão. */
  cloud: boolean;
};
type Tab = "hoje" | "leads" | "config";
const STAGE_BADGE: Record<LeadStage, string> = { novo: "", abordado: "pending", respondeu: "doing", reuniao: "doing", proposta: "doing", fechado: "paid", sem_interesse: "paused" };
const stamp = () => new Date().toISOString();
const daysLate = (date: string, now: string) => Math.round((Date.parse(now + "T12:00:00Z") - Date.parse(date + "T12:00:00Z")) / 864e5);

export function Prospecting({ data, busy, canEdit, commit, notify, workspaceId, cloud }: Props) {
  const now = today();
  const [tab, setTab] = useState<Tab>("hoje"),
    [editing, setEditing] = useState<string | "new" | null>(null),
    [importing, setImporting] = useState(false),
    [settings, setSettings] = useState<ProspectingSettings | null>(null);
  useEffect(() => {
    if (cloud) getProspectingSettings(workspaceId).then(setSettings).catch(() => undefined);
  }, [cloud, workspaceId]);
  const templates = useMemo<Templates>(() => ({ ...defaultTemplates(), ...((settings?.templates || {}) as Partial<Templates>) }), [settings]);
  const queue = dayQueue(data, now);
  const stats = prospectStats(data, now);

  // Depois do Retorno 2 sem resposta, o lead vira "Sem interesse" (gravado quando o dono abre a tela).
  const expiring = useRef(false);
  useEffect(() => {
    if (!canEdit || busy || expiring.current) return;
    const gone = expiredLeads(data, now);
    if (!gone.length) return;
    expiring.current = true;
    const byId = new Map(gone.map((l) => [l.id, l]));
    void commit({ ...data, leads: data.leads.map((l) => byId.get(l.id) || l) }).finally(() => (expiring.current = false));
  }, [data, now, canEdit, busy, commit]);

  const save = async (lead: Lead, message?: string) => {
    const exists = data.leads.some((l) => l.id === lead.id);
    const ok = await commit({ ...data, leads: exists ? data.leads.map((l) => (l.id === lead.id ? lead : l)) : [lead, ...data.leads] });
    if (ok && message) notify(message);
    return ok;
  };
  /** Um clique: abre o WhatsApp com o texto pronto e registra o passo. */
  const send = (lead: Lead, step: LeadStep, text: string) => {
    if (!phoneForWhatsapp(lead.phone)) {
      notify("Este lead está sem WhatsApp válido. Corrija o número na ficha.");
      setEditing(lead.id);
      return false;
    }
    if (hasPlaceholder(text)) {
      notify("Troque os trechos entre [colchetes] antes de enviar.");
      setEditing(lead.id);
      return false;
    }
    window.open(whatsappUrl(lead.phone, text), "_blank", "noopener");
    void save(recordStep(lead, step, stamp(), text));
    return true;
  };
  const convert = async (lead: Lead) => {
    const { client, lead: closed } = leadToClient(lead, now, crypto.randomUUID());
    const ok = await commit({ ...data, clients: [...data.clients, client], leads: data.leads.map((l) => (l.id === lead.id ? closed : l)) });
    if (ok) notify(lead.company + " agora é cliente. Complete mensalidade e vencimento em Clientes.");
    return ok;
  };

  const row = ({ lead, action }: QueueItem) => {
    const late = daysLate(action.date, now);
    const label = action.step === "abertura" ? "Enviar abertura" : action.step === "contato" ? "Abrir contato" : "Enviar " + stepLabel(action.step).toLowerCase();
    return (
      <li key={lead.id} className="queue-row">
        <button className="queue-who" onClick={() => setEditing(lead.id)}>
          <strong>{lead.company}</strong>
          <small>
            {[lead.niche, lead.district, action.step === "abertura" ? "" : late > 0 ? "venceu há " + late + (late === 1 ? " dia" : " dias") : "para hoje"].filter(Boolean).join(" · ") || "Sem detalhes"}
          </small>
        </button>
        <button
          className="primary"
          disabled={busy || !canEdit}
          onClick={() => (action.step === "contato" ? setEditing(lead.id) : send(lead, action.step, messageFor(action.step, lead, templates)))}
        >
          {action.step === "contato" ? null : <MessageCircle size={15} />} {label}
        </button>
      </li>
    );
  };

  return (
    <div className="prospecting">
      <section className="prospect-stats" aria-label="Números da prospecção">
        <div><small>Abordados na semana</small><strong>{stats.approachedWeek}</strong></div>
        <div><small>Taxa de resposta</small><strong>{stats.approached ? stats.replyRate + "%" : "—"}</strong></div>
        <div><small>Reuniões marcadas</small><strong>{stats.meetings}</strong></div>
        <div><small>Clientes fechados</small><strong>{stats.closed}</strong></div>
      </section>

      <div className="prospect-bar">
        <div className="segment-bar" role="tablist" aria-label="Prospecção">
          {([["hoje", "Para hoje" + (queue.total ? " · " + queue.total : "")], ["leads", "Leads · " + data.leads.filter((l) => !l.archived).length], ["config", "Mensagens e IA"]] as [Tab, string][]).map(([key, label]) => (
            <button key={key} role="tab" aria-selected={tab === key} className={tab === key ? "active" : ""} onClick={() => setTab(key)}>
              {label}
            </button>
          ))}
        </div>
        {canEdit ? (
          <div className="prospect-actions">
            <button className="quiet" disabled={busy} onClick={() => setImporting(true)}><Upload size={15} /> Importar CSV</button>
            <button className="primary" disabled={busy} onClick={() => setEditing("new")}><Plus size={15} /> Novo lead</button>
          </div>
        ) : null}
      </div>

      {tab === "hoje" ? (
        <>
          <section className="panel prospect-queue">
            {queue.total ? (
              <>
                {queue.returns.length ? (
                  <>
                    <h3>Retornos vencidos <em className="count">{queue.returns.length}</em></h3>
                    <ul>{queue.returns.map(row)}</ul>
                  </>
                ) : null}
                {queue.fresh.length ? (
                  <>
                    <h3>Novos para abordar <span>{queue.approachedToday} de {DAILY_NEW_LIMIT} hoje</span></h3>
                    <ul>{queue.fresh.map(row)}</ul>
                  </>
                ) : null}
                {queue.held ? <p className="muted">Mais {queue.held} {queue.held === 1 ? "lead novo fica" : "leads novos ficam"} para amanhã (limite de {DAILY_NEW_LIMIT} por dia).</p> : null}
              </>
            ) : queue.done ? (
              <div className="queue-done">
                <span className="queue-check"><Check size={20} /></span>
                <strong>Fila do dia concluída</strong>
                <p>{queue.held ? "Você chegou ao limite de " + DAILY_NEW_LIMIT + " abordagens novas. Os outros " + queue.held + " ficam para amanhã." : "Nada mais para enviar hoje. Os retornos voltam para cá na data certa."}</p>
              </div>
            ) : (
              <div className="queue-done">
                <strong>Nenhum lead na fila</strong>
                <p>Cadastre um lead ou importe uma lista em CSV para começar.</p>
              </div>
            )}
          </section>
          {stats.byNiche.length ? (
            <section className="panel prospect-niches">
              <h3>Onde responde mais</h3>
              <table>
                <thead><tr><th>Nicho</th><th>Abordados</th><th>Responderam</th><th>Resposta</th><th>Fechados</th></tr></thead>
                <tbody>
                  {stats.byNiche.map((n) => (
                    <tr key={n.niche}><td>{n.niche}</td><td>{n.approached}</td><td>{n.replied}</td><td><b>{n.replyRate}%</b></td><td>{n.closed}</td></tr>
                  ))}
                </tbody>
              </table>
            </section>
          ) : null}
        </>
      ) : tab === "leads" ? (
        <LeadsTable data={data} now={now} onOpen={setEditing} />
      ) : (
        <ProspectSettings cloud={cloud} workspaceId={workspaceId} settings={settings} onSaved={setSettings} notify={notify} canEdit={canEdit} />
      )}

      {editing ? (
        <LeadSheet
          key={editing}
          lead={editing === "new" ? null : data.leads.find((l) => l.id === editing) || null}
          data={data}
          now={now}
          templates={templates}
          busy={busy}
          canEdit={canEdit}
          ai={cloud ? { workspaceId, ready: Boolean(settings?.aiConfigured) } : null}
          onClose={() => setEditing(null)}
          onSave={save}
          onSend={send}
          onConvert={convert}
          onConfigureAi={() => { setEditing(null); setTab("config"); }}
          notify={notify}
        />
      ) : null}
      {importing ? <ImportDialog data={data} busy={busy} onClose={() => setImporting(false)} commit={commit} notify={notify} /> : null}
    </div>
  );
}

function LeadsTable({ data, now, onOpen }: { data: Data; now: string; onOpen: (id: string) => void }) {
  const [search, setSearch] = useState(""), [stage, setStageFilter] = useState<LeadStage | "all">("all"), [niche, setNiche] = useState("all");
  const leads = data.leads.filter((l) => !l.archived);
  const niches = [...new Set(leads.map((l) => l.niche?.trim()).filter((n): n is string => Boolean(n)))].sort((a, b) => a.localeCompare(b, "pt-BR"));
  const term = search.trim().toLowerCase(), digits = search.replace(/\D/g, "");
  const list = leads
    .filter((l) => (stage === "all" || l.stage === stage) && (niche === "all" || l.niche?.trim() === niche))
    .filter((l) => !term || [l.company, l.niche, l.district, l.instagram].some((v) => v?.toLowerCase().includes(term)) || (digits.length >= 4 && (l.phone || "").replace(/\D/g, "").includes(digits)))
    .sort((a, b) => (nextContactDate(a, now) || "9999").localeCompare(nextContactDate(b, now) || "9999") || (b.createdAt || "").localeCompare(a.createdAt || ""));
  return (
    <section className="panel prospect-leads">
      <div className="prospect-filters">
        <label className="search"><Search size={16} /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar por nome, nicho, bairro ou WhatsApp" aria-label="Buscar leads" /></label>
        <select value={stage} onChange={(e) => setStageFilter(e.target.value as LeadStage | "all")} aria-label="Filtrar por status">
          <option value="all">Todos os status</option>
          {LEAD_STAGES.map((s) => <option key={s.key} value={s.key}>{s.label} ({leads.filter((l) => l.stage === s.key).length})</option>)}
        </select>
        <select value={niche} onChange={(e) => setNiche(e.target.value)} aria-label="Filtrar por nicho">
          <option value="all">Todos os nichos</option>
          {niches.map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
      </div>
      {list.length ? (
        <div className="table-scroll">
          <table className="leads-table">
            <thead><tr><th>Negócio</th><th>Nicho</th><th>Bairro</th><th>WhatsApp</th><th>Instagram</th><th>Status</th><th>Próximo contato</th></tr></thead>
            <tbody>
              {list.map((l) => {
                const next = nextContactDate(l, now);
                const ig = instagramUrl(l.instagram);
                return (
                  <tr key={l.id}>
                    <td data-label="Negócio"><button className="lead-name" onClick={() => onOpen(l.id)}>{l.company}</button>{l.observation ? <small>{l.observation}</small> : null}</td>
                    <td data-label="Nicho">{l.niche || "—"}</td>
                    <td data-label="Bairro">{l.district || "—"}</td>
                    <td data-label="WhatsApp">{l.phone || "—"}</td>
                    <td data-label="Instagram">{ig ? <a href={ig} target="_blank" rel="noopener noreferrer">{"@" + ig.split("/").pop()}</a> : "—"}</td>
                    <td data-label="Status"><span className={"badge " + STAGE_BADGE[l.stage]}>{leadStageLabel(l.stage)}</span></td>
                    <td data-label="Próximo contato" className={next && next < now ? "late" : ""}>{next ? dateLabel(next) : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="muted">{leads.length ? "Nenhum lead com esse filtro." : "Nenhum lead ainda. Use Novo lead ou Importar CSV."}</p>
      )}
    </section>
  );
}

function LeadSheet({
  lead, data, now, templates, busy, canEdit, ai, onClose, onSave, onSend, onConvert, onConfigureAi, notify,
}: {
  lead: Lead | null;
  data: Data;
  now: string;
  templates: Templates;
  busy: boolean;
  canEdit: boolean;
  ai: { workspaceId: string; ready: boolean } | null;
  onClose: () => void;
  onSave: (lead: Lead, message?: string) => Promise<boolean>;
  onSend: (lead: Lead, step: LeadStep, text: string) => boolean;
  onConvert: (lead: Lead) => Promise<boolean>;
  onConfigureAi: () => void;
  notify: (message: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState<Lead>(() => lead || { id: crypto.randomUUID(), company: "", channel: "whatsapp", stage: "novo", createdAt: now });
  const [error, setError] = useState(""),
    [step, setStep] = useState<LeadStep | null>(null),
    [stepText, setStepText] = useState(""),
    [reply, setReply] = useState(""),
    [answer, setAnswer] = useState(""),
    [tip, setTip] = useState(""),
    [thinking, setThinking] = useState("");
  const isNew = !lead;
  const opening = draft.opening ?? (draft.company ? messageFor("abertura", draft, templates) : "");
  useEffect(() => {
    dialog.current?.showModal();
    return () => dialog.current?.close();
  }, []);
  const set = (patch: Partial<Lead>) => setDraft((d) => ({ ...d, ...patch }));
  /** Confere nome e WhatsApp duplicado e devolve o lead pronto para gravar. */
  const ready = (): Lead | null => {
    const company = draft.company.trim();
    if (!company) return setError("Informe o nome do negócio."), null;
    if (draft.phone?.trim() && !phoneForWhatsapp(draft.phone)) return setError("WhatsApp inválido. Use DDD + número."), null;
    const twin = duplicatePhone(data.leads, draft.phone, draft.id);
    if (twin) return setError("Este WhatsApp já está cadastrado em " + twin.company + "."), null;
    setError("");
    const clean: Lead = { ...draft, company };
    for (const k of ["niche", "district", "phone", "instagram", "observation", "opening", "nextContact"] as const) {
      const v = clean[k]?.trim();
      if (v) clean[k] = v;
      else delete clean[k];
    }
    return clean;
  };
  const history = (extra?: { who: "lead"; text: string }) => [
    ...(draft.log || []).filter((g) => g.text).map((g) => ({ who: g.step === "resposta" ? ("lead" as const) : ("agencia" as const), text: g.text! })),
    ...(extra ? [extra] : []),
  ];
  const askAi = async (kind: AiSuggestInput["kind"], current: string, extra?: { who: "lead"; text: string }) => {
    if (!ai) return null;
    if (!ai.ready) return notify("Ligue a IA em Mensagens e IA (precisa da chave)."), onConfigureAi(), null;
    if (!draft.company.trim()) return setError("Informe o nome do negócio antes de pedir a sugestão."), null;
    setThinking(kind);
    setError("");
    try {
      const out = await suggestMessage(ai.workspaceId, {
        kind,
        lead: { company: draft.company, niche: draft.niche, district: draft.district, instagram: draft.instagram, observation: draft.observation, stage: leadStageLabel(draft.stage) },
        history: history(extra),
        draft: current.trim() || undefined,
      });
      setTip(out.tip);
      return out.text;
    } catch (e) {
      setError(e instanceof Error ? e.message : "A IA não respondeu.");
      return null;
    } finally {
      setThinking("");
    }
  };
  const sendStep = (s: LeadStep, text: string) => {
    const clean = ready();
    if (!clean) return;
    if (!text.trim()) return setError("Escreva a mensagem antes de enviar.");
    if (hasPlaceholder(text)) return setError("Troque os trechos entre [colchetes] antes de enviar.");
    if (!phoneForWhatsapp(clean.phone)) return setError("Informe o WhatsApp do lead para enviar.");
    const withText = s === "abertura" ? { ...clean, opening: text.trim() } : { ...clean, messages: { ...(clean.messages || {}), [s]: text.trim() } };
    if (onSend(withText, s, text.trim())) onClose();
  };
  const next = nextAction(draft, now);
  const AiButton = ({ kind, onText, current }: { kind: AiSuggestInput["kind"]; onText: (t: string) => void; current: string }) =>
    ai ? (
      <button type="button" className="quiet ai-button" disabled={Boolean(thinking) || !canEdit} onClick={async () => { const t = await askAi(kind, current); if (t) onText(t); }}>
        <Sparkles size={15} /> {thinking === kind ? "Escrevendo…" : current.trim() ? "Melhorar com IA" : "Sugerir com IA"}
      </button>
    ) : null;
  return (
    <dialog ref={dialog} className="record-dialog lead-editor lead-sheet" aria-labelledby="lead-title" onCancel={(e) => { e.preventDefault(); onClose(); }}>
      <div className="modal-head">
        <div>
          <h2 id="lead-title">{isNew ? "Novo lead" : draft.company || "Lead"}</h2>
          {!isNew ? <small>{next ? (next.step === "contato" ? "Contato marcado" : stepLabel(next.step)) + " em " + dateLabel(next.date) : leadStageLabel(draft.stage)}</small> : null}
        </div>
        <button type="button" className="icon-button" aria-label="Fechar" onClick={onClose}><X size={18} /></button>
      </div>
      <div className="lead-body">
        <div className="lead-grid">
          <label className="field wide">Nome do negócio<input value={draft.company} onChange={(e) => set({ company: e.target.value })} maxLength={200} autoFocus={isNew} disabled={!canEdit} /></label>
          <label className="field">Nicho<input value={draft.niche || ""} onChange={(e) => set({ niche: e.target.value })} placeholder="Ex.: Estética" maxLength={100} disabled={!canEdit} /></label>
          <label className="field">Bairro<input value={draft.district || ""} onChange={(e) => set({ district: e.target.value })} maxLength={100} disabled={!canEdit} /></label>
          <label className="field">WhatsApp<input value={draft.phone || ""} onChange={(e) => set({ phone: e.target.value })} placeholder="(84) 99999-0000" inputMode="tel" maxLength={40} disabled={!canEdit} /></label>
          <label className="field">Instagram<input value={draft.instagram || ""} onChange={(e) => set({ instagram: e.target.value })} placeholder="@perfil" maxLength={100} disabled={!canEdit} /></label>
          <label className="field wide">Observação (um fato real do negócio)<textarea value={draft.observation || ""} onChange={(e) => set({ observation: e.target.value })} rows={2} maxLength={600} placeholder="Ex.: o último post foi há 3 semanas" disabled={!canEdit} /></label>
          {!isNew ? (
            <>
              <label className="field">Status
                <select value={draft.stage} onChange={(e) => setDraft((d) => setStage(d, e.target.value as LeadStage, stamp()))} disabled={!canEdit}>
                  {LEAD_STAGES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
                </select>
              </label>
              <label className="field">Próximo contato
                {draft.stage === "novo" || draft.stage === "abordado" ? (
                  <input value={next ? dateLabel(next.date) + " (automático)" : "Sem retorno pendente"} readOnly />
                ) : (
                  <input type="date" value={draft.nextContact || ""} onChange={(e) => set({ nextContact: e.target.value })} disabled={!canEdit || draft.stage === "fechado" || draft.stage === "sem_interesse"} />
                )}
              </label>
            </>
          ) : null}
        </div>

        <section className="lead-block">
          <h3>Mensagem de abertura</h3>
          <textarea value={opening} onChange={(e) => set({ opening: e.target.value })} rows={4} maxLength={2000} placeholder="Preencha o nome do negócio para montar a mensagem" aria-label="Mensagem de abertura" disabled={!canEdit} />
          <div className="lead-row">
            <AiButton kind="abertura" current={draft.opening ?? ""} onText={(t) => set({ opening: t })} />
            <button type="button" className="primary" disabled={busy || !canEdit} onClick={() => sendStep("abertura", opening)}><MessageCircle size={15} /> Enviar abertura</button>
          </div>
        </section>

        {!isNew ? (
          <>
            <section className="lead-block">
              <h3>Próximos passos</h3>
              <div className="step-buttons" role="group" aria-label="Próximos passos">
                {LEAD_STEPS.filter((s) => s.key !== "abertura").map((s) => (
                  <button key={s.key} type="button" className={"quiet" + (step === s.key ? " on" : "")} aria-pressed={step === s.key} title={s.hint} onClick={() => { setStep(step === s.key ? null : s.key); setStepText(messageFor(s.key, draft, templates)); setTip(""); }}>
                    {s.label}
                  </button>
                ))}
              </div>
              {step ? (
                <>
                  <textarea value={stepText} onChange={(e) => setStepText(e.target.value)} rows={4} maxLength={2000} aria-label={"Mensagem: " + stepLabel(step)} disabled={!canEdit} />
                  <div className="lead-row">
                    <AiButton kind={step} current={stepText} onText={setStepText} />
                    <button type="button" className="primary" disabled={busy || !canEdit} onClick={() => sendStep(step, stepText)}><MessageCircle size={15} /> Enviar no WhatsApp</button>
                  </div>
                </>
              ) : null}
            </section>

            <section className="lead-block">
              <h3>O lead respondeu?</h3>
              <p className="muted">Cole aqui o que ele escreveu. A resposta fica no histórico, o lead vira &quot;Respondeu&quot;{ai?.ready ? " e a IA sugere o que mandar em seguida" : ""}.</p>
              <textarea value={reply} onChange={(e) => setReply(e.target.value)} rows={3} maxLength={4000} placeholder="Cole a mensagem do lead" aria-label="Resposta do lead" disabled={!canEdit} />
              <div className="lead-row">
                <button
                  type="button"
                  className="quiet"
                  disabled={busy || !canEdit || !reply.trim() || Boolean(thinking)}
                  onClick={async () => {
                    const clean = ready();
                    if (!clean) return;
                    const text = reply.trim();
                    const updated = recordReply(clean, text, stamp());
                    if (!(await onSave(updated))) return;
                    setDraft(updated);
                    setReply("");
                    if (ai?.ready) {
                      const t = await askAi("resposta", "", { who: "lead", text });
                      if (t) setAnswer(t);
                    }
                  }}
                >
                  {ai?.ready ? <Sparkles size={15} /> : null} {thinking === "resposta" ? "Pensando na resposta…" : ai?.ready ? "Registrar e sugerir resposta" : "Registrar resposta"}
                </button>
              </div>
              {answer ? (
                <>
                  <textarea value={answer} onChange={(e) => setAnswer(e.target.value)} rows={4} maxLength={2000} aria-label="Sua próxima mensagem" />
                  <div className="lead-row">
                    <button type="button" className="quiet ai-button" disabled={Boolean(thinking)} onClick={async () => { const t = await askAi("resposta", answer); if (t) setAnswer(t); }}><Sparkles size={15} /> Outra sugestão</button>
                    <a
                      className="primary"
                      href={hasPlaceholder(answer) || !phoneForWhatsapp(draft.phone) ? undefined : whatsappUrl(draft.phone, answer.trim())}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => {
                        if (hasPlaceholder(answer)) return e.preventDefault(), setError("Troque os trechos entre [colchetes] antes de enviar.");
                        if (!phoneForWhatsapp(draft.phone)) return e.preventDefault(), setError("Informe o WhatsApp do lead para enviar.");
                        const sent: Lead = { ...draft, log: [...(draft.log || []), { at: stamp(), step: "mensagem" as const, text: answer.trim() }].slice(-200) };
                        setDraft(sent);
                        setAnswer("");
                        void onSave(sent);
                      }}
                    >
                      <MessageCircle size={15} /> Enviar no WhatsApp
                    </a>
                  </div>
                </>
              ) : null}
            </section>
            {tip ? <p className="ai-tip"><Sparkles size={14} /> {tip}</p> : null}

            {draft.log?.length ? (
              <section className="lead-block">
                <h3>Histórico</h3>
                <ol className="lead-log">
                  {[...draft.log].reverse().map((g, i) => (
                    <li key={g.at + i} className={g.step === "resposta" ? "from-lead" : ""}>
                      <small>{stepLabel(g.step)} · {new Date(g.at.length > 10 ? g.at : g.at + "T12:00:00").toLocaleString("pt-BR", g.at.length > 10 ? { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" } : { day: "2-digit", month: "2-digit" })}</small>
                      {g.text ? <p>{g.text}</p> : null}
                    </li>
                  ))}
                </ol>
              </section>
            ) : null}
          </>
        ) : null}
        {error ? <p className="lead-error" role="alert">{error}</p> : null}
      </div>
      <div className="modal-footer">
        {canEdit ? (
          <button type="button" className="primary" disabled={busy} onClick={async () => { const clean = ready(); if (clean && (await onSave(clean, isNew ? "Lead cadastrado." : "Lead salvo."))) onClose(); }}>
            Salvar
          </button>
        ) : null}
        {canEdit && !isNew && !draft.clientId ? (
          <button type="button" className="quiet" disabled={busy} onClick={async () => { const clean = ready(); if (clean && (await onConvert(clean))) onClose(); }}>Fechou: virar cliente</button>
        ) : null}
        {canEdit && !isNew ? (
          <button type="button" className="text-button" disabled={busy} onClick={async () => { if (await onSave({ ...draft, archived: true }, "Lead arquivado.")) onClose(); }}>Arquivar</button>
        ) : null}
      </div>
    </dialog>
  );
}

function ImportDialog({ data, busy, onClose, commit, notify }: { data: Data; busy: boolean; onClose: () => void; commit: (next: Data) => Promise<boolean>; notify: (m: string) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [text, setText] = useState(""), [rows, setRows] = useState<CsvRow[] | null>(null), [missing, setMissing] = useState<string[]>([]);
  useEffect(() => {
    dialog.current?.showModal();
    return () => dialog.current?.close();
  }, []);
  const read = (value: string) => {
    setText(value);
    if (!value.trim()) return setRows(null), setMissing([]);
    const out = parseLeadsCsv(value, data.leads);
    setRows(out.rows);
    setMissing(out.missingColumns);
  };
  const good = (rows || []).filter((r) => !r.problem);
  return (
    <dialog ref={dialog} className="record-dialog lead-editor lead-sheet" aria-labelledby="import-title" onCancel={(e) => { e.preventDefault(); onClose(); }}>
      <div className="modal-head">
        <div>
          <h2 id="import-title">Importar leads por CSV</h2>
          <small>Colunas: nome, nicho, bairro, whatsapp, instagram, observação. Nome e WhatsApp são obrigatórios.</small>
        </div>
        <button type="button" className="icon-button" aria-label="Fechar" onClick={onClose}><X size={18} /></button>
      </div>
      <div className="lead-body">
        <label className="field">Arquivo CSV
          <input type="file" accept=".csv,text/csv,text/plain" onChange={async (e) => { const f = e.target.files?.[0]; if (f) read(await f.text()); }} />
        </label>
        <label className="field">Ou cole a planilha aqui
          <textarea value={text} onChange={(e) => read(e.target.value)} rows={4} placeholder={"nome;nicho;bairro;whatsapp;instagram;observação\nStudio Bela;Estética;Lagoa Nova;(84) 99999-0000;@studiobela;Último post há 3 semanas"} />
        </label>
        {missing.length ? <p className="lead-error" role="alert">Não encontrei a coluna {missing.join(" nem a coluna ")}. A primeira linha precisa ter os nomes das colunas.</p> : null}
        {rows?.length ? (
          <>
            <p className="muted">{good.length} {good.length === 1 ? "lead entra" : "leads entram"}{rows.length - good.length ? " · " + (rows.length - good.length) + " ficam de fora" : ""}.</p>
            <div className="table-scroll import-preview">
              <table className="leads-table plain">
                <thead><tr><th>Linha</th><th>Negócio</th><th>WhatsApp</th><th>Nicho</th><th>Situação</th></tr></thead>
                <tbody>
                  {rows.slice(0, 200).map((r) => (
                    <tr key={r.line} className={r.problem ? "bad" : ""}>
                      <td>{r.line}</td><td>{r.lead.company || "—"}</td><td>{r.lead.phone || "—"}</td><td>{r.lead.niche || "—"}</td>
                      <td>{r.problem ? r.problem : "Entra"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {rows.length > 200 ? <p className="muted">Mostrando as 200 primeiras linhas de {rows.length}.</p> : null}
          </>
        ) : null}
      </div>
      <div className="modal-footer">
        <button
          type="button"
          className="primary"
          disabled={busy || !good.length}
          onClick={async () => {
            const createdAt = today();
            const fresh: Lead[] = good.map((r) => ({ id: crypto.randomUUID(), channel: "whatsapp", stage: "novo", createdAt, ...r.lead }));
            if (await commit({ ...data, leads: [...fresh, ...data.leads] })) {
              notify(fresh.length + (fresh.length === 1 ? " lead importado." : " leads importados."));
              onClose();
            }
          }}
        >
          {good.length ? "Importar " + good.length + (good.length === 1 ? " lead" : " leads") : "Importar"}
        </button>
        <button type="button" className="quiet" onClick={onClose}>Cancelar</button>
      </div>
    </dialog>
  );
}

function ProspectSettings({
  cloud, workspaceId, settings, onSaved, notify, canEdit,
}: {
  cloud: boolean;
  workspaceId: string;
  settings: ProspectingSettings | null;
  onSaved: (s: ProspectingSettings) => void;
  notify: (m: string) => void;
  canEdit: boolean;
}) {
  const defaults = defaultTemplates();
  const [texts, setTexts] = useState<Record<string, string>>({}), [about, setAbout] = useState(""), [key, setKey] = useState(""), [model, setModel] = useState(""), [busy, setBusy] = useState(false), [error, setError] = useState("");
  useEffect(() => {
    if (!settings) return;
    setTexts(settings.templates);
    setAbout(settings.about);
    setModel(settings.aiModel);
  }, [settings]);
  if (!cloud) return <section className="panel prospect-config"><p className="muted">As mensagens padrão e a IA ficam disponíveis no sistema publicado. Aqui valem os textos padrão.</p></section>;
  if (!settings) return <section className="panel prospect-config"><p className="muted" role="status">Carregando…</p></section>;
  const run = async (patch: Parameters<typeof saveProspectingSettings>[1], done: string) => {
    setBusy(true);
    setError("");
    try {
      onSaved(await saveProspectingSettings(workspaceId, patch));
      notify(done);
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível salvar.");
      return false;
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <section className="panel prospect-config">
        <h3>Mensagens padrão</h3>
        <p className="muted">Valem para todos os leads; em cada lead você ainda ajusta antes de enviar. Use {"{negocio}"}, {"{nicho}"}, {"{bairro}"} e {"{observacao}"}. O que estiver entre [colchetes] precisa ser trocado na hora de enviar.</p>
        {LEAD_STEPS.map((s) => (
          <label key={s.key} className="field">
            {s.label.replace("Enviar abertura", "Abertura")} <span className="hint">{s.hint}</span>
            <textarea value={texts[s.key] ?? defaults[s.key]} onChange={(e) => setTexts({ ...texts, [s.key]: e.target.value })} rows={3} maxLength={2000} disabled={!canEdit} />
          </label>
        ))}
        <div className="lead-row">
          <button className="primary" disabled={busy || !canEdit} onClick={() => void run({ templates: Object.fromEntries(LEAD_STEPS.map((s) => [s.key, (texts[s.key] ?? defaults[s.key]) === defaults[s.key] ? "" : texts[s.key]])) }, "Mensagens salvas.")}>Salvar mensagens</button>
          <button className="quiet" disabled={busy || !canEdit} onClick={() => { setTexts({}); void run({ templates: {} }, "Mensagens voltaram ao padrão."); }}>Voltar ao padrão</button>
        </div>
      </section>

      <section className="panel prospect-config">
        <h3>IA para escrever <span className={"badge " + (settings.aiConfigured ? "paid" : "")}>{settings.aiConfigured ? "Ligada" : "Desligada"}</span></h3>
        <p className="muted">
          A IA escreve a abertura a partir dos dados do lead e sugere a próxima mensagem quando você cola a resposta dele. Ela não lê nem envia nada no WhatsApp: você revisa e envia.
          Ela recebe o nome do negócio, nicho, bairro, Instagram, observação e as mensagens da conversa. O número de WhatsApp não é enviado.
        </p>
        <label className="field">
          Sobre a agência <span className="hint">o que vocês fazem, para quem e como falam; a IA só usa o que estiver aqui</span>
          <textarea value={about} onChange={(e) => setAbout(e.target.value)} rows={4} maxLength={3000} placeholder="Ex.: Agência de presença digital em Natal. Fazemos social media, captação de vídeo e artes para negócios locais." disabled={!canEdit} />
        </label>
        <div className="lead-grid">
          <label className="field">
            Chave da API da Anthropic {settings.aiConfigured ? <span className="hint">salva, termina em {settings.aiKeyEnd}</span> : null}
            <input type="password" value={key} onChange={(e) => setKey(e.target.value)} placeholder={settings.aiConfigured ? "Cole outra chave para trocar" : "sk-ant-…"} autoComplete="off" disabled={!canEdit} />
          </label>
          <label className="field">
            Modelo
            <select value={model} onChange={(e) => setModel(e.target.value)} disabled={!canEdit}>
              <option value="claude-haiku-5-5">Claude Haiku 5.5 (rápido e barato)</option>
              <option value="claude-sonnet-5-5">Claude Sonnet 5.5 (texto mais caprichado)</option>
              <option value="claude-opus-5-5">Claude Opus 5.5 (o mais capaz, mais caro)</option>
            </select>
          </label>
        </div>
        <p className="settings-hint">A chave é criada na sua conta da Anthropic (platform.claude.com, em API Keys) e o uso é cobrado lá. Ela fica guardada só no servidor e nunca volta para a tela.</p>
        {error ? <p className="lead-error" role="alert">{error}</p> : null}
        <div className="lead-row">
          <button className="primary" disabled={busy || !canEdit} onClick={async () => { if (await run({ about, aiModel: model, ...(key.trim() ? { aiKey: key.trim() } : {}) }, key.trim() ? "IA ligada." : "Salvo.")) setKey(""); }}>Salvar</button>
          {settings.aiConfigured ? <button className="text-button danger" disabled={busy || !canEdit} onClick={() => void run({ aiKey: "" }, "Chave removida. A IA foi desligada.")}>Remover chave</button> : null}
        </div>
      </section>
    </>
  );
}
