// Cliente do backend próprio (VPS Hostinger). A sessão fica num cookie httpOnly,
// então nenhum token passa pelo JavaScript da página. Todas as permissões são
// validadas no servidor (src/server/store.ts).
import { validateData, type Data } from "./model";

export type CloudRole = "admin" | "editor" | "viewer" | "employee";
export class MissingWorkspaceError extends Error {
  constructor() {
    super("Seu acesso ainda não foi liberado. Peça ao dono o link de convite e crie sua senha por ele.");
  }
}

/** Liga o modo servidor no build (NEXT_PUBLIC_SERVER_DATA=true). Sem ele, roda só no navegador (desenvolvimento). */
export function cloudConfigured() {
  return process.env.NEXT_PUBLIC_SERVER_DATA === "true";
}

async function call<T>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      method: init?.method || "GET",
      credentials: "same-origin",
      cache: "no-store",
      headers: init?.body !== undefined ? { "Content-Type": "application/json" } : undefined,
      body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
    });
  } catch {
    throw new Error("Sem conexão com o servidor. Confira a internet e tente de novo.");
  }
  const result = (await response.json().catch(() => ({}))) as { error?: string } & T;
  if (!response.ok) {
    const error = new Error(result.error || "Não foi possível concluir. Tente novamente.");
    (error as Error & { status?: number }).status = response.status;
    throw error;
  }
  return result;
}

export async function getSession() {
  return call<{ email: string; setupRequired: boolean }>("/api/auth/session");
}
export async function signIn(email: string, password: string) {
  return call<{ ok: true; email: string }>("/api/auth/login", { method: "POST", body: { email, password } });
}
export async function signUp(email: string, password: string) {
  return call<{ ok: true; email: string; owner: boolean }>("/api/auth/signup", { method: "POST", body: { email, password } });
}
export async function signOut() {
  await call("/api/auth/logout", { method: "POST", body: {} });
}
export async function changePassword(current: string, next: string) {
  await call("/api/auth/password", { method: "POST", body: { current, next } });
}

export async function readCloud(workspaceId?: string) {
  try {
    const doc = await call<{ data: unknown; version: number; workspaceId: string; role: CloudRole; permissions?: Permissions; roleName?: string }>(
      "/api/agency/document" + (workspaceId ? "?workspace=" + encodeURIComponent(workspaceId) : ""),
    );
    return {
      data: validateData(doc.data),
      version: Number(doc.version),
      workspaceId: doc.workspaceId,
      role: doc.role,
      permissions: doc.permissions || FULL_ACCESS,
      roleName: doc.roleName || "",
    };
  } catch (e) {
    if ((e as { status?: number }).status === 403 && !workspaceId) throw new MissingWorkspaceError();
    throw e;
  }
}
/** O servidor já prepara a agência na primeira conta; aqui é só a leitura. */
export const ensureCloud = readCloud;

export async function saveCloud(data: Data, version: number, workspaceId: string) {
  const saved = await call<{ version: number }>("/api/agency/document", {
    method: "PUT",
    body: { data, version, workspaceId },
  });
  return saved.version;
}

export async function employeeStatus(workspaceId: string, taskId: string, status: string, version: number) {
  return call<{ version: number }>("/api/agency/task-status", { method: "POST", body: { workspaceId, taskId, status, version } });
}
/** Funcionário: avança a etapa do conteúdo ou marca um item do checklist da própria demanda. */
export async function employeeUpdate(
  workspaceId: string,
  taskId: string,
  patch: { status?: string; stage?: string; checklist?: { id: string; done: boolean } },
  version: number,
) {
  return call<{ version: number }>("/api/agency/task-status", { method: "POST", body: { workspaceId, taskId, version, ...patch } });
}

export type EmployeeAccess = {
  user_id: string;
  team_member_id: string | null;
  email: string;
  kind: "employee" | "member";
  role_id: string | null;
  role_name: string;
};
export async function listEmployees(workspaceId: string) {
  const result = await call<{ members: EmployeeAccess[] }>("/api/agency/members?workspace=" + encodeURIComponent(workspaceId));
  return result.members;
}
/** Libera acesso: com teamId = funcionário (só as próprias demandas); com roleId = cargo da agência. */
export async function grantEmployee(workspaceId: string, email: string, teamId: string, roleId?: string) {
  await call("/api/agency/members", { method: "POST", body: { workspaceId, email, teamId: teamId || undefined, roleId } });
}

// ---------- cargos, permissões e histórico ----------
export type Module = "clientes" | "demandas" | "financeiro" | "equipe";
export type Level = "none" | "view" | "edit";
export type Permissions = Record<Module, Level>;
export const FULL_ACCESS: Permissions = { clientes: "edit", demandas: "edit", financeiro: "edit", equipe: "edit" };
export type RoleInfo = { id: string; name: string; permissions: Permissions; builtIn: boolean; members: number };
export async function listRoles(workspaceId: string) {
  return (await call<{ roles: RoleInfo[] }>("/api/agency/roles?workspace=" + encodeURIComponent(workspaceId))).roles;
}
export async function saveRole(workspaceId: string, role: { id?: string; name: string; permissions: Permissions }) {
  return (await call<{ id: string }>("/api/agency/roles", { method: "POST", body: { workspaceId, ...role } })).id;
}
export async function deleteRole(workspaceId: string, id: string) {
  await call("/api/agency/roles", { method: "POST", body: { workspaceId, id, action: "delete" } });
}
export type HistoryItem = {
  id: number;
  at: string;
  email: string;
  collection: string;
  entityId: string;
  action: "create" | "update" | "delete";
  label: string;
  fields: string[];
};
export async function listHistory(workspaceId: string, limit = 50) {
  return (
    await call<{ items: HistoryItem[] }>(`/api/agency/history?workspace=${encodeURIComponent(workspaceId)}&limit=${limit}`)
  ).items;
}
export async function revokeEmployee(workspaceId: string, userId: string) {
  await call("/api/agency/members", { method: "POST", body: { workspaceId, userId, action: "revoke" } });
}
export async function resetEmployeePassword(workspaceId: string, userId: string, password: string) {
  await call("/api/agency/members", { method: "POST", body: { workspaceId, userId, password, action: "reset-password" } });
}

/** Gera (ou reaproveita) o link de aprovação de um conteúdo para enviar ao cliente. */
export async function createApprovalLink(workspaceId: string, taskId: string, renew = false) {
  const r = await call<{ token: string; expires: string }>("/api/agency/approval", { method: "POST", body: { workspaceId, taskId, renew } });
  return { url: window.location.origin + "/aprovar/" + r.token, expires: r.expires };
}

// ---------- convites da equipe ----------
export type InviteInfo = { token: string; team_member_id: string | null; role_id: string | null; expires_at: string };
export async function listInvites(workspaceId: string) {
  return (await call<{ invites: InviteInfo[] }>("/api/agency/invites?workspace=" + encodeURIComponent(workspaceId))).invites;
}
/** Gera o link de convite: com teamId = funcionário (só as próprias demandas); com roleId = cargo. */
export async function createInvite(workspaceId: string, target: { teamId?: string; roleId?: string; newEmployee?: boolean }) {
  return call<{ token: string; expires: string }>("/api/agency/invites", { method: "POST", body: { workspaceId, ...target } });
}
export async function revokeInvite(workspaceId: string, token: string) {
  await call("/api/agency/invites", { method: "POST", body: { workspaceId, token, action: "revoke" } });
}
export function inviteUrl(token: string) {
  return window.location.origin + "/convite/" + token;
}
export type InviteView = { agency: string; name: string; access: string; kind: "employee" | "member"; askName?: boolean };
export async function readInvite(token: string) {
  return call<InviteView>("/api/public/invite/" + encodeURIComponent(token));
}
export async function acceptInvite(token: string, email: string, password: string, name?: string) {
  return call<{ ok: true; email: string; kind: "employee" | "member" }>("/api/public/invite/" + encodeURIComponent(token), { method: "POST", body: { email, password, name } });
}

// ---------- Prospecção: mensagens padrão e IA ----------
export type ProspectingSettings = { templates: Record<string, string>; openings: { id: string; title: string; text: string }[]; about: string; aiConfigured: boolean; aiKeyEnd: string; aiModel: string };
export async function getProspectingSettings(workspaceId: string) {
  return call<ProspectingSettings>("/api/agency/prospecting?workspace=" + encodeURIComponent(workspaceId));
}
export async function saveProspectingSettings(workspaceId: string, patch: { templates?: Record<string, string>; openings?: { id: string; title: string; text: string }[]; about?: string; aiKey?: string; aiModel?: string }) {
  return call<ProspectingSettings>("/api/agency/prospecting", { method: "POST", body: { workspaceId, ...patch } });
}
export type AiSuggestInput = {
  kind: "abertura" | "resposta" | "retorno1" | "retorno2" | "portfolio" | "reuniao" | "proposta";
  lead: { company: string; niche?: string; district?: string; instagram?: string; observation?: string; stage?: string };
  history: { who: "agencia" | "lead"; text: string }[];
  draft?: string;
  hint?: string;
};
export async function suggestMessage(workspaceId: string, input: AiSuggestInput) {
  return call<{ text: string; tip: string; options: string[] }>("/api/agency/prospecting", { method: "POST", body: { workspaceId, action: "suggest", ...input } });
}
