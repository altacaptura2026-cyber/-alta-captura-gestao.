// Calendário de conteúdo: etapas, formatos e entregas combinadas por cliente.
import type { Data, Task } from "./model";

export const STAGES = [
  { key: "ideia", label: "Ideia" },
  { key: "roteiro", label: "Roteiro" },
  { key: "gravacao", label: "Gravação" },
  { key: "edicao", label: "Edição" },
  { key: "aprovacao", label: "Aprovação" },
  { key: "agendado", label: "Agendado" },
  { key: "postado", label: "Postado" },
] as const;
export type Stage = (typeof STAGES)[number]["key"];
export const STAGE_KEYS = STAGES.map((s) => s.key) as readonly string[];
export const FORMATS = ["Reels", "Carrossel", "Post", "Story", "Vídeo", "Arte"] as const;

export function stageLabel(stage?: string) {
  return STAGES.find((s) => s.key === stage)?.label || "Ideia";
}
/** O status geral acompanha a etapa: ideia = a fazer, postado = concluído, resto = em andamento. */
export function statusForStage(stage: Stage): Task["status"] {
  return stage === "postado" ? "done" : stage === "ideia" ? "todo" : "doing";
}
export function nextStage(stage?: string): Stage | null {
  const i = STAGES.findIndex((s) => s.key === (stage || "ideia"));
  return i >= 0 && i < STAGES.length - 1 ? STAGES[i + 1].key : null;
}
export function isContent(t: Task) {
  return t.kind === "content";
}
/** Data que importa no dia a dia: postagem para conteúdo, prazo para tarefa. */
export function workDate(t: Task) {
  return t.kind === "content" ? t.postDate || t.dueDate : t.dueDate;
}
/** Conteúdos postados no mês para o cliente (para comparar com o combinado). */
export function deliveredInMonth(data: Data, clientId: string, month: string) {
  return data.tasks.filter(
    (t) => !t.archived && t.kind === "content" && t.clientId === clientId && t.stage === "postado" && (workDate(t) || "").startsWith(month),
  ).length;
}
/** Conteúdos planejados (qualquer etapa) no mês para o cliente. */
export function plannedInMonth(data: Data, clientId: string, month: string) {
  return data.tasks.filter((t) => !t.archived && t.kind === "content" && t.clientId === clientId && (workDate(t) || "").startsWith(month)).length;
}

/** Checklist padrão por formato (o dono pode editar depois em cada conteúdo). */
export const CHECKLIST_TEMPLATES: Record<string, string[]> = {
  Reels: ["Roteiro / gancho dos 3 primeiros segundos", "Gravação (takes + B-roll)", "Edição com legenda na tela", "Capa", "Legenda e CTA", "Enviar para aprovação"],
  Carrossel: ["Texto de cada slide", "Design dos slides", "Revisão de português", "Legenda e CTA", "Enviar para aprovação"],
  Post: ["Ideia e texto", "Arte", "Legenda e CTA", "Enviar para aprovação"],
  Story: ["Roteiro da sequência", "Gravar / montar", "Enquete ou link", "Publicar"],
  Vídeo: ["Roteiro", "Captação", "Edição", "Trilha (colocar no app)", "Capa e título", "Enviar para aprovação"],
  Arte: ["Briefing", "Criação", "Revisão", "Enviar para aprovação"],
};
/** Retorno recente do cliente: último pedido de ajuste em aberto ou aprovação dos últimos 7 dias. */
export function clientFeedback(tasks: Task[], now = new Date()) {
  const week = new Date(now.getTime() - 7 * 864e5).toISOString();
  return tasks
    .filter((t) => !t.archived && t.kind === "content" && t.approvals?.length)
    .map((t) => ({ task: t, last: t.approvals![t.approvals!.length - 1] }))
    .filter(({ task, last }) => (last.decision === "changes" && task.stage !== "postado" && task.stage !== "agendado") || last.at >= week)
    .sort((a, b) => (a.last.decision === b.last.decision ? b.last.at.localeCompare(a.last.at) : a.last.decision === "changes" ? -1 : 1));
}
