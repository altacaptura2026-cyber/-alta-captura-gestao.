"use client";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { Check, Copy, KeyRound, Link2, MessageCircle, UserPlus, X } from "lucide-react";
import { useData } from "./data-provider";
import {
  createInvite,
  grantEmployee,
  inviteUrl,
  listEmployees,
  listInvites,
  listRoles,
  resetEmployeePassword,
  revokeEmployee,
  revokeInvite,
  type EmployeeAccess,
  type InviteInfo,
  type RoleInfo,
} from "@/lib/cloud";
import { dateLabel, type TeamMember } from "@/lib/model";

type Ctx = {
  enabled: boolean;
  members: EmployeeAccess[];
  invites: InviteInfo[];
  roles: RoleInfo[];
  busy: boolean;
  message: string;
  run: (work: () => Promise<unknown>, done?: string) => Promise<boolean>;
};
const AccessContext = createContext<Ctx | null>(null);

/** Carrega acessos, convites e cargos uma vez para a tela de Equipe. Só o dono, só no servidor. */
export function TeamAccessProvider({ children }: { children: ReactNode }) {
  const store = useData();
  const enabled = store.role === "admin" && store.backend === "cloud";
  const [members, setMembers] = useState<EmployeeAccess[]>([]),
    [invites, setInvites] = useState<InviteInfo[]>([]),
    [roles, setRoles] = useState<RoleInfo[]>([]),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  const load = useCallback(async () => {
    const [m, i, r] = await Promise.all([listEmployees(store.workspaceId), listInvites(store.workspaceId), listRoles(store.workspaceId)]);
    setMembers(m);
    setInvites(i);
    setRoles(r);
  }, [store.workspaceId]);
  useEffect(() => {
    if (enabled) void load().catch((e) => setMessage(e.message));
  }, [enabled, load]);
  useEffect(() => {
    if (!enabled) return;
    const refresh = () => void load().catch(() => undefined);
    window.addEventListener("alta-roles-changed", refresh);
    return () => window.removeEventListener("alta-roles-changed", refresh);
  }, [enabled, load]);
  const run = useCallback(
    async (work: () => Promise<unknown>, done = "") => {
      setBusy(true);
      setMessage("");
      try {
        await work();
        await load();
        setMessage(done);
        return true;
      } catch (e) {
        setMessage(e instanceof Error ? e.message : "Não foi possível concluir.");
        return false;
      } finally {
        setBusy(false);
      }
    },
    [load],
  );
  return <AccessContext.Provider value={{ enabled, members, invites, roles, busy, message, run }}>{children}</AccessContext.Provider>;
}

function inviteMessage(name: string, token: string) {
  const first = name.trim().split(/\s+/)[0];
  return (first ? "Oi, " + first + "! " : "") + "Seu acesso ao sistema da agência está aqui: " + inviteUrl(token) + "\nAbra o link, crie sua senha e pronto. O link vale 7 dias.";
}

/** Link do convite pronto para enviar: copiar ou abrir o WhatsApp. */
function InviteShare({ invite, name, onCancel, busy }: { invite: InviteInfo; name: string; onCancel: () => void; busy: boolean }) {
  const [copied, setCopied] = useState(false);
  const url = typeof window === "undefined" ? "" : inviteUrl(invite.token);
  return (
    <div className="invite-share">
      <p>
        <Link2 size={15} /> Convite pronto, vale para uma pessoa. Envie o link: ela abre, cria a senha e já entra. Vale até {dateLabel(invite.expires_at.slice(0, 10))}.
      </p>
      <input value={url} readOnly aria-label={"Link de convite" + (name ? " de " + name : "")} onFocus={(e) => e.currentTarget.select()} />
      <div className="invite-actions">
        <a className="primary" href={"https://wa.me/?text=" + encodeURIComponent(inviteMessage(name, invite.token))} target="_blank" rel="noopener noreferrer">
          <MessageCircle size={15} /> Enviar no WhatsApp
        </a>
        <button
          type="button"
          className="quiet"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(url);
              setCopied(true);
              setTimeout(() => setCopied(false), 2500);
            } catch {
              setCopied(false);
            }
          }}
        >
          {copied ? <Check size={15} /> : <Copy size={15} />} {copied ? "Link copiado" : "Copiar link"}
        </button>
        <button type="button" className="text-button" disabled={busy} onClick={onCancel}>
          Cancelar convite
        </button>
      </div>
    </div>
  );
}

/** Dentro do cartão de cada pessoa: o acesso dela ao sistema e a ação que falta. */
export function PersonAccess({ person }: { person: TeamMember }) {
  const store = useData();
  const ctx = useContext(AccessContext);
  const [manage, setManage] = useState(false);
  if (!ctx?.enabled || person.archived) return null;
  const member = ctx.members.find((m) => m.team_member_id === person.id);
  const invite = ctx.invites.find((i) => i.team_member_id === person.id && !i.role_id);
  return (
    <div className="person-access">
      <div className="person-access-head">
        <span>Acesso ao sistema</span>
        {member ? <span className="badge active-status">Com acesso</span> : invite ? <span className="badge pending">Convite enviado</span> : <span className="badge">Sem acesso</span>}
      </div>
      {member ? (
        <>
          <p className="person-access-line">
            Entra com <b>{member.email}</b>
            <button type="button" className="text-button" onClick={() => setManage(!manage)} aria-expanded={manage}>
              {manage ? "Fechar" : "Gerenciar"}
            </button>
          </p>
          {manage ? (
            <div className="person-access-manage">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const form = e.currentTarget;
                  const password = String(new FormData(form).get("password") || "");
                  if (await ctx.run(() => resetEmployeePassword(store.workspaceId, member.user_id, password), "Senha nova definida. Passe para " + person.name + " por um canal seguro.")) form.reset();
                }}
              >
                <label className="field">
                  Nova senha (mínimo 8 caracteres)
                  <input name="password" type="password" minLength={8} autoComplete="new-password" required />
                </label>
                <button className="quiet" disabled={ctx.busy}>
                  <KeyRound size={15} /> Definir senha
                </button>
              </form>
              <button
                type="button"
                className="text-button danger"
                disabled={ctx.busy}
                onClick={() => void ctx.run(() => revokeEmployee(store.workspaceId, member.user_id), "Acesso de " + person.name + " removido.").then(() => setManage(false))}
              >
                <X size={15} /> Remover acesso
              </button>
            </div>
          ) : null}
        </>
      ) : invite ? (
        <InviteShare invite={invite} name={person.name} busy={ctx.busy} onCancel={() => void ctx.run(() => revokeInvite(store.workspaceId, invite.token), "Convite cancelado.")} />
      ) : (
        <button type="button" className="quiet person-invite" disabled={ctx.busy} onClick={() => void ctx.run(() => createInvite(store.workspaceId, { teamId: person.id }))}>
          <UserPlus size={15} /> Convidar {person.name.trim().split(/\s+/)[0]}
        </button>
      )}
    </div>
  );
}

/** No topo da Equipe: um link só. A pessoa abre, preenche nome, e-mail e senha e vira funcionário. */
export function TeamInvite() {
  const store = useData();
  const ctx = useContext(AccessContext);
  if (!ctx?.enabled) return null;
  const open = ctx.invites.filter((i) => !i.team_member_id && !i.role_id);
  return (
    <section className="panel team-invite">
      <div className="team-invite-head">
        <div>
          <h2>Convidar funcionário</h2>
          <p>Gere o link e mande no WhatsApp. A pessoa preenche nome, e-mail e senha, entra na equipe sozinha e só vê as próprias tarefas.</p>
        </div>
        <button type="button" className="primary" disabled={ctx.busy} onClick={() => void ctx.run(() => createInvite(store.workspaceId, { newEmployee: true }))}>
          <UserPlus size={15} /> {open.length ? "Gerar outro convite" : "Gerar link de convite"}
        </button>
      </div>
      {open.length ? (
        <div className="team-invite-list">
          {open.map((i) => (
            <InviteShare key={i.token} invite={i} name="" busy={ctx.busy} onCancel={() => void ctx.run(() => revokeInvite(store.workspaceId, i.token), "Convite cancelado.")} />
          ))}
        </div>
      ) : null}
    </section>
  );
}

/** Abaixo das pessoas: avisos, gestores (cargos) e o vínculo manual por e-mail. */
export function TeamAccess() {
  const store = useData();
  const ctx = useContext(AccessContext);
  const [role, setRole] = useState("");
  if (!ctx?.enabled) return null;
  const managers = ctx.members.filter((m) => m.kind === "member");
  const roleInvites = ctx.invites.filter((i) => i.role_id);
  const loose = ctx.members.filter((m) => m.kind === "employee" && !store.data.team.some((p) => p.id === m.team_member_id && !p.archived));
  return (
    <>
      {ctx.message ? <p className="access-message" role="status">{ctx.message}</p> : null}
      <section className="panel access-panel">
        <div className="panel-head">
          <div>
            <h2>Gestores</h2>
            <p>Quem ajuda a tocar a agência e entra no painel completo, com o que o cargo permite. Funcionário comum você convida no cartão dele, acima.</p>
          </div>
        </div>
        <div className="access-body">
          {managers.length || roleInvites.length || loose.length ? (
            <ul className="access-list">
              {managers.map((m) => (
                <li key={m.user_id}>
                  <div>
                    <strong>{m.email}</strong>
                    <small>Cargo: {m.role_name}</small>
                  </div>
                  <button type="button" className="text-button danger" disabled={ctx.busy} onClick={() => void ctx.run(() => revokeEmployee(store.workspaceId, m.user_id), "Acesso removido.")}>
                    Remover acesso
                  </button>
                </li>
              ))}
              {loose.map((m) => (
                <li key={m.user_id}>
                  <div>
                    <strong>{m.email}</strong>
                    <small>Funcionário de uma pessoa arquivada</small>
                  </div>
                  <button type="button" className="text-button danger" disabled={ctx.busy} onClick={() => void ctx.run(() => revokeEmployee(store.workspaceId, m.user_id), "Acesso removido.")}>
                    Remover acesso
                  </button>
                </li>
              ))}
              {roleInvites.map((i) => (
                <li key={i.token} className="stack">
                  <div>
                    <strong>Convite de gestor</strong>
                    <small>Cargo: {ctx.roles.find((r) => r.id === i.role_id)?.name || "—"}</small>
                  </div>
                  <InviteShare invite={i} name="" busy={ctx.busy} onCancel={() => void ctx.run(() => revokeInvite(store.workspaceId, i.token), "Convite cancelado.")} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">Nenhum gestor além de você.</p>
          )}
          <form
            className="access-invite-role"
            onSubmit={(e) => {
              e.preventDefault();
              if (role) void ctx.run(() => createInvite(store.workspaceId, { roleId: role }));
            }}
          >
            <label className="field">
              Convidar um gestor com o cargo
              <select value={role} onChange={(e) => setRole(e.target.value)} required>
                <option value="">Escolha o cargo</option>
                {ctx.roles.map((r) => (
                  <option key={r.id} value={r.id}>{r.name}</option>
                ))}
              </select>
            </label>
            <button className="quiet" disabled={ctx.busy || !role}>
              <UserPlus size={15} /> Gerar convite
            </button>
          </form>
          <details className="access-legacy">
            <summary>A pessoa já criou a conta sozinha? Vincular pelo e-mail</summary>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const form = e.currentTarget;
                const fields = new FormData(form);
                const target = String(fields.get("target") || "");
                const ok = await ctx.run(
                  () => grantEmployee(store.workspaceId, String(fields.get("email")), target.startsWith("t:") ? target.slice(2) : "", target.startsWith("r:") ? target.slice(2) : undefined),
                  "Acesso liberado. A pessoa entra com a senha que ela criou.",
                );
                if (ok) form.reset();
              }}
            >
              <label className="field">
                E-mail da conta
                <input type="email" name="email" required />
              </label>
              <label className="field">
                Vincular a
                <select name="target" required>
                  <option value="">Escolha</option>
                  {store.data.team.filter((p) => !p.archived).map((p) => (
                    <option key={p.id} value={"t:" + p.id}>{p.name} (funcionário)</option>
                  ))}
                  {ctx.roles.map((r) => (
                    <option key={r.id} value={"r:" + r.id}>Cargo: {r.name}</option>
                  ))}
                </select>
              </label>
              <button className="quiet" disabled={ctx.busy}>Liberar acesso</button>
            </form>
          </details>
        </div>
      </section>
    </>
  );
}
