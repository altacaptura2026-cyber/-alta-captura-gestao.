"use client";
import { useState } from "react";
import { dateLabel, type Data, type Task } from "@/lib/model";
import { orderDeliveries } from "@/lib/deliveries";
export function DeliveryList({
  data,
  tasks,
  disabled,
  onEdit,
  onStatus,
}: {
  data: Data;
  tasks: Task[];
  disabled: boolean;
  onEdit: (task: Task) => void;
  onStatus: (task: Task, status: Task["status"]) => Promise<boolean>;
}) {
  const [saving, setSaving] = useState(false),
    [error, setError] = useState("");
  return (
    <section className="delivery-list" aria-label="Lista de demandas">
      {error ? <p role="alert">{error}</p> : null}
      <div className="delivery-list-heading" aria-hidden="true">
        <span>Demanda</span>
        <span>Cliente</span>
        <span>Responsável</span>
        <span>Prazo</span>
        <span>Andamento</span>
      </div>
      {tasks.length ? (
        <ul>
          {[...tasks].sort(orderDeliveries).map((task) => (
            <li key={task.id}>
              <button className="task-title" disabled={disabled || saving} onClick={() => onEdit(task)}>
                {task.title}
              </button>
              <span>
                <small>Cliente</small>
                {data.clients.find((client) => client.id === task.clientId)
                  ?.name || "Interna"}
              </span>
              <span>
                <small>Responsável</small>
                {data.team.find((person) => person.id === task.assigneeId)
                  ?.name || "Definir depois"}
              </span>
              <span>
                <small>Prazo</small>
                {task.dueDate ? dateLabel(task.dueDate) : "Sem prazo"}
              </span>
              <label className="field">
                <span className="sr-only">Status de {task.title}</span>
                <select
                  value={task.status}
                  disabled={disabled || saving || Boolean(task.archived)}
                  onChange={async (event) => {
                    const status = event.target.value as Task["status"];
                    setSaving(true);
                    setError("");
                    try {
                      if (!(await onStatus(task, status)))
                        throw Error("save failed");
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
            </li>
          ))}
        </ul>
      ) : (
        <p className="delivery-list-empty">
          Nenhuma demanda nesta visualização. Ajuste os filtros ou adicione uma
          demanda.
        </p>
      )}
    </section>
  );
}
