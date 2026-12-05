"use client";
import { ArrowUpRight, Plus, CheckCircle2, Activity } from "lucide-react";
import type { Data } from "@/lib/model";
export function OperationRhythm({
  data,
  onOpen,
  onAdd,
  disabled,
}: {
  data: Data;
  onOpen: () => void;
  onAdd: () => void;
  disabled: boolean;
}) {
  const tasks = data.tasks.filter((t) => !t.archived),
    done = tasks.filter((t) => t.status === "done").length,
    doing = tasks.filter((t) => t.status === "doing").length,
    percent = tasks.length ? Math.round((done / tasks.length) * 100) : 0;
  return (
    <section className="operation-rhythm" aria-labelledby="rhythm-title">
      <div className="rhythm-story">
        <span className="premium-eyebrow">
          <Activity size={14} />
          RITMO DA OPERAÇÃO
        </span>
        <h2 id="rhythm-title">
          {tasks.length
            ? "Cada entrega conta."
            : "Seu próximo movimento começa aqui."}
        </h2>
        <p>
          {tasks.length
            ? "Uma visão clara do que sua equipe já concluiu e do que está em movimento."
            : "Adicione uma demanda e acompanhe o trabalho ganhar forma. Sem etapas obrigatórias."}
        </p>
        <div className="rhythm-actions">
          <button className="primary" onClick={onAdd} disabled={disabled}>
            <Plus size={16} />
            Nova demanda
          </button>
          <button className="text-button" onClick={onOpen}>
            Ver entregas
            <ArrowUpRight size={16} />
          </button>
        </div>
      </div>
      <div className="rhythm-visual">
        <div
          className="rhythm-ring"
          role="progressbar"
          aria-label="Demandas concluídas"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          aria-valuetext={done + " de " + tasks.length + " demandas concluídas"}
        >
          <svg viewBox="0 0 120 120" aria-hidden="true">
            <circle cx="60" cy="60" r="51" className="ring-track" />
            <circle
              cx="60"
              cy="60"
              r="51"
              className="ring-value"
              pathLength="100"
              strokeDasharray={percent + " 100"}
            />
          </svg>
          <div>
            <strong>
              {percent}
              <small>%</small>
            </strong>
            <span>concluído</span>
          </div>
        </div>
        <div className="rhythm-counts">
          <span>
            <CheckCircle2 size={16} />
            <strong>{done}</strong> concluídas
          </span>
          <span>
            <Activity size={16} />
            <strong>{doing}</strong> em andamento
          </span>
          <small>Todas as demandas não arquivadas</small>
        </div>
      </div>
    </section>
  );
}
