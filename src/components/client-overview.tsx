"use client";
import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { clientSummary } from "@/lib/client-summary";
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
          <small>RESUMO DO CLIENTE</small>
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
              <strong>{money(e.amount)}</strong>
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
          Nova entrega para {client.name}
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
