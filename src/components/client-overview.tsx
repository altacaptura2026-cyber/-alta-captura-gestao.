"use client";
import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { clientSummary } from "@/lib/client-summary";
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
export function ClientOverview({
  data,
  client,
  month,
  onClose,
  onAdd,
  onStatus,
  disabled = false,
}: {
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
      <div className="client-overview-head">
        <div>
          <small>FICHA DO CLIENTE</small>
          <h2 id="client-overview-title">{client.name}</h2>
          <p>{client.service || "Serviço a definir"}</p>
        </div>
        <button
          className="icon-button"
          aria-label="Fechar resumo do cliente"
          onClick={onClose}
          autoFocus
        >
          <X size={20} />
        </button>
      </div>
      <div className="client-contract">
        <div><span>Mensalidade</span><strong>{client.monthlyFee ? money(client.monthlyFee) : "—"}</strong></div>
        <div><span>Vencimento</span><strong>{client.dueDay ? "Dia " + client.dueDay : "—"}</strong></div>
        <div><span>Cliente desde</span><strong>{client.startDate ? dateLabel(client.startDate) : "—"}</strong></div>
        <div><span>Conteúdos/mês</span><strong>{client.monthlyDeliverables || "—"}</strong></div>
      </div>
      <div className="client-quick">
        {phone ? (
          <a className="quiet" href={"https://wa.me/" + phone} target="_blank" rel="noopener noreferrer">WhatsApp</a>
        ) : null}
        {client.email ? <a className="quiet" href={"mailto:" + client.email}>E-mail</a> : null}
        <a className="primary small" href={whatsappUrl(client.phone, monthReportMessage(data, client, month))} target="_blank" rel="noopener noreferrer">
          Enviar resumo do mês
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
      <h3>Conteúdos de {monthLabel(month)} · {delivered} postado(s) de {client.monthlyDeliverables || planned}{client.monthlyDeliverables ? " combinados" : ""}</h3>
      {client.monthlyDeliverables && planned < client.monthlyDeliverables ? (
        <p className="client-warning">Faltam {client.monthlyDeliverables - planned} conteúdo(s) para planejar neste mês.</p>
      ) : null}
      {contents.length ? (
        <ul>
          {contents.map((t) => (
            <li key={t.id}>
              <div>
                <b>{t.title}</b>
                <small>{[t.format, workDate(t) ? dateLabel(workDate(t)!) : "Sem data", data.team.find((p) => p.id === t.assigneeId)?.name].filter(Boolean).join(" · ")}</small>
              </div>
              <span className={"stage-pill stage-" + (t.stage || "ideia")}>{stageLabel(t.stage)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p>Nenhum conteúdo no calendário deste mês.</p>
      )}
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
