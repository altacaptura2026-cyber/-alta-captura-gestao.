"use client";
// Cargos com permissões por módulo e histórico de alterações. Só o dono vê e usa;
// o servidor valida tudo de novo (a tela só exibe).
import { useEffect, useState } from "react";
import { useData } from "./data-provider";
import {
  deleteRole,
  listHistory,
  listRoles,
  saveRole,
  type HistoryItem,
  type Level,
  type Module,
  type Permissions,
  type RoleInfo,
} from "@/lib/cloud";

const MODULES: { key: Module; label: string; hint: string }[] = [
  { key: "clientes", label: "Clientes", hint: "Cadastro de clientes" },
  { key: "demandas", label: "Demandas", hint: "Tarefas e entregas" },
  { key: "financeiro", label: "Financeiro", hint: "Recebimentos, despesas, assinaturas, mensalidades e salários" },
  { key: "equipe", label: "Equipe", hint: "Pessoas da equipe" },
];
const LEVELS: { key: Level; label: string }[] = [
  { key: "none", label: "Sem acesso" },
  { key: "view", label: "Ver" },
  { key: "edit", label: "Editar" },
];
const EMPTY: Permissions = { clientes: "view", demandas: "edit", financeiro: "none", equipe: "none" };
const changed = () => window.dispatchEvent(new Event("alta-roles-changed"));
const error = (e: unknown) => (e instanceof Error ? e.message : "Não foi possível concluir.");

export function RolesPanel() {
  const store = useData();
  const [roles, setRoles] = useState<RoleInfo[]>([]),
    [editing, setEditing] = useState<{ id?: string; name: string; permissions: Permissions } | null>(null),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  const enabled = store.role === "admin" && store.backend === "cloud";
  async function load() {
    setRoles(await listRoles(store.workspaceId));
  }
  useEffect(() => {
    if (enabled) void load().catch((e) => setMessage(error(e)));
  }, [enabled, store.workspaceId]);
  if (!enabled) return null;
  return (
    <section className="panel">
      <div className="panel-head">
        <div>
          <h2>Cargos e permissões</h2>
          <p>Defina o que cada cargo pode ver ou editar. Quem não vê o Financeiro também não vê mensalidades e salários.</p>
        </div>
      </div>
      <div className="settings-content">
        <ul className="team-access-list">
          {roles.map((r) => (
            <li key={r.id}>
              <strong>{r.name}</strong>{" "}
              <small>
                {MODULES.map((m) => `${m.label}: ${LEVELS.find((l) => l.key === r.permissions[m.key])?.label}`).join(" · ")}
                {" · "}
                {r.members === 1 ? "1 pessoa" : `${r.members} pessoas`}
                {r.builtIn ? " · padrão" : ""}
              </small>{" "}
              {!r.builtIn ? (
                <>
                  <button className="quiet" disabled={busy} onClick={() => setEditing({ id: r.id, name: r.name, permissions: r.permissions })}>
                    Editar
                  </button>
                  <button
                    className="quiet"
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true);
                      setMessage("");
                      try {
                        await deleteRole(store.workspaceId, r.id);
                        await load();
                        changed();
                        setMessage("Cargo excluído.");
                      } catch (e) {
                        setMessage(error(e));
                      } finally {
                        setBusy(false);
                      }
                    }}
                  >
                    Excluir
                  </button>
                </>
              ) : null}
            </li>
          ))}
        </ul>
        {editing ? (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              setMessage("");
              try {
                await saveRole(store.workspaceId, editing);
                await load();
                changed();
                setEditing(null);
                setMessage("Cargo salvo. Vale a partir da próxima vez que a pessoa abrir o sistema.");
              } catch (err) {
                setMessage(error(err));
              } finally {
                setBusy(false);
              }
            }}
          >
            <label className="field">
              Nome do cargo
              <input
                value={editing.name}
                maxLength={60}
                required
                onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                placeholder="Ex.: Social media"
              />
            </label>
            {MODULES.map((m) => (
              <label className="field" key={m.key}>
                {m.label} <small>{m.hint}</small>
                <select
                  value={editing.permissions[m.key]}
                  onChange={(e) =>
                    setEditing({ ...editing, permissions: { ...editing.permissions, [m.key]: e.target.value as Level } })
                  }
                >
                  {LEVELS.map((l) => (
                    <option key={l.key} value={l.key}>
                      {l.label}
                    </option>
                  ))}
                </select>
              </label>
            ))}
            <button className="primary" disabled={busy}>
              Salvar cargo
            </button>{" "}
            <button className="quiet" type="button" onClick={() => setEditing(null)}>
              Cancelar
            </button>
          </form>
        ) : (
          <button className="quiet" disabled={busy} onClick={() => setEditing({ name: "", permissions: { ...EMPTY } })}>
            Criar cargo
          </button>
        )}
        {message ? <p role="status">{message}</p> : null}
      </div>
    </section>
  );
}

const COLLECTION_LABELS: Record<string, string> = {
  clients: "Cliente",
  tasks: "Demanda",
  entries: "Lançamento",
  subscriptions: "Assinatura",
  team: "Equipe",
};
const ACTION_LABELS = { create: "criou", update: "alterou", delete: "excluiu" } as const;

export function HistoryPanel() {
  const store = useData();
  const [items, setItems] = useState<HistoryItem[]>([]),
    [message, setMessage] = useState(""),
    [limit, setLimit] = useState(30);
  const enabled = store.role === "admin" && store.backend === "cloud";
  useEffect(() => {
    if (enabled)
      void listHistory(store.workspaceId, limit)
        .then(setItems)
        .catch((e) => setMessage(error(e)));
  }, [enabled, store.workspaceId, store.revision, limit]);
  if (!enabled) return null;
  return (
    <section className="panel">
      <div className="panel-head">
        <div>
          <h2>Histórico de alterações</h2>
          <p>Quem criou, alterou ou excluiu cada registro, e quando.</p>
        </div>
      </div>
      <div className="settings-content">
        {items.length ? (
          <ul className="team-access-list">
            {items.map((i) => (
              <li key={i.id}>
                <small>{new Date(i.at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}</small>{" "}
                <strong>{i.email}</strong> {ACTION_LABELS[i.action]} {COLLECTION_LABELS[i.collection]?.toLowerCase() || i.collection}{" "}
                <strong>{i.label || i.entityId}</strong>
                {i.fields.length ? <small> — {i.fields.join(", ")}</small> : null}
              </li>
            ))}
          </ul>
        ) : (
          <p>Nenhuma alteração registrada ainda. As próximas aparecem aqui.</p>
        )}
        {items.length >= limit && limit < 200 ? (
          <button className="quiet" onClick={() => setLimit(Math.min(limit + 50, 200))}>
            Ver mais
          </button>
        ) : null}
        {message ? <p role="status">{message}</p> : null}
      </div>
    </section>
  );
}
