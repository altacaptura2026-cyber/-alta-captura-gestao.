"use client";
import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { clientSummary } from "@/lib/client-summary";
import { storyInitials, storyLabel } from "@/lib/stories";
import { chargeMessage, monthReportMessage, phoneForWhatsapp, whatsappUrl } from "@/lib/whatsapp-link";
import { deliveredInMonth, plannedInMonth, stageLabel, workDate } from "@/lib/content";
import { scheduled, shiftMonth, remaining, today } from "@/lib/model";
import {
  money,
  dateLabel,
  monthLabel,
  type Data,
  type Client,
  type Task,
} from "@/lib/model";
/** R$ 1.200 → "1,2 mil" para caber no topo do perfil. */
function compactMoney(cents: number) {
  const v = cents / 100;
  if (v >= 1000) return (Math.round(v / 100) / 10).toLocaleString("pt-BR") + " mil";
  return "R$ " + Math.round(v).toLocaleString("pt-BR");
}
export function ClientOverview({
  data,
  client,
  month,
  onClose,
  onAdd,
  onStatus,
  onNewContent,
  onOpenTask,
  disabled = false,
}: {
  onNewContent?: () => void;
  onOpenTask?: (task: Task) => void;
  data: Data;
  client: Client;
  month: string;
  onClose: () => void;
  onAdd?: () => void;
  onStatus?: (task: Task, status: Task["status"]) => Promise<boolean>;
  disabled?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [saving, setSaving] = useState(false),
    [error, setError] = useState("");
  const summary = clientSummary(data, client.id, month);
  const now = today();
  // Atrasados de meses anteriores (até 3 meses), além do mês aberto.
  const previousLate = [-3, -2, -1]
    .flatMap((i) => {
      const m = shiftMonth(month, i);
      return scheduled(data, m).filter((e) => e.clientId === client.id && e.type === "income" && e.dueDate.startsWith(m) && !e.paidDate && e.dueDate < now);
    })
    .filter((e, i, list) => list.findIndex((x) => x.id === e.id) === i);
  const contents = data.tasks
    .filter((t) => !t.archived && t.kind === "content" && t.clientId === client.id && (workDate(t) || "").startsWith(month))
    .sort((a, b) => (workDate(a) || "").localeCompare(workDate(b) || ""));
  const delivered = deliveredInMonth(data, client.id, month),
    planned = plannedInMonth(data, client.id, month);
  const phone = phoneForWhatsapp(client.phone);
  const lastFeedback = data.tasks
    .filter((t) => t.clientId === client.id && t.approvals?.length)
    .map((t) => ({ t, a: t.approvals![t.approvals!.length - 1] }))
    .sort((x, y) => y.a.at.localeCompare(x.a.at))
    .slice(0, 3);
  useEffect(() => {
    const dialog = ref.current;
    const bodyOverflow = document.body.style.overflow;
    const htmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";
    dialog?.showModal();
    return () => {
      dialog?.close();
      document.body.style.overflow = bodyOverflow;
      document.documentElement.style.overflow = htmlOverflow;
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className="client-overview"
      aria-labelledby="client-overview-title"
      onCancel={onClose}
      onClick={(event) => {
        if (event.target !== event.currentTarget) return;
        const box = event.currentTarget.getBoundingClientRect();
        if (
          event.clientX < box.left ||
          event.clientX > box.right ||
          event.clientY < box.top ||
          event.clientY > box.bottom
        )
          onClose();
      }}
    >
      <div className="profile-top">
        <button className="icon-button" aria-label="Fechar perfil do cliente" onClick={onClose} autoFocus>
          <X size={20} />
        </button>
        <strong className="profile-handle">{client.channels?.instagramHandle ? "@" + client.channels.instagramHandle.replace(/^@/, "") : storyLabel(client.name).toLowerCase()}</strong>
        <span />
      </div>
      <div className="profile-head">
        <span className={"story-ring big " + (previousLate.length || summary.overdue ? "alert" : "")}>
          <span className="story-face">{storyInitials(client.name)}</span>
        </span>
        <div className="profile-stats">
          <div><b>{delivered}/{client.monthlyDeliverables || planned}</b><small>posts</small></div>
          <div><b>{client.monthlyFee ? compactMoney(client.monthlyFee) : "—"}</b><small>mensal</small></div>
          <div className={previousLate.length || summary.overdue ? "bad" : ""}><b>{previousLate.length || summary.overdue ? compactMoney(previousLate.reduce((n, e) => n + remaining(e), 0) + summary.overdue) : "0"}</b><small>em atraso</small></div>
        </div>
      </div>
      <div className="profile-bio">
        <h2 id="client-overview-title">{client.name}</h2>
        <p>{[client.service || "Serviço a definir", client.dueDay ? "vence dia " + client.dueDay : "", client.startDate ? "desde " + dateLabel(client.startDate) : ""].filter(Boolean).join(" · ")}</p>
      </div>
      <div className="client-quick">
        {phone ? (
          <a className="quiet" href={"https://wa.me/" + phone} target="_blank" rel="noopener noreferrer">WhatsApp</a>
        ) : null}
        {client.email ? <a className="quiet" href={"mailto:" + client.email}>E-mail</a> : null}
        <a className="quiet" href={whatsappUrl(client.phone, monthReportMessage(data, client, month))} target="_blank" rel="noopener noreferrer">
          Resumo do mês
        </a>
      </div>
      {previousLate.length ? (
        <div className="client-late">
          <strong>Atrasado de meses anteriores: {money(previousLate.reduce((n, e) => n + remaining(e), 0))}</strong>
          <ul>
            {previousLate.map((e) => (
              <li key={e.id}>
                <span>{e.title} · venceu {dateLabel(e.dueDate)} · {money(remaining(e))}</span>
                <a className="quiet" href={whatsappUrl(client.phone, chargeMessage(e, client, now))} target="_blank" rel="noopener noreferrer">Cobrar</a>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <div className="profile-grid-head">
        <h3>{monthLabel(month)}</h3>
        <span>{delivered} postado(s) de {client.monthlyDeliverables || planned}{client.monthlyDeliverables ? " combinados" : ""}</span>
      </div>
      {client.monthlyDeliverables && planned < client.monthlyDeliverables ? (
        <p className="client-warning">Faltam {client.monthlyDeliverables - planned} conteúdo(s) para planejar neste mês.</p>
      ) : null}
      <div className="profile-grid" role="list" aria-label={"Conteúdos de " + monthLabel(month)}>
        {contents.map((t) => {
          const day = workDate(t);
          const late = t.stage !== "postado" && (day || "9999") < now;
          return (
            <button
              key={t.id}
              role="listitem"
              className={"grid-tile stage-" + (t.stage || "ideia") + (late ? " late" : "")}
              onClick={onOpenTask ? () => onOpenTask(t) : undefined}
              disabled={!onOpenTask}
              aria-label={[t.format || "Conteúdo", t.title, day ? dateLabel(day) : "Sem data", stageLabel(t.stage), late ? "atrasado" : ""].filter(Boolean).join(", ")}
            >
              <span className="tile-top">{t.format || "Post"}</span>
              <strong>{t.title}</strong>
              <span className="tile-foot"><b>{day ? day.slice(8, 10) : "—"}</b><small>{late ? "Atrasado" : stageLabel(t.stage)}</small></span>
            </button>
          );
        })}
        {Array.from({ length: Math.max(0, (client.monthlyDeliverables || 0) - contents.length) }, (_, i) => (
          <button key={"vazio" + i} role="listitem" className="grid-tile empty" onClick={onNewContent} disabled={!onNewContent || disabled} aria-label="Planejar conteúdo">
            <span className="tile-plus">+</span>
            <small>Planejar</small>
          </button>
        ))}
      </div>
      {!contents.length && !client.monthlyDeliverables ? <p>Nenhum conteúdo no calendário deste mês.</p> : null}
      {lastFeedback.length ? (
        <>
          <h3>Último retorno do cliente</h3>
          <ul>
            {lastFeedback.map(({ t, a }) => (
              <li key={t.id}>
                <div>
                  <b>{t.title}</b>
                  <small>{(a.decision === "approved" ? "Aprovou" : "Pediu ajuste") + " · " + a.name + " · " + new Date(a.at).toLocaleDateString("pt-BR")}</small>
                  {a.comment ? <p className="client-notes">{a.comment}</p> : null}
                </div>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      <h3>Financeiro de {monthLabel(month)}</h3>
      <p>
        Vencimentos de {monthLabel(month)}. Valores confirmados abaixo seguem o
        vencimento, não o mês de entrada no caixa.
      </p>
      <div className="client-overview-metrics">
        <div>
          <span>Confirmado no período</span>
          <strong>{money(summary.confirmed)}</strong>
        </div>
        <div>
          <span>Em aberto no período</span>
          <strong>{money(summary.open)}</strong>
        </div>
        <div>
          <span>Desse total, atrasado</span>
          <strong>{money(summary.overdue)}</strong>
        </div>
      </div>
      <h3>Cobranças do mês</h3>
      {summary.charges.length ? (
        <ul>
          {summary.charges.map((e) => (
            <li key={e.id}>
              <div>
                <b>{e.title}</b>
                <small>
                  Vencimento {dateLabel(e.dueDate)} ·{" "}
                  {e.paidDate ? "Confirmado" : "Em aberto"}
                </small>
              </div>
              <strong>{money(e.paidDate ? e.amount : remaining(e))}</strong>
              {!e.paidDate ? (
                <a className="quiet" href={whatsappUrl(client.phone, chargeMessage(e, client, now))} target="_blank" rel="noopener noreferrer">Cobrar</a>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p>Nenhuma cobrança neste mês.</p>
      )}
      <h3>Entregas pendentes · {summary.tasks.length}</h3>
      <p>Todos os prazos · {summary.completed} entrega(s) concluída(s).</p>
      {onAdd ? (
        <button
          className="primary"
          disabled={disabled || saving || Boolean(client.archived)}
          onClick={onAdd}
        >
          Nova tarefa para {client.name}
        </button>
      ) : null}
      {error ? <p role="alert">{error}</p> : null}
      {summary.tasks.length ? (
        <ul>
          {summary.tasks.map((task) => (
            <li key={task.id}>
              <div>
                <b>{task.title}</b>
                <small>
                  {task.dueDate
                    ? "Prazo " + dateLabel(task.dueDate)
                    : "Sem prazo"}{" "}
                  ·{" "}
                  {data.team.find((p) => p.id === task.assigneeId)?.name ||
                    "Sem responsável"}
                </small>
                {task.notes ? (
                  <p className="client-notes">{task.notes}</p>
                ) : null}
              </div>
              {onStatus ? (
                <label className="field">
                  Andamento de {task.title}
                  <select
                    value={task.status}
                    disabled={disabled || saving}
                    onChange={async (event) => {
                      const status = event.target.value as Task["status"];
                      setSaving(true);
                      setError("");
                      try {
                        if (!(await onStatus(task, status)))
                          throw Error(
                            "Não foi possível salvar o andamento. Tente novamente.",
                          );
                      } catch {
                        setError(
                          "Não foi possível salvar o andamento. Tente novamente.",
                        );
                      } finally {
                        setSaving(false);
                      }
                    }}
                  >
                    <option value="todo">A fazer</option>
                    <option value="doing">Em andamento</option>
                    <option value="done">Concluído</option>
                  </select>
                </label>
              ) : (
                <span>
                  {task.status === "doing" ? "Em andamento" : "A fazer"}
                </span>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p>Nenhuma entrega pendente.</p>
      )}
      {client.notes ? (
        <>
          <h3>Observações</h3>
          <p className="client-notes">{client.notes}</p>
        </>
      ) : null}
    </dialog>
  );
}
