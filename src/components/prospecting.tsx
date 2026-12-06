"use client";
// Prospecção: fila do dia (4 toques), funil, qualificação em 4 perguntas e metas da semana.
import { useEffect, useRef, useState } from "react";
import { Plus, X } from "lucide-react";
import { today, type Data, type Lead, type LeadChannel, type LeadStage } from "@/lib/model";
import {
  LEAD_STAGES,
  QUALIFIERS,
  WEEKLY_GOALS,
  instagramUrl,
  isQualified,
  leadStageLabel,
  leadToClient,
  markReplied,
  nextTouch,
  recordTouch,
  touchMessage,
  touchQueue,
  weekStats,
} from "@/lib/prospecting";
import { whatsappUrl, phoneForWhatsapp } from "@/lib/whatsapp-link";

type Props = {
  data: Data;
  busy: boolean;
  canEdit: boolean;
  commit: (next: Data) => Promise<boolean>;
  notify: (message: string) => void;
};
const CHANNELS: { key: LeadChannel; label: string }[] = [
  { key: "instagram", label: "Instagram" },
  { key: "whatsapp", label: "WhatsApp" },
  { key: "telefone", label: "Telefone" },
  { key: "email", label: "E-mail" },
  { key: "presencial", label: "Presencial" },
];

export function Prospecting({ data, busy, canEdit, commit, notify }: Props) {
  const now = today();
  const [editing, setEditing] = useState<Lead | "new" | null>(null),
    [stage, setStage] = useState<LeadStage | "ativos">("ativos"),
    [open, setOpen] = useState<string | null>(null);
  const queue = touchQueue(data, now);
  const week = weekStats(data, now);
  const save = async (lead: Lead, message?: string) => {
    const exists = data.leads.some((l) => l.id === lead.id);
    const ok = await commit({ ...data, leads: exists ? data.leads.map((l) => (l.id === lead.id ? lead : l)) : [lead, ...data.leads] });
    if (ok && message) notify(message);
    return ok;
  };
  const convert = async (lead: Lead) => {
    const { client, lead: closed } = leadToClient(lead, now, crypto.randomUUID());
    const ok = await commit({ ...data, clients: [...data.clients, client], leads: data.leads.map((l) => (l.id === lead.id ? closed : l)) });
    if (ok) notify(lead.company + " agora é cliente. Complete mensalidade e vencimento em Clientes.");
  };
  const openChannel = async (lead: Lead, n: number) => {
    const text = touchMessage(n, lead);
    if (lead.channel === "whatsapp" || (lead.channel !== "instagram" && phoneForWhatsapp(lead.phone))) {
      window.open(whatsappUrl(lead.phone, text), "_blank", "noopener");
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      notify("Mensagem copiada. Cole no direct.");
    } catch {}
    const url = instagramUrl(lead.instagram);
    if (url) window.open(url, "_blank", "noopener");
  };
  const active = data.leads.filter((l) => !l.archived);
  const list = active
    .filter((l) => (stage === "ativos" ? l.stage !== "fechado" && l.stage !== "perdido" : l.stage === stage))
    .sort((a, b) => LEAD_STAGES.findIndex((s) => s.key === b.stage) - LEAD_STAGES.findIndex((s) => s.key === a.stage) || (b.createdAt || "").localeCompare(a.createdAt || ""));
  const goal = (value: number, target: number, label: string) => (
    <div className={"goal-card" + (value >= target ? " done" : "")}>
      <span>{label}</span>
      <strong>
        {value}
        <small> / {target}</small>
      </strong>
      <div className="partial-bar" aria-hidden="true"><span style={{ width: Math.min(100, (value / target) * 100) + "%" }} /></div>
    </div>
  );
  return (
    <div className="prospecting">
      <section className="goals">
        <div className="goals-head">
          <strong>Metas da semana</strong>
          <span>Desde segunda · {week.closed ? week.closed + " fechado(s) 🎉" : "consistência vence talento"}</span>
        </div>
        <div className="goals-grid">
          {goal(week.firstTouches, WEEKLY_GOALS.touches, "Empresas abordadas")}
          {goal(week.replies, WEEKLY_GOALS.replies, "Responderam")}
          {goal(week.meetings, WEEKLY_GOALS.meetings, "Reuniões")}
        </div>
      </section>

      <section className="calendar-day today">
        <h3>
          Fila de hoje <span>{queue.length}</span>
          {canEdit ? (
            <button className="primary small add-lead" disabled={busy} onClick={() => setEditing("new")}>
              <Plus size={15} /> Novo lead
            </button>
          ) : null}
        </h3>
        {queue.length ? (
          <ul className="queue">
            {queue.map(({ lead, touch }) => (
              <li key={lead.id} className="queue-item">
                <div className="queue-top">
                  <button className="queue-name" onClick={() => setEditing(lead)}>
                    <strong>{lead.company}</strong>
                    <small>{[lead.contact, lead.niche, CHANNELS.find((c) => c.key === lead.channel)?.label].filter(Boolean).join(" · ")}</small>
                  </button>
                  <span className={"week-date " + (touch.date < now ? "late" : "today")}>Toque {touch.n} de 4</span>
                </div>
                <button className="text-button" onClick={() => setOpen(open === lead.id ? null : lead.id)}>
                  {open === lead.id ? "Esconder mensagem" : "Ver mensagem"}
                </button>
                {open === lead.id ? <p className="my-brief">{touchMessage(touch.n, lead)}</p> : null}
                {canEdit ? (
                  <div className="my-actions">
                    <button className="quiet" disabled={busy} onClick={() => void openChannel(lead, touch.n)}>
                      {lead.channel === "instagram" ? "Abrir Instagram" : "Abrir WhatsApp"}
                    </button>
                    <button className="primary" disabled={busy} onClick={() => void save(recordTouch(lead, now), "Toque " + touch.n + " registrado.")}>
                      Enviei ✓
                    </button>
                    <button className="quiet" disabled={busy} onClick={() => void save(markReplied(lead, now), lead.company + " respondeu! Agora qualifique.")}>
                      Respondeu
                    </button>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="week-empty">{active.length ? "Fila zerada por hoje. Cadastre novos leads para manter o ritmo." : "Comece cadastrando as empresas que você quer abordar."}</p>
        )}
      </section>

      <section className="funnel">
        <div className="segment-bar funnel-tabs">
          <button className={stage === "ativos" ? "active" : ""} onClick={() => setStage("ativos")}>
            Em andamento <small>{active.filter((l) => l.stage !== "fechado" && l.stage !== "perdido").length}</small>
          </button>
          {LEAD_STAGES.map((s) => {
            const n = active.filter((l) => l.stage === s.key).length;
            return n ? (
              <button key={s.key} className={stage === s.key ? "active" : ""} onClick={() => setStage(s.key)}>
                {s.label} <small>{n}</small>
              </button>
            ) : null;
          })}
        </div>
        {list.length ? (
          <div className="calendar-items">
            {list.map((l) => {
              const t = nextTouch(l, now);
              return (
                <article key={l.id} className={"content-card lead-card stage-lead-" + l.stage}>
                  <button className="content-main" onClick={() => setEditing(l)}>
                    <span className="content-meta">
                      <span className="content-format">{leadStageLabel(l.stage)}</span>
                      <span>{[l.niche, l.city].filter(Boolean).join(" · ")}</span>
                    </span>
                    <strong>{l.company}</strong>
                    <span className="content-foot">
                      <span>{(l.touches?.length || 0) + "/4 toques"}</span>
                      {t ? <span>{t.date <= now ? "toque " + t.n + " hoje" : "toque " + t.n + " em " + t.date.slice(8, 10) + "/" + t.date.slice(5, 7)}</span> : null}
                      {l.meetingAt ? <span>Reunião {l.meetingAt.slice(8, 10)}/{l.meetingAt.slice(5, 7)}{l.meetingAt.length > 10 ? " " + l.meetingAt.slice(11, 16) : ""}</span> : null}
                      {isQualified(l) ? <span className="client-ok">Qualificado</span> : null}
                    </span>
                  </button>
                  {canEdit && (l.stage === "respondeu" || l.stage === "qualificado" || l.stage === "reuniao" || l.stage === "proposta") ? (
                    <div className="qualifiers">
                      {QUALIFIERS.map((q) => (
                        <button
                          key={q.key}
                          className={l[q.key] ? "on" : ""}
                          disabled={busy}
                          aria-pressed={Boolean(l[q.key])}
                          onClick={() => {
                            const next = { ...l, [q.key]: !l[q.key] } as Lead;
                            if (isQualified(next) && next.stage === "respondeu") next.stage = "qualificado";
                            void save(next);
                          }}
                        >
                          {l[q.key] ? "✓ " : ""}
                          {q.label}
                        </button>
                      ))}
                    </div>
                  ) : null}
                  {canEdit && l.stage !== "fechado" && l.stage !== "perdido" && (l.stage === "reuniao" || l.stage === "proposta" || l.stage === "qualificado") ? (
                    <button className="quiet next-stage" disabled={busy} onClick={() => void convert(l)}>
                      Fechou! Virar cliente →
                    </button>
                  ) : null}
                </article>
              );
            })}
          </div>
        ) : (
          <p className="week-empty">Nenhum lead nesta etapa.</p>
        )}
      </section>
      {editing ? (
        <LeadEditor
          lead={editing === "new" ? undefined : editing}
          lastNiche={data.leads[0]?.niche}
          busy={busy}
          canEdit={canEdit}
          onClose={() => setEditing(null)}
          onConvert={(l) => void convert(l).then(() => setEditing(null))}
          onSave={async (l) => {
            if (await save(l, editing === "new" ? "Lead cadastrado. Ele já entrou na fila de hoje." : "Lead salvo.")) setEditing(null);
          }}
        />
      ) : null}
    </div>
  );
}

function LeadEditor({
  lead,
  lastNiche,
  busy,
  canEdit,
  onClose,
  onSave,
  onConvert,
}: {
  lead?: Lead;
  lastNiche?: string;
  busy: boolean;
  canEdit: boolean;
  onClose: () => void;
  onSave: (lead: Lead) => Promise<void>;
  onConvert: (lead: Lead) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [stage, setStage] = useState<LeadStage>(lead?.stage || "novo");
  const [error, setError] = useState("");
  useEffect(() => {
    ref.current?.showModal();
    return () => ref.current?.close();
  }, []);
  return (
    <dialog ref={ref} className="client-overview lead-editor" onCancel={onClose} aria-labelledby="lead-title">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const get = (k: string) => String(f.get(k) || "").trim();
          if (!get("company")) return setError("Informe o nome da empresa.");
          const next: Lead = {
            ...(lead || { id: crypto.randomUUID(), createdAt: today(), touches: [] }),
            company: get("company"),
            contact: get("contact") || undefined,
            niche: get("niche") || undefined,
            city: get("city") || undefined,
            instagram: get("instagram") || undefined,
            phone: get("phone") || undefined,
            channel: (get("channel") || "instagram") as LeadChannel,
            audit: get("audit") || undefined,
            notes: get("notes") || undefined,
            stage,
            meetingAt: get("meetingAt") || undefined,
            lostReason: stage === "perdido" ? get("lostReason") || undefined : undefined,
          };
          if ((stage === "respondeu" || stage === "qualificado") && !next.repliedAt) next.repliedAt = today();
          if (stage === "reuniao" && !next.meetingAt) return setError("Informe a data da reunião.");
          if (stage === "fechado" && !next.closedAt) next.closedAt = today();
          setError("");
          await onSave(next);
        }}
      >
        <div className="client-overview-head">
          <div>
            <small>PROSPECÇÃO</small>
            <h2 id="lead-title">{lead ? lead.company : "Novo lead"}</h2>
          </div>
          <button type="button" className="icon-button" aria-label="Fechar" onClick={onClose}>
            <X size={20} />
          </button>
        </div>
        <fieldset disabled={!canEdit || busy} className="lead-fields">
          <label className="field">Empresa *<input name="company" defaultValue={lead?.company} required maxLength={200} autoFocus={!lead} /></label>
          <div className="form-grid">
            <label className="field">Contato<input name="contact" defaultValue={lead?.contact} placeholder="Nome de quem decide" /></label>
            <label className="field">Nicho<input name="niche" defaultValue={lead?.niche ?? lastNiche} placeholder="Ex.: clínica veterinária" /></label>
          </div>
          <div className="form-grid">
            <label className="field">Instagram<input name="instagram" defaultValue={lead?.instagram} placeholder="@perfil" /></label>
            <label className="field">WhatsApp / telefone<input name="phone" defaultValue={lead?.phone} inputMode="tel" /></label>
          </div>
          <div className="form-grid">
            <label className="field">
              Abordar por
              <select name="channel" defaultValue={lead?.channel || "instagram"}>
                {CHANNELS.map((c) => (
                  <option key={c.key} value={c.key}>{c.label}</option>
                ))}
              </select>
            </label>
            <label className="field">Cidade<input name="city" defaultValue={lead?.city ?? "Natal"} /></label>
          </div>
          <label className="field">
            2 pontos de melhoria no digital (entram na mensagem)
            <textarea name="audit" defaultValue={lead?.audit} rows={2} maxLength={500} placeholder="Ex.: bio sem link de agendamento e stories parados há 2 semanas" />
          </label>
          <div className="form-grid">
            <label className="field">
              Etapa
              <select value={stage} onChange={(e) => setStage(e.target.value as LeadStage)}>
                {LEAD_STAGES.map((s) => (
                  <option key={s.key} value={s.key}>{s.label}</option>
                ))}
              </select>
            </label>
            <label className="field">Reunião<input name="meetingAt" type="datetime-local" defaultValue={lead?.meetingAt} /></label>
          </div>
          {stage === "perdido" ? <label className="field">Motivo da perda<input name="lostReason" defaultValue={lead?.lostReason} placeholder="Ex.: sem verba agora" /></label> : null}
          <label className="field">Observações<textarea name="notes" defaultValue={lead?.notes} rows={2} /></label>
        </fieldset>
        {lead?.touches?.length ? <p className="settings-hint">Toques enviados: {lead.touches.map((d) => d.slice(8, 10) + "/" + d.slice(5, 7)).join(", ")}</p> : null}
        {error ? <p role="alert" className="approval-error">{error}</p> : null}
        <div className="partial-form-actions">
          {canEdit ? <button className="primary" disabled={busy}>Salvar</button> : null}
          {canEdit && lead && lead.stage !== "fechado" ? (
            <button type="button" className="quiet" disabled={busy} onClick={() => onConvert(lead)}>
              Fechou! Virar cliente
            </button>
          ) : null}
          <button type="button" className="quiet" onClick={onClose}>Cancelar</button>
        </div>
      </form>
    </dialog>
  );
}
