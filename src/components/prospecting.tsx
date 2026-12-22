"use client";
// Prospecção (só o dono): lista de contatos com o botão do WhatsApp, números ao lado,
// biblioteca de aberturas, fila do dia e IA para sugerir respostas.
// Nada é enviado sozinho: cada botão abre o wa.me com o texto pronto para aquele contato.
import { useEffect, useMemo, useRef, useState } from "react";
import { Check, MessageCircle, Pencil, Plus, Search, Sparkles, Trash2, Upload, X } from "lucide-react";
import { dateLabel, today, type Data, type Lead, type LeadStage, type LeadStep } from "@/lib/model";
import {
  DAILY_NEW_LIMIT,
  LEAD_STAGES,
  LEAD_STEPS,
  MAX_OPENINGS,
  dayQueue,
  defaultTemplates,
  duplicatePhone,
  expiredLeads,
  fillTemplate,
  hasPlaceholder,
  leadStageLabel,
  leadToClient,
  messageFor,
  nextAction,
  openingsOrDefault,
  parseLeadsCsv,
  prospectStats,
  recordMessage,
  recordReply,
  recordStep,
  setStage,
  stepLabel,
  type CsvRow,
  type Opening,
  type QueueItem,
  type Templates,
} from "@/lib/prospecting";
import { DEFAULT_OPENINGS } from "@/lib/prospecting-defaults";
import { phoneForWhatsapp, whatsappUrl } from "@/lib/whatsapp-link";
import { getProspectingSettings, saveProspectingSettings, suggestMessage, type AiSuggestInput, type ProspectingSettings } from "@/lib/cloud";

type Props = {
  data: Data;
  busy: boolean;
  canEdit: boolean;
  commit: (next: Data) => Promise<boolean>;
  notify: (message: string) => void;
  workspaceId: string;
  /** Aberturas, mensagens padrão e IA ficam no servidor; no modo local valem só os textos padrão. */
  cloud: boolean;
};
type Tab = "contatos" | "hoje" | "config";
const STAGE_BADGE: Record<LeadStage, string> = { novo: "", abordado: "pending", respondeu: "doing", reuniao: "doing", proposta: "doing", fechado: "paid", sem_interesse: "paused" };
const stamp = () => new Date().toISOString();
const daysLate = (date: string, now: string) => Math.round((Date.parse(now + "T12:00:00Z") - Date.parse(date + "T12:00:00Z")) / 864e5);
type SendOpening = { id: string; title: string };

export function Prospecting({ data, busy, canEdit, commit, notify, workspaceId, cloud }: Props) {
  const now = today();
  const [tab, setTab] = useState<Tab>("contatos"),
    [editing, setEditing] = useState<string | null>(null),
    [importing, setImporting] = useState(false),
    [settings, setSettings] = useState<ProspectingSettings | null>(null);
  useEffect(() => {
    if (cloud) getProspectingSettings(workspaceId).then(setSettings).catch(() => undefined);
  }, [cloud, workspaceId]);
  const templates = useMemo<Templates>(() => ({ ...defaultTemplates(), ...((settings?.templates || {}) as Partial<Templates>) }), [settings]);
  const openings = useMemo(() => openingsOrDefault(settings?.openings), [settings]);
  const queue = dayQueue(data, now);
  const stats = prospectStats(data, now);

  // Depois do Retorno 2 sem resposta, o contato vira "Sem interesse" (gravado quando o dono abre a tela).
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
  /** Um clique: abre o WhatsApp com o texto pronto e registra o envio (passo da sequência ou mensagem avulsa). */
  const send = (lead: Lead, step: LeadStep | "mensagem", text: string, opening?: SendOpening) => {
    if (!phoneForWhatsapp(lead.phone)) {
      notify("Este contato está sem WhatsApp válido. Corrija o número.");
      return false;
    }
    if (hasPlaceholder(text)) {
      notify("Troque os trechos entre [colchetes] antes de enviar.");
      setEditing(lead.id);
      return false;
    }
    window.open(whatsappUrl(lead.phone, text), "_blank", "noopener");
    void save(step === "mensagem" ? recordMessage(lead, text, stamp()) : recordStep(lead, step, stamp(), text, opening));
    return true;
  };
  const convert = async (lead: Lead) => {
    const { client, lead: closed } = leadToClient(lead, now, crypto.randomUUID());
    const ok = await commit({ ...data, clients: [...data.clients, client], leads: data.leads.map((l) => (l.id === lead.id ? closed : l)) });
    if (ok) notify(lead.company + " agora é cliente. Complete mensalidade e vencimento em Clientes.");
    return ok;
  };
  /** Na fila, a abertura de um clique usa o texto do contato ou a primeira abertura da biblioteca. */
  const quickSend = (lead: Lead, step: LeadStep) => {
    if (step !== "abertura" || lead.opening?.trim()) return send(lead, step, messageFor(step, lead, templates));
    return send(lead, step, fillTemplate(openings[0].text, lead), openings[0]);
  };

  const row = ({ lead, action }: QueueItem) => {
    const late = daysLate(action.date, now);
    const label = action.step === "abertura" ? "Enviar abertura" : action.step === "contato" ? "Abrir contato" : "Enviar " + stepLabel(action.step).toLowerCase();
    return (
      <li key={lead.id} className="queue-row">
        <button className="queue-who" onClick={() => setEditing(lead.id)}>
          <strong>{lead.company}</strong>
          <small>
            {[lead.niche, action.step === "abertura" ? "" : late > 0 ? "venceu há " + late + (late === 1 ? " dia" : " dias") : "para hoje"].filter(Boolean).join(" · ") || "Sem detalhes"}
          </small>
        </button>
        <button className="primary" disabled={busy || !canEdit} onClick={() => (action.step === "contato" ? setEditing(lead.id) : quickSend(lead, action.step))}>
          {action.step === "contato" ? null : <MessageCircle size={15} />} {label}
        </button>
      </li>
    );
  };
  const total = data.leads.filter((l) => !l.archived).length;

  return (
    <div className="prospecting prospect-layout">
      <div className="prospect-main">
        <div className="prospect-bar">
          <div className="segment-bar" role="tablist" aria-label="Prospecção">
            {([["contatos", "Contatos · " + total], ["hoje", "Para hoje" + (queue.total ? " · " + queue.total : "")], ["config", "Aberturas e IA"]] as [Tab, string][]).map(([key, label]) => (
              <button key={key} role="tab" aria-selected={tab === key} className={tab === key ? "active" : ""} onClick={() => setTab(key)}>
                {label}
              </button>
            ))}
          </div>
          {canEdit && tab === "contatos" ? (
            <div className="prospect-actions">
              <button className="quiet" disabled={busy} onClick={() => setImporting(true)}><Upload size={15} /> Importar CSV</button>
            </div>
          ) : null}
        </div>

        {tab === "contatos" ? (
          <ContactsList data={data} busy={busy} canEdit={canEdit} onOpen={setEditing} onSave={save} />
        ) : tab === "hoje" ? (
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
                {queue.held ? <p className="muted">Mais {queue.held} {queue.held === 1 ? "contato novo fica" : "contatos novos ficam"} para amanhã (limite de {DAILY_NEW_LIMIT} por dia).</p> : null}
              </>
            ) : queue.done ? (
              <div className="queue-done">
                <span className="queue-check"><Check size={20} /></span>
                <strong>Fila do dia concluída</strong>
                <p>{queue.held ? "Você chegou ao limite de " + DAILY_NEW_LIMIT + " abordagens novas. Os outros " + queue.held + " ficam para amanhã." : "Nada mais para enviar hoje. Os retornos voltam para cá na data certa."}</p>
              </div>
            ) : (
              <div className="queue-done">
                <strong>Nenhum contato na fila</strong>
                <p>Adicione contatos na lista para começar.</p>
              </div>
            )}
          </section>
        ) : (
          <ProspectSettings cloud={cloud} workspaceId={workspaceId} settings={settings} onSaved={setSettings} notify={notify} canEdit={canEdit} />
        )}
      </div>

      <aside className="prospect-side" aria-label="Números da prospecção">
        <section className="panel prospect-numbers">
          <div className="big-numbers">
            <div><strong>{stats.approachedWeek}</strong><small>abordados na semana</small></div>
            <div><strong>{stats.repliedWeek}</strong><small>responderam</small></div>
          </div>
          <p className="side-line">
            No total: {stats.approached} abordados, {stats.approached ? stats.replyRate + "% responderam" : "sem respostas ainda"}
            {stats.meetings ? ", " + stats.meetings + (stats.meetings === 1 ? " reunião" : " reuniões") : ""}
            {stats.closed ? ", " + stats.closed + (stats.closed === 1 ? " fechado" : " fechados") : ""}.
          </p>
          {queue.total ? <button className="side-link" onClick={() => setTab("hoje")}>{queue.total} para hoje na fila</button> : null}
        </section>
        <section className="panel prospect-rank">
          <h3>Aberturas que mais respondem</h3>
          {stats.byOpening.length ? (
            <ol>
              {stats.byOpening.slice(0, 5).map((o) => (
                <li key={o.id}>
                  <span>{o.title}</span>
                  <b>{o.replyRate}%</b>
                  <small>{o.replied} de {o.sent}</small>
                </li>
              ))}
            </ol>
          ) : (
            <p className="muted">Aparece aqui depois dos primeiros envios.</p>
          )}
        </section>
        {stats.byNiche.length ? (
          <details className="panel prospect-niches">
            <summary>Por nicho</summary>
            <table>
              <thead><tr><th>Nicho</th><th>Abordados</th><th>Resposta</th></tr></thead>
              <tbody>
                {stats.byNiche.map((n) => (
                  <tr key={n.niche}><td>{n.niche}</td><td>{n.approached}</td><td><b>{n.replyRate}%</b></td></tr>
                ))}
              </tbody>
            </table>
          </details>
        ) : null}
      </aside>

      {editing && data.leads.some((l) => l.id === editing) ? (
        <LeadSheet
          key={editing}
          lead={data.leads.find((l) => l.id === editing)!}
          data={data}
          now={now}
          templates={templates}
          openings={openings}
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

type Quick = { company: string; phone: string; niche: string; observation: string };
const EMPTY: Quick = { company: "", phone: "", niche: "", observation: "" };
/** Confere nome e WhatsApp (válido e não repetido). Devolve a mensagem do problema ou "". */
function contactProblem(leads: Lead[], q: Quick, ignoreId?: string) {
  if (!q.company.trim()) return "Informe o nome.";
  if (!q.phone.trim()) return "Informe o WhatsApp.";
  if (!phoneForWhatsapp(q.phone)) return "WhatsApp inválido. Use DDD + número.";
  const twin = duplicatePhone(leads, q.phone, ignoreId);
  return twin ? "Este WhatsApp já está cadastrado em " + twin.company + "." : "";
}
const withQuick = (l: Lead, q: Quick): Lead => {
  const next: Lead = { ...l, company: q.company.trim(), phone: q.phone.trim() };
  for (const k of ["niche", "observation"] as const) {
    const v = q[k].trim();
    if (v) next[k] = v;
    else delete next[k];
  }
  return next;
};

function ContactsList({ data, busy, canEdit, onOpen, onSave }: { data: Data; busy: boolean; canEdit: boolean; onOpen: (id: string) => void; onSave: (lead: Lead, message?: string) => Promise<boolean> }) {
  const [search, setSearch] = useState(""), [stage, setStageFilter] = useState<LeadStage | "all">("all"), [niche, setNiche] = useState("all");
  const [fresh, setFresh] = useState<Quick>(EMPTY), [freshError, setFreshError] = useState("");
  const [rowId, setRowId] = useState<string | null>(null), [rowDraft, setRowDraft] = useState<Quick>(EMPTY), [rowError, setRowError] = useState("");
  const first = useRef<HTMLInputElement>(null);
  const leads = data.leads.filter((l) => !l.archived);
  const niches = [...new Set(leads.map((l) => l.niche?.trim()).filter((n): n is string => Boolean(n)))].sort((a, b) => a.localeCompare(b, "pt-BR"));
  const term = search.trim().toLowerCase(), digits = search.replace(/\D/g, "");
  const list = leads
    .filter((l) => (stage === "all" || l.stage === stage) && (niche === "all" || l.niche?.trim() === niche))
    .filter((l) => !term || [l.company, l.niche, l.observation].some((v) => v?.toLowerCase().includes(term)) || (digits.length >= 4 && (l.phone || "").replace(/\D/g, "").includes(digits)));
  const add = async () => {
    const problem = contactProblem(data.leads, fresh);
    setFreshError(problem);
    if (problem) return;
    if (await onSave(withQuick({ id: crypto.randomUUID(), company: "", channel: "whatsapp", stage: "novo", createdAt: today() }, fresh))) {
      setFresh(EMPTY);
      first.current?.focus();
    }
  };
  const saveRow = async (l: Lead) => {
    const problem = contactProblem(data.leads, rowDraft, l.id);
    setRowError(problem);
    if (!problem && (await onSave(withQuick(l, rowDraft)))) setRowId(null);
  };
  const enter = (run: () => void) => (e: React.KeyboardEvent) => { if (e.key === "Enter") { e.preventDefault(); run(); } };
  return (
    <section className="panel prospect-leads">
      {canEdit ? (
        <form className="quick-add" onSubmit={(e) => { e.preventDefault(); void add(); }} aria-label="Adicionar contato">
          <input ref={first} value={fresh.company} onChange={(e) => setFresh({ ...fresh, company: e.target.value })} placeholder="Nome" aria-label="Nome da pessoa ou do negócio" maxLength={200} />
          <input value={fresh.phone} onChange={(e) => setFresh({ ...fresh, phone: e.target.value })} placeholder="WhatsApp" aria-label="WhatsApp" inputMode="tel" maxLength={40} />
          <input value={fresh.niche} onChange={(e) => setFresh({ ...fresh, niche: e.target.value })} placeholder="Nicho" aria-label="Nicho" maxLength={100} list="prospect-niches" />
          <input value={fresh.observation} onChange={(e) => setFresh({ ...fresh, observation: e.target.value })} placeholder="Observação" aria-label="Observação" maxLength={600} />
          <button className="primary" disabled={busy}><Plus size={15} /> Adicionar</button>
          <datalist id="prospect-niches">{niches.map((n) => <option key={n} value={n} />)}</datalist>
        </form>
      ) : null}
      {freshError ? <p className="lead-error" role="alert">{freshError}</p> : null}
      {leads.length > 5 ? (
        <div className="prospect-filters">
          <label className="search"><Search size={16} /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar por nome, nicho ou WhatsApp" aria-label="Buscar contatos" /></label>
          <select value={stage} onChange={(e) => setStageFilter(e.target.value as LeadStage | "all")} aria-label="Filtrar por status">
            <option value="all">Todos os status</option>
            {LEAD_STAGES.map((s) => <option key={s.key} value={s.key}>{s.label} ({leads.filter((l) => l.stage === s.key).length})</option>)}
          </select>
          {niches.length > 1 ? (
            <select value={niche} onChange={(e) => setNiche(e.target.value)} aria-label="Filtrar por nicho">
              <option value="all">Todos os nichos</option>
              {niches.map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          ) : null}
        </div>
      ) : null}
      {list.length ? (
        <ul className="contact-list">
          {list.map((l) =>
            rowId === l.id ? (
              <li key={l.id} className="contact-row editing">
                <div className="quick-add">
                  <input value={rowDraft.company} onChange={(e) => setRowDraft({ ...rowDraft, company: e.target.value })} onKeyDown={enter(() => void saveRow(l))} aria-label="Nome" maxLength={200} autoFocus />
                  <input value={rowDraft.phone} onChange={(e) => setRowDraft({ ...rowDraft, phone: e.target.value })} onKeyDown={enter(() => void saveRow(l))} aria-label="WhatsApp" inputMode="tel" maxLength={40} />
                  <input value={rowDraft.niche} onChange={(e) => setRowDraft({ ...rowDraft, niche: e.target.value })} onKeyDown={enter(() => void saveRow(l))} placeholder="Nicho" aria-label="Nicho" maxLength={100} list="prospect-niches" />
                  <input value={rowDraft.observation} onChange={(e) => setRowDraft({ ...rowDraft, observation: e.target.value })} onKeyDown={enter(() => void saveRow(l))} placeholder="Observação" aria-label="Observação" maxLength={600} />
                  <div className="row-buttons">
                    <button className="primary" disabled={busy} onClick={() => void saveRow(l)}>Salvar</button>
                    <button className="quiet" onClick={() => setRowId(null)}>Cancelar</button>
                  </div>
                </div>
                {rowError ? <p className="lead-error" role="alert">{rowError}</p> : null}
              </li>
            ) : (
              <li key={l.id} className="contact-row">
                <button className="contact-who" onClick={() => onOpen(l.id)}>
                  <strong>{l.company}</strong>
                  <small>{[l.phone, l.niche, l.observation].filter(Boolean).join(" · ") || "Sem WhatsApp"}</small>
                </button>
                <select
                  className={"stage-select " + STAGE_BADGE[l.stage]}
                  value={l.stage}
                  disabled={busy || !canEdit}
                  aria-label={"Status de " + l.company}
                  onChange={(e) => void onSave(setStage(l, e.target.value as LeadStage, stamp()))}
                >
                  {LEAD_STAGES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
                </select>
                {canEdit ? (
                  <button className="icon-button" aria-label={"Editar " + l.company} onClick={() => { setRowId(l.id); setRowError(""); setRowDraft({ company: l.company, phone: l.phone || "", niche: l.niche || "", observation: l.observation || "" }); }}>
                    <Pencil size={15} />
                  </button>
                ) : null}
                <button className="primary wa-button" disabled={!canEdit} onClick={() => onOpen(l.id)} aria-label={"Mensagem para " + l.company + " no WhatsApp"}>
                  <MessageCircle size={15} /> WhatsApp
                </button>
              </li>
            ),
          )}
        </ul>
      ) : (
        <p className="muted">{leads.length ? "Nenhum contato com esse filtro." : "Nenhum contato ainda. Adicione o primeiro acima ou importe uma lista em CSV."}</p>
      )}
    </section>
  );
}

type Choice = "livre" | LeadStep | `ab:${string}`;
function LeadSheet({
  lead, data, now, templates, openings, busy, canEdit, ai, onClose, onSave, onSend, onConvert, onConfigureAi, notify,
}: {
  lead: Lead;
  data: Data;
  now: string;
  templates: Templates;
  openings: Opening[];
  busy: boolean;
  canEdit: boolean;
  ai: { workspaceId: string; ready: boolean } | null;
  onClose: () => void;
  onSave: (lead: Lead, message?: string) => Promise<boolean>;
  onSend: (lead: Lead, step: LeadStep | "mensagem", text: string, opening?: SendOpening) => boolean;
  onConvert: (lead: Lead) => Promise<boolean>;
  onConfigureAi: () => void;
  notify: (message: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState<Lead>(lead);
  const fresh = lead.stage === "novo";
  const due = nextAction(lead, now);
  // Contato novo: começa na primeira abertura. Já abordado: no retorno que está na vez, senão mensagem livre.
  const [choice, setChoice] = useState<Choice>(() => (fresh ? `ab:${openings[0].id}` : due && due.step !== "contato" && due.step !== "abertura" ? due.step : "livre"));
  const textFor = (c: Choice, l: Lead) => (c === "livre" ? "" : c.startsWith("ab:") ? fillTemplate(openings.find((o) => "ab:" + o.id === c)?.text || "", l) : messageFor(c as LeadStep, l, templates));
  const [text, setText] = useState(() => (fresh && lead.opening?.trim() ? lead.opening.trim() : textFor(choice, lead)));
  const [error, setError] = useState(""),
    [reply, setReply] = useState(""),
    [options, setOptions] = useState<string[]>([]),
    [tip, setTip] = useState(""),
    [thinking, setThinking] = useState("");
  useEffect(() => {
    dialog.current?.showModal();
    return () => dialog.current?.close();
  }, []);
  const set = (patch: Partial<Lead>) => setDraft((d) => ({ ...d, ...patch }));
  /** Confere nome e WhatsApp duplicado e devolve o contato pronto para gravar. */
  const ready = (): Lead | null => {
    const company = draft.company.trim();
    if (!company) return setError("Informe o nome."), null;
    if (draft.phone?.trim() && !phoneForWhatsapp(draft.phone)) return setError("WhatsApp inválido. Use DDD + número."), null;
    const twin = duplicatePhone(data.leads, draft.phone, draft.id);
    if (twin) return setError("Este WhatsApp já está cadastrado em " + twin.company + "."), null;
    setError("");
    const clean: Lead = { ...draft, company };
    for (const k of ["niche", "district", "phone", "instagram", "observation", "nextContact"] as const) {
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
    if (!ai.ready) return notify("Ligue a IA em Aberturas e IA (precisa da chave)."), onConfigureAi(), null;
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
      return out;
    } catch (e) {
      setError(e instanceof Error ? e.message : "A IA não respondeu.");
      return null;
    } finally {
      setThinking("");
    }
  };
  const check = (message: string, clean: Lead) => {
    if (!message.trim()) return setError("Escreva a mensagem antes de enviar."), false;
    if (hasPlaceholder(message)) return setError("Troque os trechos entre [colchetes] antes de enviar."), false;
    if (!phoneForWhatsapp(clean.phone)) return setError("Informe o WhatsApp do contato para enviar."), false;
    return true;
  };
  const sendMain = () => {
    const clean = ready();
    if (!clean || !check(text, clean)) return;
    const opening = choice.startsWith("ab:") ? openings.find((o) => "ab:" + o.id === choice) : undefined;
    const step: LeadStep | "mensagem" = choice === "livre" ? "mensagem" : opening ? "abertura" : (choice as LeadStep);
    if (onSend(clean, step, text.trim(), opening && { id: opening.id, title: opening.title })) onClose();
  };
  const sendOption = (i: number) => {
    const clean = ready();
    if (!clean || !check(options[i], clean)) return;
    if (onSend(clean, "mensagem", options[i].trim())) onClose();
  };
  const aiKind: AiSuggestInput["kind"] = choice === "livre" ? "resposta" : choice.startsWith("ab:") ? "abertura" : (choice as LeadStep);
  return (
    <dialog ref={dialog} className="record-dialog lead-editor lead-sheet" aria-labelledby="lead-title" onCancel={(e) => { e.preventDefault(); onClose(); }}>
      <div className="modal-head">
        <div>
          <h2 id="lead-title">{draft.company || "Contato"}</h2>
          <small>
            {[leadStageLabel(draft.stage), draft.niche, due && due.step !== "abertura" ? (due.step === "contato" ? "contato marcado" : stepLabel(due.step)) + " em " + dateLabel(due.date) : ""].filter(Boolean).join(" · ")}
          </small>
        </div>
        <button type="button" className="icon-button" aria-label="Fechar" onClick={onClose}><X size={18} /></button>
      </div>
      <div className="lead-body">
        <section className="lead-block first">
          <label className="field">
            {fresh ? "Abertura" : "Mensagem"}
            <select value={choice} onChange={(e) => { const c = e.target.value as Choice; setChoice(c); setText(textFor(c, draft)); setTip(""); }} disabled={!canEdit}>
              {fresh ? (
                openings.map((o) => <option key={o.id} value={"ab:" + o.id}>{o.title}</option>)
              ) : (
                <>
                  <option value="livre">Mensagem livre</option>
                  <optgroup label="Sequência">
                    {LEAD_STEPS.filter((s) => s.key !== "abertura").map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
                  </optgroup>
                  <optgroup label="Aberturas">
                    {openings.map((o) => <option key={o.id} value={"ab:" + o.id}>{o.title}</option>)}
                  </optgroup>
                </>
              )}
            </select>
          </label>
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={5} maxLength={2000} placeholder="Escreva a mensagem" aria-label="Mensagem para enviar" disabled={!canEdit} />
          <div className="lead-row">
            {ai ? (
              <button type="button" className="quiet ai-button" disabled={Boolean(thinking) || !canEdit} onClick={async () => { const out = await askAi(aiKind, text); if (out) setText(out.text); }}>
                <Sparkles size={15} /> {thinking && thinking !== "sugestoes" ? "Escrevendo…" : text.trim() ? "Melhorar com IA" : "Escrever com IA"}
              </button>
            ) : null}
            <button type="button" className="primary" disabled={busy || !canEdit} onClick={sendMain}><MessageCircle size={15} /> Enviar no WhatsApp</button>
          </div>
        </section>

        <section className="lead-block">
          <h3>O que o cliente respondeu</h3>
          <textarea value={reply} onChange={(e) => setReply(e.target.value)} rows={3} maxLength={4000} placeholder="Cole aqui a mensagem dele" aria-label="O que o cliente respondeu" disabled={!canEdit} />
          <div className="lead-row">
            <button
              type="button"
              className="quiet"
              disabled={busy || !canEdit || !reply.trim() || Boolean(thinking)}
              onClick={async () => {
                const clean = ready();
                if (!clean) return;
                const said = reply.trim();
                const updated = recordReply(clean, said, stamp());
                if (!(await onSave(updated))) return;
                setDraft(updated);
                setReply("");
                if (!ai?.ready) return;
                setThinking("sugestoes");
                const out = await askAi("resposta", "", { who: "lead", text: said });
                if (out) setOptions(out.options);
              }}
            >
              {ai?.ready ? <Sparkles size={15} /> : null} {thinking === "resposta" || thinking === "sugestoes" ? "Gerando sugestões…" : ai?.ready ? "Gerar sugestões" : "Registrar resposta"}
            </button>
          </div>
          {ai && !ai.ready ? <p className="muted">A resposta fica registrada e o contato vira &quot;Respondeu&quot;. Para receber sugestões, <button type="button" className="text-button" onClick={onConfigureAi}>ligue a IA</button>.</p> : null}
          {options.map((o, i) => (
            <div key={i} className="suggestion">
              <textarea value={o} onChange={(e) => setOptions(options.map((x, n) => (n === i ? e.target.value : x)))} rows={3} maxLength={2000} aria-label={"Sugestão " + (i + 1)} />
              <div className="lead-row">
                <button type="button" className="primary" disabled={busy} onClick={() => sendOption(i)}><MessageCircle size={15} /> Enviar no WhatsApp</button>
              </div>
            </div>
          ))}
          {tip ? <p className="ai-tip"><Sparkles size={14} /> {tip}</p> : null}
        </section>
        {error ? <p className="lead-error" role="alert">{error}</p> : null}

        <details className="lead-block lead-more">
          <summary>Dados do contato</summary>
          <div className="lead-grid">
            <label className="field wide">Nome<input value={draft.company} onChange={(e) => set({ company: e.target.value })} maxLength={200} disabled={!canEdit} /></label>
            <label className="field">WhatsApp<input value={draft.phone || ""} onChange={(e) => set({ phone: e.target.value })} placeholder="(84) 99999-0000" inputMode="tel" maxLength={40} disabled={!canEdit} /></label>
            <label className="field">Nicho<input value={draft.niche || ""} onChange={(e) => set({ niche: e.target.value })} maxLength={100} disabled={!canEdit} /></label>
            <label className="field wide">Observação<textarea value={draft.observation || ""} onChange={(e) => set({ observation: e.target.value })} rows={2} maxLength={600} disabled={!canEdit} /></label>
            <label className="field">Bairro<input value={draft.district || ""} onChange={(e) => set({ district: e.target.value })} maxLength={100} disabled={!canEdit} /></label>
            <label className="field">Instagram<input value={draft.instagram || ""} onChange={(e) => set({ instagram: e.target.value })} placeholder="@perfil" maxLength={100} disabled={!canEdit} /></label>
            <label className="field">Status
              <select value={draft.stage} onChange={(e) => setDraft((d) => setStage(d, e.target.value as LeadStage, stamp()))} disabled={!canEdit}>
                {LEAD_STAGES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
              </select>
            </label>
            <label className="field">Próximo contato
              {draft.stage === "novo" || draft.stage === "abordado" ? (
                <input value={due ? dateLabel(due.date) + " (automático)" : "Sem retorno pendente"} readOnly />
              ) : (
                <input type="date" value={draft.nextContact || ""} onChange={(e) => set({ nextContact: e.target.value })} disabled={!canEdit || draft.stage === "fechado" || draft.stage === "sem_interesse"} />
              )}
            </label>
          </div>
        </details>

        {draft.log?.length ? (
          <details className="lead-block lead-more">
            <summary>Histórico ({draft.log.length}){draft.openingTitle ? " · abertura: " + draft.openingTitle : ""}</summary>
            <ol className="lead-log">
              {[...draft.log].reverse().map((g, i) => (
                <li key={g.at + i} className={g.step === "resposta" ? "from-lead" : ""}>
                  <small>{stepLabel(g.step)} · {new Date(g.at.length > 10 ? g.at : g.at + "T12:00:00").toLocaleString("pt-BR", g.at.length > 10 ? { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" } : { day: "2-digit", month: "2-digit" })}</small>
                  {g.text ? <p>{g.text}</p> : null}
                </li>
              ))}
            </ol>
          </details>
        ) : null}
      </div>
      <div className="modal-footer">
        {canEdit ? (
          <button type="button" className="quiet" disabled={busy} onClick={async () => { const clean = ready(); if (clean && (await onSave(clean, "Contato salvo."))) onClose(); }}>
            Salvar
          </button>
        ) : null}
        {canEdit && !draft.clientId ? (
          <button type="button" className="quiet" disabled={busy} onClick={async () => { const clean = ready(); if (clean && (await onConvert(clean))) onClose(); }}>Fechou: virar cliente</button>
        ) : null}
        {canEdit ? (
          <button type="button" className="text-button" disabled={busy} onClick={async () => { if (await onSave({ ...draft, archived: true }, "Contato arquivado.")) onClose(); }}>Arquivar</button>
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
          <h2 id="import-title">Importar contatos por CSV</h2>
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
            <p className="muted">{good.length} {good.length === 1 ? "contato entra" : "contatos entram"}{rows.length - good.length ? " · " + (rows.length - good.length) + " ficam de fora" : ""}.</p>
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
              notify(fresh.length + (fresh.length === 1 ? " contato importado." : " contatos importados."));
              onClose();
            }
          }}
        >
          {good.length ? "Importar " + good.length + (good.length === 1 ? " contato" : " contatos") : "Importar"}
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
  const [list, setList] = useState<Opening[]>([]), [texts, setTexts] = useState<Record<string, string>>({}), [about, setAbout] = useState(""), [key, setKey] = useState(""), [model, setModel] = useState(""), [busy, setBusy] = useState(false), [error, setError] = useState("");
  useEffect(() => {
    if (!settings) return;
    setList(openingsOrDefault(settings.openings));
    setTexts(settings.templates);
    setAbout(settings.about);
    setModel(settings.aiModel);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings]);
  if (!cloud) return <section className="panel prospect-config"><p className="muted">As aberturas e a IA ficam disponíveis no sistema publicado. Aqui vale a abertura padrão.</p></section>;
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
  const steps = LEAD_STEPS.filter((s) => s.key !== "abertura");
  return (
    <>
      <section className="panel prospect-config">
        <h3>Aberturas</h3>
        <p className="muted">Suas mensagens de abertura. Escreva {"{nome}"} onde entra o nome do contato; {"{nicho}"} e {"{observacao}"} também funcionam.</p>
        {list.map((o, i) => (
          <div key={o.id} className="opening-item">
            <div className="opening-head">
              <input value={o.title} onChange={(e) => setList(list.map((x, n) => (n === i ? { ...x, title: e.target.value } : x)))} placeholder="Título (ex.: Direta, Elogio ao perfil)" aria-label={"Título da abertura " + (i + 1)} maxLength={80} disabled={!canEdit} />
              {canEdit && list.length > 1 ? (
                <button type="button" className="icon-button" aria-label={"Excluir abertura " + (o.title || i + 1)} onClick={() => setList(list.filter((_, n) => n !== i))}><Trash2 size={15} /></button>
              ) : null}
            </div>
            <textarea value={o.text} onChange={(e) => setList(list.map((x, n) => (n === i ? { ...x, text: e.target.value } : x)))} rows={3} maxLength={2000} placeholder="Oi, {nome}! Tudo bem?" aria-label={"Texto da abertura " + (o.title || i + 1)} disabled={!canEdit} />
          </div>
        ))}
        <div className="lead-row">
          <button className="primary" disabled={busy || !canEdit} onClick={() => void run({ openings: list.map((o) => ({ ...o, title: o.title.trim(), text: o.text.trim() })) }, "Aberturas salvas.")}>Salvar aberturas</button>
          {list.length < MAX_OPENINGS ? (
            <button className="quiet" disabled={busy || !canEdit} onClick={() => setList([...list, { id: crypto.randomUUID(), title: "", text: "" }])}><Plus size={15} /> Nova abertura</button>
          ) : null}
          {DEFAULT_OPENINGS.some((d) => !list.some((o) => o.id === d.id)) && list.length + DEFAULT_OPENINGS.length <= MAX_OPENINGS ? (
            <button className="quiet" disabled={busy || !canEdit} onClick={() => setList([...DEFAULT_OPENINGS.filter((d) => !list.some((o) => o.id === d.id)), ...list])}>Trazer as aberturas padrão</button>
          ) : null}
        </div>
      </section>

      <section className="panel prospect-config">
        <h3>IA para sugerir respostas <span className={"badge " + (settings.aiConfigured ? "paid" : "")}>{settings.aiConfigured ? "Ligada" : "Desligada"}</span></h3>
        <p className="muted">
          Você cola o que o cliente respondeu e a IA sugere até três respostas, considerando a abertura enviada, o nicho e a observação. Ela não lê nem envia nada no WhatsApp: você revisa e envia.
          O número de WhatsApp do contato não é enviado para a IA.
        </p>
        <label className="field">
          Sobre a agência e como você fala <span className="hint">o que vocês fazem, para quem, e o seu jeito de escrever; a IA só usa o que estiver aqui</span>
          <textarea value={about} onChange={(e) => setAbout(e.target.value)} rows={4} maxLength={3000} placeholder="Ex.: Agência de presença digital em Natal. Fazemos social media, vídeo e artes para negócios locais. Falo de forma direta, sem formalidade, chamo de você." disabled={!canEdit} />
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

      <details className="panel prospect-config">
        <summary>Mensagens de retorno e sequência</summary>
        <p className="muted">Textos do Retorno 1 (3 dias), Retorno 2 (7 dias), portfólio, reunião e proposta. O que estiver entre [colchetes] precisa ser trocado na hora de enviar.</p>
        {steps.map((s) => (
          <label key={s.key} className="field">
            {s.label} <span className="hint">{s.hint}</span>
            <textarea value={texts[s.key] ?? defaults[s.key]} onChange={(e) => setTexts({ ...texts, [s.key]: e.target.value })} rows={2} maxLength={2000} disabled={!canEdit} />
          </label>
        ))}
        <div className="lead-row">
          <button className="primary" disabled={busy || !canEdit} onClick={() => void run({ templates: { ...(settings.templates.abertura ? { abertura: settings.templates.abertura } : {}), ...Object.fromEntries(steps.map((s) => [s.key, (texts[s.key] ?? defaults[s.key]) === defaults[s.key] ? "" : texts[s.key]])) } }, "Mensagens salvas.")}>Salvar mensagens</button>
        </div>
      </details>
    </>
  );
}
