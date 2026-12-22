// Banco próprio da gestão (SQLite embutido no Node, sem dependências externas).
// Contas, sessões, cargos com permissões por módulo, registros por entidade
// (uma tabela por tipo) e histórico de alterações. Toda permissão é decidida
// aqui, no servidor — a tela só exibe.
import { randomBytes, randomUUID, scryptSync, timingSafeEqual, createHash } from "node:crypto";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { emptyData, validateData, type Approval, type Data, type Task } from "../lib/model";
import { STAGE_KEYS, statusForStage, type Stage } from "../lib/content";
import { phoneKey } from "../lib/prospecting";
import { DEFAULT_ABOUT } from "../lib/prospecting-defaults";

type SqliteModule = typeof import("node:sqlite");
type Database = InstanceType<SqliteModule["DatabaseSync"]>;
export type AccessKind = "admin" | "member" | "employee";
/** Papel exibido pela tela (compatível com a versão anterior). */
export type Role = "admin" | "editor" | "viewer" | "employee";
export type SessionUser = { id: string; email: string };
export class StoreError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

// ---------- módulos, coleções e permissões ----------
export const MODULES = ["clientes", "demandas", "financeiro", "equipe"] as const;
export type Module = (typeof MODULES)[number];
export type Level = "none" | "view" | "edit";
export type Permissions = Record<Module, Level>;
export const MODULE_LABELS: Record<Module, string> = {
  clientes: "Clientes",
  demandas: "Demandas",
  financeiro: "Financeiro",
  equipe: "Equipe",
};
type CollectionName = "clients" | "tasks" | "entries" | "subscriptions" | "team" | "leads";
const COLLECTIONS: { name: CollectionName; table: string; module: Module; ownerOnly?: boolean }[] = [
  { name: "clients", table: "clients", module: "clientes" },
  { name: "tasks", table: "tasks", module: "demandas" },
  { name: "entries", table: "entries", module: "financeiro" },
  { name: "subscriptions", table: "subscriptions", module: "financeiro" },
  { name: "team", table: "team_members", module: "equipe" },
  // Prospecção: só o dono vê e altera (gestores e funcionários recebem a lista vazia).
  { name: "leads", table: "leads", module: "clientes", ownerOnly: true },
];
/** Campos financeiros dentro de outros módulos: só aparecem para quem vê o Financeiro. */
const FINANCIAL_FIELDS: Partial<Record<CollectionName, string[]>> = {
  clients: ["monthlyFee", "dueDay"],
  team: ["amount", "dueDay", "type"],
};
export const ALL_EDIT: Permissions = { clientes: "edit", demandas: "edit", financeiro: "edit", equipe: "edit" };
const ALL_VIEW: Permissions = { clientes: "view", demandas: "view", financeiro: "view", equipe: "view" };
const LEVELS: Level[] = ["none", "view", "edit"];

function normalizePermissions(value: unknown): Permissions {
  const input = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
  const result = {} as Permissions;
  for (const m of MODULES) result[m] = LEVELS.includes(input[m] as Level) ? (input[m] as Level) : "none";
  return result;
}

const SESSION_DAYS = 30;

function sqlite(): SqliteModule {
  // getBuiltinModule evita que o empacotador do Next tente resolver "node:sqlite".
  const loader = process as unknown as { getBuiltinModule(id: string): unknown };
  return loader.getBuiltinModule("node:sqlite") as SqliteModule;
}

const now = () => new Date().toISOString();

export function openDatabase(file: string): Database {
  if (file !== ":memory:") mkdirSync(dirname(file), { recursive: true });
  const db = new (sqlite().DatabaseSync)(file);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
    );
    CREATE TABLE IF NOT EXISTS workspaces (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
    );
    CREATE TABLE IF NOT EXISTS documents (
      workspace_id TEXT PRIMARY KEY REFERENCES workspaces(id) ON DELETE CASCADE,
      data TEXT NOT NULL,
      version INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
      updated_by TEXT
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
    );
    CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);
    CREATE TABLE IF NOT EXISTS audit (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
      workspace_id TEXT,
      user_id TEXT,
      action TEXT NOT NULL,
      detail TEXT
    );
    CREATE TABLE IF NOT EXISTS roles (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      permissions TEXT NOT NULL,
      built_in INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
      UNIQUE (workspace_id, name)
    );
    CREATE TABLE IF NOT EXISTS entity_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
      workspace_id TEXT NOT NULL,
      user_id TEXT,
      collection TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      action TEXT NOT NULL CHECK (action IN ('create','update','delete')),
      before TEXT,
      after TEXT
    );
    CREATE INDEX IF NOT EXISTS entity_history_ws ON entity_history(workspace_id, id DESC);
    CREATE INDEX IF NOT EXISTS entity_history_entity ON entity_history(workspace_id, collection, entity_id);
    CREATE TABLE IF NOT EXISTS approval_links (
      token TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      task_id TEXT NOT NULL,
      created_by TEXT,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
      expires_at TEXT NOT NULL,
      revoked_at TEXT
    );
    CREATE INDEX IF NOT EXISTS approval_links_task ON approval_links(workspace_id, task_id);
    CREATE TABLE IF NOT EXISTS invites (
      token TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      team_member_id TEXT,
      role_id TEXT,
      created_by TEXT,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
      expires_at TEXT NOT NULL,
      used_at TEXT,
      used_by TEXT,
      revoked_at TEXT
    );
    CREATE INDEX IF NOT EXISTS invites_ws ON invites(workspace_id);
    CREATE TABLE IF NOT EXISTS settings (
      workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      key TEXT NOT NULL,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
      PRIMARY KEY (workspace_id, key)
    );
  `);
  for (const c of COLLECTIONS)
    db.exec(`
      CREATE TABLE IF NOT EXISTS ${c.table} (
        workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
        id TEXT NOT NULL,
        position INTEGER NOT NULL,
        data TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
        updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
        updated_by TEXT,
        PRIMARY KEY (workspace_id, id)
      );
      CREATE INDEX IF NOT EXISTS ${c.table}_order ON ${c.table}(workspace_id, position);
    `);
  migrate(db);
  return db;
}

function columns(db: Database, table: string) {
  return (db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map((c) => c.name);
}

/** Migrações idempotentes: rodam a cada abertura e só agem no que falta. */
function migrate(db: Database) {
  tx(db, () => {
    if (!columns(db, "workspaces").includes("version"))
      db.exec("ALTER TABLE workspaces ADD COLUMN version INTEGER NOT NULL DEFAULT 0");
    if (!columns(db, "workspaces").includes("migrated_at")) db.exec("ALTER TABLE workspaces ADD COLUMN migrated_at TEXT");

    // members: papéis admin / member (com cargo) / employee. A versão antiga tinha editor/viewer.
    const membersSql = (db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='members'").get() as
      | { sql: string }
      | undefined)?.sql;
    const createMembers = `
      CREATE TABLE members (
        workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        role TEXT NOT NULL CHECK (role IN ('admin','member','employee')),
        role_id TEXT REFERENCES roles(id),
        team_member_id TEXT,
        PRIMARY KEY (workspace_id, user_id)
      )`;
    if (!membersSql) db.exec(createMembers);
    else if (membersSql.includes("'editor'")) {
      // Converte editor/viewer em cargos padrão, preservando todos os acessos.
      const old = db.prepare("SELECT workspace_id, user_id, role, team_member_id FROM members").all() as {
        workspace_id: string;
        user_id: string;
        role: string;
        team_member_id: string | null;
      }[];
      db.exec("DROP INDEX IF EXISTS members_employee_team; DROP INDEX IF EXISTS members_user; ALTER TABLE members RENAME TO members_legacy;");
      db.exec(createMembers);
      for (const m of old) {
        let role = m.role,
          roleId: string | null = null;
        if (role === "editor" || role === "viewer") {
          roleId = ensureBuiltInRoles(db, m.workspace_id)[role === "editor" ? "edit" : "view"];
          role = "member";
        }
        db.prepare("INSERT INTO members (workspace_id, user_id, role, role_id, team_member_id) VALUES (?, ?, ?, ?, ?)").run(
          m.workspace_id,
          m.user_id,
          role,
          roleId,
          m.team_member_id,
        );
      }
      db.exec("DROP TABLE members_legacy");
      audit(db, null, null, "members_migrated", { count: old.length });
    }
    db.exec(`
      CREATE UNIQUE INDEX IF NOT EXISTS members_employee_team ON members(workspace_id, team_member_id) WHERE role = 'employee';
      CREATE INDEX IF NOT EXISTS members_user ON members(user_id);
    `);

    // Documento único → registros por entidade. O documento antigo fica guardado como cópia.
    const pending = db
      .prepare("SELECT w.id, d.data, d.version FROM workspaces w JOIN documents d ON d.workspace_id = w.id WHERE w.migrated_at IS NULL")
      .all() as { id: string; data: string; version: number }[];
    for (const w of pending) {
      const doc = validateData(JSON.parse(w.data));
      for (const c of COLLECTIONS) writeCollection(db, w.id, c.table, doc[c.name] as unknown as Rec[], null);
      db.prepare("UPDATE workspaces SET version = ?, migrated_at = ? WHERE id = ?").run(w.version, now(), w.id);
      audit(db, w.id, null, "document_split", { version: w.version });
    }
    for (const w of db.prepare("SELECT id FROM workspaces").all() as { id: string }[]) ensureBuiltInRoles(db, w.id);
  });
}

function ensureBuiltInRoles(db: Database, workspaceId: string) {
  const ids = { edit: "", view: "" };
  for (const [key, name, perms] of [
    ["edit", "Edição total", ALL_EDIT],
    ["view", "Consulta", ALL_VIEW],
  ] as const) {
    const row = db.prepare("SELECT id FROM roles WHERE workspace_id = ? AND name = ?").get(workspaceId, name) as
      | { id: string }
      | undefined;
    if (row) ids[key] = row.id;
    else {
      ids[key] = randomUUID();
      db.prepare("INSERT INTO roles (id, workspace_id, name, permissions, built_in) VALUES (?, ?, ?, ?, 1)").run(
        ids[key],
        workspaceId,
        name,
        JSON.stringify(perms),
      );
    }
  }
  return ids;
}

function tx<T>(db: Database, run: () => T): T {
  if (db.isTransaction) return run();
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = run();
    db.exec("COMMIT");
    return result;
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}

function audit(db: Database, workspaceId: string | null, userId: string | null, action: string, detail?: unknown) {
  db.prepare("INSERT INTO audit (workspace_id, user_id, action, detail) VALUES (?, ?, ?, ?)").run(
    workspaceId,
    userId,
    action,
    detail === undefined ? null : JSON.stringify(detail),
  );
}

// ---------- senhas (scrypt, embutido no Node) ----------
const SCRYPT = { N: 16384, r: 8, p: 1, keylen: 64 };
export function hashPassword(password: string) {
  const salt = randomBytes(16);
  const hash = scryptSync(password, salt, SCRYPT.keylen, { N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p });
  return ["scrypt", SCRYPT.N, SCRYPT.r, SCRYPT.p, salt.toString("base64"), hash.toString("base64")].join("$");
}
export function verifyPassword(password: string, stored: string) {
  const [kind, n, r, p, salt, hash] = stored.split("$");
  if (kind !== "scrypt" || !salt || !hash) return false;
  const expected = Buffer.from(hash, "base64");
  const actual = scryptSync(password, Buffer.from(salt, "base64"), expected.length, {
    N: Number(n),
    r: Number(r),
    p: Number(p),
  });
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
function checkEmail(email: string) {
  const value = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) || value.length > 254)
    throw new StoreError("Informe um e-mail válido.");
  return value;
}
function checkPassword(password: string) {
  if (typeof password !== "string" || password.length < 8 || password.length > 200)
    throw new StoreError("Use uma senha com pelo menos 8 caracteres.");
  return password;
}

// ---------- contas e sessões ----------
export function setupRequired(db: Database) {
  const row = db.prepare("SELECT COUNT(*) AS n FROM workspaces").get() as { n: number };
  return row.n === 0;
}

/** Cria uma conta. Sem nenhuma agência no banco, a primeira conta vira o dono. */
export function signUp(db: Database, email: string, password: string) {
  const mail = checkEmail(email);
  checkPassword(password);
  return tx(db, () => {
    if (db.prepare("SELECT 1 FROM users WHERE email = ?").get(mail))
      throw new StoreError("Este e-mail já tem conta. Use Entrar.", 409);
    const id = randomUUID();
    db.prepare("INSERT INTO users (id, email, password_hash) VALUES (?, ?, ?)").run(id, mail, hashPassword(password));
    let owner = false;
    if (setupRequired(db)) {
      const workspace = randomUUID();
      db.prepare("INSERT INTO workspaces (id, name, version, migrated_at) VALUES (?, ?, 0, ?)").run(workspace, "Alta Captura", now());
      db.prepare("INSERT INTO members (workspace_id, user_id, role) VALUES (?, ?, 'admin')").run(workspace, id);
      ensureBuiltInRoles(db, workspace);
      audit(db, workspace, id, "workspace_created");
      owner = true;
    }
    audit(db, null, id, "user_created", { email: mail, owner });
    return { id, email: mail, owner };
  });
}

export function login(db: Database, email: string, password: string) {
  const mail = String(email || "").trim().toLowerCase();
  const user = db.prepare("SELECT id, email, password_hash FROM users WHERE email = ?").get(mail) as
    | { id: string; email: string; password_hash: string }
    | undefined;
  // Mesmo custo de verificação com e sem conta, para não revelar quais e-mails existem.
  const ok = verifyPassword(String(password || ""), user?.password_hash || hashPassword("x".repeat(12)));
  if (!user || !ok) throw new StoreError("Não foi possível entrar. Confira e-mail e senha.", 401);
  return createSession(db, user.id);
}

export function createSession(db: Database, userId: string) {
  const token = randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + SESSION_DAYS * 864e5).toISOString();
  db.prepare("DELETE FROM sessions WHERE expires_at < ?").run(now());
  db.prepare("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)").run(sha(token), userId, expires);
  return { token, expires };
}

export function sessionUser(db: Database, token: string | undefined): SessionUser | null {
  if (!token) return null;
  const row = db
    .prepare(
      "SELECT u.id, u.email FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?",
    )
    .get(sha(token), now()) as SessionUser | undefined;
  return row || null;
}

export function logout(db: Database, token: string | undefined) {
  if (token) db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(sha(token));
}

function sha(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

// ---------- acesso à agência ----------
type Membership = {
  workspace_id: string;
  role: AccessKind;
  role_id: string | null;
  team_member_id: string | null;
};
export type Access = Membership & { permissions: Permissions; roleName: string };

export function membership(db: Database, userId: string, workspaceId?: string): Membership | null {
  const sql = "SELECT workspace_id, role, role_id, team_member_id FROM members WHERE user_id = ?";
  const row = (
    workspaceId
      ? db.prepare(sql + " AND workspace_id = ?").get(userId, workspaceId)
      : db.prepare(sql + " ORDER BY workspace_id LIMIT 1").get(userId)
  ) as Membership | undefined;
  return row || null;
}

function resolveAccess(db: Database, m: Membership): Access {
  if (m.role === "admin") return { ...m, permissions: { ...ALL_EDIT }, roleName: "Dono" };
  if (m.role === "employee")
    return { ...m, permissions: { clientes: "none", demandas: "view", financeiro: "none", equipe: "none" }, roleName: "Funcionário" };
  const role = m.role_id
    ? (db.prepare("SELECT name, permissions FROM roles WHERE id = ? AND workspace_id = ?").get(m.role_id, m.workspace_id) as
        | { name: string; permissions: string }
        | undefined)
    : undefined;
  return {
    ...m,
    permissions: role ? normalizePermissions(JSON.parse(role.permissions)) : normalizePermissions({}),
    roleName: role?.name || "Sem cargo",
  };
}

function requireAccess(db: Database, user: SessionUser, workspaceId?: string) {
  const m = membership(db, user.id, workspaceId);
  if (!m)
    throw new StoreError(
      "Seu acesso ainda não foi liberado. Peça ao dono para vincular seu e-mail à agência.",
      403,
    );
  return resolveAccess(db, m);
}

/** Papel no formato antigo, usado pela tela para liberar ou travar a edição. */
function legacyRole(access: Access): Role {
  if (access.role === "admin" || access.role === "employee") return access.role;
  return MODULES.some((m) => access.permissions[m] === "edit") ? "editor" : "viewer";
}

// ---------- registros por entidade ----------
type Rec = { id: string } & Record<string, unknown>;

function readCollection(db: Database, workspaceId: string, table: string): Rec[] {
  return (db.prepare(`SELECT data FROM ${table} WHERE workspace_id = ? ORDER BY position, id`).all(workspaceId) as { data: string }[]).map(
    (r) => JSON.parse(r.data) as Rec,
  );
}

/** Grava a coleção inteira comparando com o que existe: cria, altera e exclui só o que mudou, com histórico. */
function writeCollection(db: Database, workspaceId: string, table: string, next: Rec[], userId: string | null) {
  const collection = COLLECTIONS.find((c) => c.table === table)!.name;
  const current = new Map(
    (db.prepare(`SELECT id, data, position FROM ${table} WHERE workspace_id = ?`).all(workspaceId) as {
      id: string;
      data: string;
      position: number;
    }[]).map((r) => [r.id, r]),
  );
  const history = db.prepare(
    "INSERT INTO entity_history (workspace_id, user_id, collection, entity_id, action, before, after) VALUES (?, ?, ?, ?, ?, ?, ?)",
  );
  const record = userId !== null; // a migração inicial não gera histórico de "criação"
  let changes = 0;
  next.forEach((item, position) => {
    const json = JSON.stringify(item);
    const existing = current.get(item.id);
    if (!existing) {
      db.prepare(`INSERT INTO ${table} (workspace_id, id, position, data, updated_by) VALUES (?, ?, ?, ?, ?)`).run(
        workspaceId,
        item.id,
        position,
        json,
        userId,
      );
      if (record) history.run(workspaceId, userId, collection, item.id, "create", null, json);
      changes++;
    } else {
      if (existing.data !== json) {
        db.prepare(
          `UPDATE ${table} SET data = ?, position = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now'), updated_by = ? WHERE workspace_id = ? AND id = ?`,
        ).run(json, position, userId, workspaceId, item.id);
        if (record) history.run(workspaceId, userId, collection, item.id, "update", existing.data, json);
        changes++;
      } else if (existing.position !== position)
        db.prepare(`UPDATE ${table} SET position = ? WHERE workspace_id = ? AND id = ?`).run(position, workspaceId, item.id);
      current.delete(item.id);
    }
  });
  for (const [id, old] of current) {
    db.prepare(`DELETE FROM ${table} WHERE workspace_id = ? AND id = ?`).run(workspaceId, id);
    if (record) history.run(workspaceId, userId, collection, id, "delete", old.data, null);
    changes++;
  }
  return changes;
}

function workspaceVersion(db: Database, workspaceId: string) {
  const row = db.prepare("SELECT version FROM workspaces WHERE id = ?").get(workspaceId) as { version: number } | undefined;
  if (!row) throw new StoreError("Espaço da agência indisponível.", 404);
  return row.version;
}

function readData(db: Database, workspaceId: string): Data {
  const data = emptyData() as unknown as Record<CollectionName, Rec[]> & { schemaVersion: 1 };
  for (const c of COLLECTIONS) data[c.name] = readCollection(db, workspaceId, c.table);
  return validateData(data);
}

function stripFields(items: Rec[], fields: string[] | undefined): Rec[] {
  if (!fields?.length) return items;
  return items.map((item) => {
    const copy = { ...item };
    for (const f of fields) delete copy[f];
    return copy;
  });
}

/** O que um cargo enxerga: módulos sem acesso vêm vazios e campos financeiros somem sem o Financeiro. */
export function memberProjection(doc: Data, permissions: Permissions): Data {
  const out = emptyData() as unknown as Record<CollectionName, Rec[]> & { schemaVersion: 1 };
  for (const c of COLLECTIONS) {
    if (permissions[c.module] === "none" || c.ownerOnly) continue;
    const hidden = permissions.financeiro === "none" ? FINANCIAL_FIELDS[c.name] : undefined;
    out[c.name] = stripFields(doc[c.name] as unknown as Rec[], hidden);
  }
  return out as unknown as Data;
}

/** Projeção do funcionário: só as próprias demandas ativas e os clientes delas (id, nome, serviço). */
export function employeeProjection(doc: Data, teamId: string): Data {
  const tasks: Task[] = doc.tasks
    .filter((t) => t.assigneeId === teamId && !t.archived)
    .map((t) =>
      strip({
        id: t.id,
        title: t.title,
        status: t.status,
        dueDate: t.dueDate,
        clientId: t.clientId,
        assigneeId: teamId,
        notes: t.notes,
        kind: t.kind,
        format: t.format,
        stage: t.stage,
        postDate: t.postDate,
        checklist: t.checklist,
        caption: t.caption,
        previewUrl: t.previewUrl,
        approvals: t.approvals,
      }),
    );
  const clientIds = new Set(tasks.map((t) => t.clientId).filter(Boolean));
  const clients = doc.clients
    .filter((c) => clientIds.has(c.id))
    .map((c) => strip({ id: c.id, name: c.name, service: c.service }));
  return { schemaVersion: 1, clients, tasks, entries: [], subscriptions: [], team: [], leads: [] };
}
function strip<T extends Record<string, unknown>>(value: T): T {
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined && v !== null)) as T;
}

export function getDocument(db: Database, user: SessionUser, workspaceId?: string) {
  const access = requireAccess(db, user, workspaceId);
  const ws = access.workspace_id;
  const doc = readData(db, ws);
  const version = workspaceVersion(db, ws);
  const base = { version, workspaceId: ws, role: legacyRole(access), permissions: access.permissions, roleName: access.roleName };
  if (access.role === "employee") {
    if (!access.team_member_id) throw new StoreError("Acesso de funcionário sem pessoa vinculada.", 403);
    return { ...base, data: employeeProjection(doc, access.team_member_id) };
  }
  return { ...base, data: access.role === "admin" ? doc : memberProjection(doc, access.permissions) };
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export function saveDocument(db: Database, user: SessionUser, workspaceId: string, input: unknown, expectedVersion: number) {
  const access = requireAccess(db, user, workspaceId);
  if (access.role === "employee" || !MODULES.some((m) => access.permissions[m] === "edit"))
    throw new StoreError("Seu acesso é de consulta. O dono pode liberar a edição no seu cargo.", 403);
  let incoming: Data;
  try {
    incoming = validateData(input); // validação no servidor: nada fora do formato é gravado
  } catch (e) {
    throw new StoreError(e instanceof Error ? e.message : "Dados inválidos.", 400);
  }
  return tx(db, () => {
    const version = workspaceVersion(db, workspaceId);
    if (version !== expectedVersion) throw new StoreError("Outra pessoa alterou os dados. Recarregue antes de salvar.", 409);
    const current = readData(db, workspaceId);
    const seen = access.role === "admin" ? current : memberProjection(current, access.permissions);
    const final = {} as Record<CollectionName, Rec[]>;
    for (const c of COLLECTIONS) {
      const level = access.permissions[c.module];
      const now = current[c.name] as unknown as Rec[];
      const sent = incoming[c.name] as unknown as Rec[];
      if (c.ownerOnly && access.role !== "admin") {
        final[c.name] = now; // só o dono: quem não é dono nunca viu e nunca altera
        continue;
      }
      if (c.name === "leads") assertUniqueLeadPhones(now, sent);
      if (level === "none") {
        final[c.name] = now; // nunca viu, nunca altera
        continue;
      }
      if (level === "view") {
        if (!same(sent, seen[c.name])) throw new StoreError(`Seu cargo não permite alterar ${MODULE_LABELS[c.module]}.`, 403);
        final[c.name] = now;
        continue;
      }
      const hidden = access.role !== "admin" && access.permissions.financeiro === "none" ? FINANCIAL_FIELDS[c.name] : undefined;
      if (!hidden) {
        final[c.name] = sent;
        continue;
      }
      // Campos financeiros escondidos: mantém o valor gravado; registro novo nasce sem eles.
      const byId = new Map(now.map((r) => [r.id, r]));
      final[c.name] = sent.map((item) => {
        const clean = { ...item };
        for (const f of hidden) delete clean[f];
        const old = byId.get(item.id);
        if (old) for (const f of hidden) if (old[f] !== undefined) clean[f] = old[f];
        return clean;
      });
    }
    let validated: Data;
    try {
      validated = validateData({ schemaVersion: 1, ...final });
    } catch (e) {
      throw new StoreError(e instanceof Error ? e.message : "Dados inválidos.", 400);
    }
    let changes = 0;
    for (const c of COLLECTIONS) changes += writeCollection(db, workspaceId, c.table, validated[c.name] as unknown as Rec[], user.id);
    if (!changes) return version;
    const next = version + 1;
    db.prepare("UPDATE workspaces SET version = ? WHERE id = ?").run(next, workspaceId);
    audit(db, workspaceId, user.id, "document_saved", { version: next, changes });
    return next;
  });
}

/** WhatsApp não se repete entre leads: confere só os leads novos ou com o número alterado. */
function assertUniqueLeadPhones(before: Rec[], sent: Rec[]) {
  const old = new Map(before.map((r) => [r.id, phoneKey(r.phone as string | undefined)]));
  const owner = new Map<string, Rec>();
  for (const r of sent) {
    const key = phoneKey(r.phone as string | undefined);
    if (key && old.get(r.id) === key && !owner.has(key)) owner.set(key, r);
  }
  for (const r of sent) {
    const key = phoneKey(r.phone as string | undefined);
    if (!key || old.get(r.id) === key) continue;
    const other = owner.get(key);
    if (other && other.id !== r.id) throw new StoreError(`O WhatsApp de "${String(r.company)}" já está cadastrado em "${String(other.company)}".`);
    owner.set(key, r);
  }
}

export type EmployeePatch = { status?: string; stage?: string; checklist?: { id: string; done: boolean } };

/** O funcionário atualiza só a própria demanda: andamento, etapa do conteúdo e itens do checklist. */
export function employeeUpdate(db: Database, user: SessionUser, workspaceId: string, taskId: string, patch: EmployeePatch, expectedVersion: number) {
  if (patch.status !== undefined && !["todo", "doing", "done"].includes(patch.status)) throw new StoreError("Status inválido.");
  if (patch.stage !== undefined && !STAGE_KEYS.includes(patch.stage)) throw new StoreError("Etapa inválida.");
  if (patch.status === undefined && patch.stage === undefined && !patch.checklist) throw new StoreError("Nada para alterar.");
  const access = requireAccess(db, user, workspaceId);
  if (access.role !== "employee" || !access.team_member_id) throw new StoreError("Acesso de funcionário necessário.", 403);
  return tx(db, () => {
    const version = workspaceVersion(db, workspaceId);
    if (version !== expectedVersion) throw new StoreError("A demanda mudou. Recarregue e tente de novo.", 409);
    const row = db.prepare("SELECT data FROM tasks WHERE workspace_id = ? AND id = ?").get(workspaceId, taskId) as
      | { data: string }
      | undefined;
    const task = row ? (JSON.parse(row.data) as Task) : undefined;
    if (!task || task.assigneeId !== access.team_member_id || task.archived) throw new StoreError("Demanda indisponível.", 404);
    const next: Task = { ...task };
    if (patch.stage !== undefined) {
      if (task.kind !== "content") throw new StoreError("Esta demanda não tem etapas.");
      next.stage = patch.stage as Stage;
      next.status = statusForStage(patch.stage as Stage);
    }
    if (patch.status !== undefined) next.status = patch.status as Task["status"];
    if (patch.checklist) {
      const items = task.checklist || [];
      if (!items.some((c) => c.id === patch.checklist!.id)) throw new StoreError("Item do checklist não encontrado.", 404);
      next.checklist = items.map((c) => (c.id === patch.checklist!.id ? { ...c, done: Boolean(patch.checklist!.done) } : c));
    }
    const before = row!.data;
    const after = JSON.stringify(next);
    if (before === after) return version;
    db.prepare(
      "UPDATE tasks SET data = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now'), updated_by = ? WHERE workspace_id = ? AND id = ?",
    ).run(after, user.id, workspaceId, taskId);
    db.prepare(
      "INSERT INTO entity_history (workspace_id, user_id, collection, entity_id, action, before, after) VALUES (?, ?, 'tasks', ?, 'update', ?, ?)",
    ).run(workspaceId, user.id, taskId, before, after);
    const nextVersion = version + 1;
    db.prepare("UPDATE workspaces SET version = ? WHERE id = ?").run(nextVersion, workspaceId);
    return nextVersion;
  });
}
export function employeeStatus(db: Database, user: SessionUser, workspaceId: string, taskId: string, status: string, expectedVersion: number) {
  return employeeUpdate(db, user, workspaceId, taskId, { status }, expectedVersion);
}

// ---------- cargos (só o dono) ----------
function requireOwner(db: Database, user: SessionUser, workspaceId: string) {
  const access = requireAccess(db, user, workspaceId);
  if (access.role !== "admin") throw new StoreError("Somente o dono pode gerenciar acessos e cargos.", 403);
  return access;
}

export type RoleInfo = { id: string; name: string; permissions: Permissions; builtIn: boolean; members: number };
export function listRoles(db: Database, user: SessionUser, workspaceId: string): RoleInfo[] {
  requireOwner(db, user, workspaceId);
  return (
    db
      .prepare(
        "SELECT r.id, r.name, r.permissions, r.built_in, (SELECT COUNT(*) FROM members m WHERE m.role_id = r.id) AS members FROM roles r WHERE r.workspace_id = ? ORDER BY r.built_in DESC, r.name",
      )
      .all(workspaceId) as { id: string; name: string; permissions: string; built_in: number; members: number }[]
  ).map((r) => ({ id: r.id, name: r.name, permissions: normalizePermissions(JSON.parse(r.permissions)), builtIn: !!r.built_in, members: r.members }));
}

export function saveRole(db: Database, user: SessionUser, workspaceId: string, input: { id?: string; name: string; permissions: unknown }) {
  requireOwner(db, user, workspaceId);
  const name = String(input.name || "").trim().slice(0, 60);
  if (!name) throw new StoreError("Dê um nome ao cargo.");
  const permissions = normalizePermissions(input.permissions);
  return tx(db, () => {
    const clash = db.prepare("SELECT id FROM roles WHERE workspace_id = ? AND name = ? COLLATE NOCASE").get(workspaceId, name) as
      | { id: string }
      | undefined;
    if (clash && clash.id !== input.id) throw new StoreError("Já existe um cargo com esse nome.", 409);
    if (input.id) {
      const found = db.prepare("SELECT built_in, permissions FROM roles WHERE id = ? AND workspace_id = ?").get(input.id, workspaceId) as
        | { built_in: number; permissions: string }
        | undefined;
      if (!found) throw new StoreError("Cargo não encontrado.", 404);
      if (found.built_in) throw new StoreError("Os cargos padrão não podem ser alterados. Crie um cargo novo.");
      db.prepare("UPDATE roles SET name = ?, permissions = ? WHERE id = ?").run(name, JSON.stringify(permissions), input.id);
      audit(db, workspaceId, user.id, "role_updated", { id: input.id, name, before: JSON.parse(found.permissions), after: permissions });
      return input.id;
    }
    const id = randomUUID();
    db.prepare("INSERT INTO roles (id, workspace_id, name, permissions) VALUES (?, ?, ?, ?)").run(id, workspaceId, name, JSON.stringify(permissions));
    audit(db, workspaceId, user.id, "role_created", { id, name, permissions });
    return id;
  });
}

export function deleteRole(db: Database, user: SessionUser, workspaceId: string, roleId: string) {
  requireOwner(db, user, workspaceId);
  tx(db, () => {
    const role = db.prepare("SELECT name, built_in FROM roles WHERE id = ? AND workspace_id = ?").get(roleId, workspaceId) as
      | { name: string; built_in: number }
      | undefined;
    if (!role) throw new StoreError("Cargo não encontrado.", 404);
    if (role.built_in) throw new StoreError("Os cargos padrão não podem ser excluídos.");
    if (db.prepare("SELECT 1 FROM members WHERE role_id = ?").get(roleId))
      throw new StoreError("Há pessoas com esse cargo. Troque o cargo delas antes de excluir.", 409);
    db.prepare("DELETE FROM roles WHERE id = ?").run(roleId);
    audit(db, workspaceId, user.id, "role_deleted", { id: roleId, name: role.name });
  });
}

// ---------- acessos da equipe (só o dono) ----------
export type MemberAccess = {
  user_id: string;
  email: string;
  kind: "employee" | "member";
  team_member_id: string | null;
  role_id: string | null;
  role_name: string;
};
export function listMembers(db: Database, user: SessionUser, workspaceId: string): MemberAccess[] {
  requireOwner(db, user, workspaceId);
  return (
    db
      .prepare(
        "SELECT m.user_id, u.email, m.role AS kind, m.team_member_id, m.role_id, COALESCE(r.name, CASE m.role WHEN 'employee' THEN 'Funcionário' ELSE 'Sem cargo' END) AS role_name FROM members m JOIN users u ON u.id = m.user_id LEFT JOIN roles r ON r.id = m.role_id WHERE m.workspace_id = ? AND m.role <> 'admin' ORDER BY u.email",
      )
      .all(workspaceId) as MemberAccess[]
  );
}
/** Compatibilidade: só os funcionários (versão anterior da tela). */
export function listEmployees(db: Database, user: SessionUser, workspaceId: string) {
  return listMembers(db, user, workspaceId).filter((m) => m.kind === "employee");
}

/** Libera acesso: funcionário (só as próprias demandas, exige pessoa da equipe) ou um cargo da agência. */
export function grantAccess(
  db: Database,
  user: SessionUser,
  workspaceId: string,
  input: { email: string; teamId?: string; roleId?: string },
) {
  requireOwner(db, user, workspaceId);
  const mail = checkEmail(input.email);
  return tx(db, () => {
    const target = db.prepare("SELECT id FROM users WHERE email = ?").get(mail) as { id: string } | undefined;
    if (!target) throw new StoreError("Essa pessoa ainda não criou a conta. Envie o link de cadastro da equipe.");
    if (target.id === user.id) throw new StoreError("O dono já tem acesso total.");
    const existing = membership(db, target.id, workspaceId);
    if (existing?.role === "admin") throw new StoreError("Esse e-mail é de um dono da agência.");
    const teamId = input.teamId || null;
    if (teamId) {
      const team = db.prepare("SELECT data FROM team_members WHERE workspace_id = ? AND id = ?").get(workspaceId, teamId) as
        | { data: string }
        | undefined;
      if (!team || (JSON.parse(team.data) as { archived?: boolean }).archived) throw new StoreError("Pessoa da equipe indisponível.");
    }
    if (input.roleId) {
      if (!db.prepare("SELECT 1 FROM roles WHERE id = ? AND workspace_id = ?").get(input.roleId, workspaceId))
        throw new StoreError("Cargo não encontrado.", 404);
      db.prepare(
        "INSERT INTO members (workspace_id, user_id, role, role_id, team_member_id) VALUES (?, ?, 'member', ?, ?) ON CONFLICT(workspace_id, user_id) DO UPDATE SET role = 'member', role_id = excluded.role_id, team_member_id = excluded.team_member_id",
      ).run(workspaceId, target.id, input.roleId, teamId);
      audit(db, workspaceId, user.id, "member_granted", { email: mail, roleId: input.roleId });
      return;
    }
    if (!teamId) throw new StoreError("Escolha a pessoa da equipe ou um cargo.");
    const taken = db
      .prepare("SELECT user_id FROM members WHERE workspace_id = ? AND role = 'employee' AND team_member_id = ? AND user_id <> ?")
      .get(workspaceId, teamId, target.id);
    if (taken) throw new StoreError("Essa pessoa da equipe já está vinculada a outra conta.");
    db.prepare(
      "INSERT INTO members (workspace_id, user_id, role, role_id, team_member_id) VALUES (?, ?, 'employee', NULL, ?) ON CONFLICT(workspace_id, user_id) DO UPDATE SET role = 'employee', role_id = NULL, team_member_id = excluded.team_member_id",
    ).run(workspaceId, target.id, teamId);
    audit(db, workspaceId, user.id, "employee_granted", { email: mail, teamId });
  });
}
/** Compatibilidade com a versão anterior. */
export function grantEmployee(db: Database, user: SessionUser, workspaceId: string, email: string, teamId: string) {
  return grantAccess(db, user, workspaceId, { email, teamId });
}

export function revokeEmployee(db: Database, user: SessionUser, workspaceId: string, memberId: string) {
  requireOwner(db, user, workspaceId);
  tx(db, () => {
    db.prepare("DELETE FROM members WHERE workspace_id = ? AND user_id = ? AND role <> 'admin'").run(workspaceId, memberId);
    db.prepare("DELETE FROM sessions WHERE user_id = ?").run(memberId);
    audit(db, workspaceId, user.id, "access_revoked", { userId: memberId });
  });
}

/** O dono define uma nova senha para alguém da equipe (não há e-mail de recuperação). */
export function resetEmployeePassword(db: Database, user: SessionUser, workspaceId: string, memberId: string, password: string) {
  requireOwner(db, user, workspaceId);
  checkPassword(password);
  const m = membership(db, memberId, workspaceId);
  if (!m || m.role === "admin") throw new StoreError("Pessoa não encontrada na equipe desta agência.", 404);
  tx(db, () => {
    db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(hashPassword(password), memberId);
    db.prepare("DELETE FROM sessions WHERE user_id = ?").run(memberId);
    audit(db, workspaceId, user.id, "member_password_reset", { userId: memberId });
  });
}

/** Qualquer pessoa troca a própria senha informando a atual. */
export function changeOwnPassword(db: Database, user: SessionUser, current: string, next: string) {
  checkPassword(next);
  const row = db.prepare("SELECT password_hash FROM users WHERE id = ?").get(user.id) as { password_hash: string } | undefined;
  if (!row || !verifyPassword(String(current || ""), row.password_hash)) throw new StoreError("Senha atual incorreta.", 401);
  tx(db, () => {
    db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(hashPassword(next), user.id);
    db.prepare("DELETE FROM sessions WHERE user_id = ?").run(user.id);
    audit(db, null, user.id, "password_changed");
  });
}

// ---------- histórico (só o dono) ----------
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
function labelOf(json: string | null) {
  if (!json) return "";
  const r = JSON.parse(json) as Record<string, unknown>;
  return String(r.name || r.title || r.id || "");
}
function changedFields(before: string | null, after: string | null) {
  if (!before || !after) return [];
  const a = JSON.parse(before) as Record<string, unknown>,
    b = JSON.parse(after) as Record<string, unknown>;
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k]));
}
export function listHistory(db: Database, user: SessionUser, workspaceId: string, limit = 50, entityId?: string): HistoryItem[] {
  requireOwner(db, user, workspaceId);
  const max = Math.min(Math.max(Number(limit) || 50, 1), 200);
  const rows = (
    entityId
      ? db
          .prepare(
            "SELECT h.*, COALESCE(u.email, 'cliente pelo link') AS email FROM entity_history h LEFT JOIN users u ON u.id = h.user_id WHERE h.workspace_id = ? AND h.entity_id = ? ORDER BY h.id DESC LIMIT ?",
          )
          .all(workspaceId, entityId, max)
      : db
          .prepare(
            "SELECT h.*, COALESCE(u.email, 'cliente pelo link') AS email FROM entity_history h LEFT JOIN users u ON u.id = h.user_id WHERE h.workspace_id = ? ORDER BY h.id DESC LIMIT ?",
          )
          .all(workspaceId, max)
  ) as { id: number; at: string; email: string; collection: string; entity_id: string; action: HistoryItem["action"]; before: string | null; after: string | null }[];
  return rows.map((r) => ({
    id: r.id,
    at: r.at,
    email: r.email,
    collection: r.collection,
    entityId: r.entity_id,
    action: r.action,
    label: labelOf(r.after) || labelOf(r.before),
    fields: changedFields(r.before, r.after),
  }));
}

// ---------- aprovação do cliente por link (sem login) ----------
const APPROVAL_DAYS = 30;
function loadTask(db: Database, workspaceId: string, taskId: string) {
  const row = db.prepare("SELECT data FROM tasks WHERE workspace_id = ? AND id = ?").get(workspaceId, taskId) as { data: string } | undefined;
  return row ? { raw: row.data, task: JSON.parse(row.data) as Task } : undefined;
}

/** Gera (ou reaproveita) o link de aprovação de um conteúdo. Quem edita Demandas pode gerar. */
export function createApprovalLink(db: Database, user: SessionUser, workspaceId: string, taskId: string, renew = false) {
  const access = requireAccess(db, user, workspaceId);
  if (access.role === "employee" || access.permissions.demandas !== "edit") throw new StoreError("Seu acesso não permite enviar para aprovação.", 403);
  return tx(db, () => {
    const found = loadTask(db, workspaceId, taskId);
    if (!found || found.task.archived || found.task.kind !== "content") throw new StoreError("Conteúdo não encontrado.", 404);
    const active = db
      .prepare("SELECT token, expires_at FROM approval_links WHERE workspace_id = ? AND task_id = ? AND revoked_at IS NULL AND expires_at > ? ORDER BY created_at DESC LIMIT 1")
      .get(workspaceId, taskId, now()) as { token: string; expires_at: string } | undefined;
    if (active && !renew) return { token: active.token, expires: active.expires_at };
    db.prepare("UPDATE approval_links SET revoked_at = ? WHERE workspace_id = ? AND task_id = ? AND revoked_at IS NULL").run(now(), workspaceId, taskId);
    const token = randomBytes(24).toString("base64url");
    const expires = new Date(Date.now() + APPROVAL_DAYS * 864e5).toISOString();
    db.prepare("INSERT INTO approval_links (token, workspace_id, task_id, created_by, expires_at) VALUES (?, ?, ?, ?, ?)").run(token, workspaceId, taskId, user.id, expires);
    audit(db, workspaceId, user.id, "approval_link_created", { taskId, renew });
    return { token, expires };
  });
}

function approvalTarget(db: Database, token: string) {
  if (typeof token !== "string" || token.length < 20 || token.length > 100) throw new StoreError("Link inválido.", 404);
  const link = db
    .prepare("SELECT workspace_id, task_id FROM approval_links WHERE token = ? AND revoked_at IS NULL AND expires_at > ?")
    .get(token, now()) as { workspace_id: string; task_id: string } | undefined;
  if (!link) throw new StoreError("Este link expirou ou foi substituído. Peça um novo para a agência.", 404);
  const found = loadTask(db, link.workspace_id, link.task_id);
  if (!found || found.task.archived || found.task.kind !== "content") throw new StoreError("Este conteúdo não está mais disponível.", 404);
  return { ...link, ...found };
}

/** O que o cliente vê: só o necessário para aprovar (nunca briefing interno, valores ou equipe). */
export function readApproval(db: Database, token: string) {
  const { workspace_id, task } = approvalTarget(db, token);
  const ws = db.prepare("SELECT name FROM workspaces WHERE id = ?").get(workspace_id) as { name: string } | undefined;
  const client = task.clientId
    ? (db.prepare("SELECT data FROM clients WHERE workspace_id = ? AND id = ?").get(workspace_id, task.clientId) as { data: string } | undefined)
    : undefined;
  return {
    agency: ws?.name || "Agência",
    client: client ? (JSON.parse(client.data) as { name: string }).name : "",
    title: task.title,
    format: task.format || "Conteúdo",
    postDate: task.postDate || null,
    caption: task.caption || "",
    previewUrl: task.previewUrl || "",
    stage: task.stage || "ideia",
    approvals: (task.approvals || []).map((a) => ({ at: a.at, decision: a.decision, name: a.name, comment: a.comment || "" })),
  };
}

/** Cliente aprova ou pede ajuste. Aprovado vai para Agendado; ajuste volta para Edição. Fica no histórico. */
export function decideApproval(db: Database, token: string, input: { decision: string; name: string; comment?: string }) {
  const decision: Approval["decision"] | null = input.decision === "approved" ? "approved" : input.decision === "changes" ? "changes" : null;
  if (!decision) throw new StoreError("Escolha aprovar ou pedir ajuste.");
  const name = String(input.name || "").trim().slice(0, 80);
  const comment = String(input.comment || "").trim().slice(0, 2000);
  if (!name) throw new StoreError("Informe seu nome.");
  if (decision === "changes" && !comment) throw new StoreError("Conte o que precisa ajustar.");
  return tx(db, () => {
    const { workspace_id, task_id, task, raw } = approvalTarget(db, token);
    const entry: Approval = { id: randomUUID(), at: now(), decision, name, ...(comment ? { comment } : {}) };
    const approvals: Approval[] = [...(task.approvals || []), entry].slice(-200);
    const order = ["ideia", "roteiro", "gravacao", "edicao", "aprovacao", "agendado", "postado"];
    let stage = task.stage || "ideia";
    if (decision === "approved" && order.indexOf(stage) < order.indexOf("agendado")) stage = "agendado";
    if (decision === "changes" && stage !== "postado") stage = "edicao";
    const next: Task = { ...task, approvals, stage: stage as Stage, status: statusForStage(stage as Stage) };
    const after = JSON.stringify(next);
    db.prepare("UPDATE tasks SET data = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now'), updated_by = NULL WHERE workspace_id = ? AND id = ?").run(after, workspace_id, task_id);
    db.prepare("INSERT INTO entity_history (workspace_id, user_id, collection, entity_id, action, before, after) VALUES (?, NULL, 'tasks', ?, 'update', ?, ?)").run(workspace_id, task_id, raw, after);
    db.prepare("UPDATE workspaces SET version = version + 1 WHERE id = ?").run(workspace_id);
    audit(db, workspace_id, null, "client_" + decision, { taskId: task_id, name });
    return { stage };
  });
}

// ---------- convites da equipe ----------
// O dono gera um link para uma pessoa da equipe (funcionário) ou para um cargo. Quem abre o link
// cria a própria senha e já entra com o acesso certo: um passo só de cada lado.
const INVITE_DAYS = 7;
export type InviteInfo = { token: string; team_member_id: string | null; role_id: string | null; expires_at: string };

function inviteTargetCheck(db: Database, workspaceId: string, teamId: string | null, roleId: string | null) {
  if (teamId) {
    const team = db.prepare("SELECT data FROM team_members WHERE workspace_id = ? AND id = ?").get(workspaceId, teamId) as { data: string } | undefined;
    if (!team || (JSON.parse(team.data) as { archived?: boolean }).archived) throw new StoreError("Pessoa da equipe indisponível.");
  }
  if (roleId && !db.prepare("SELECT 1 FROM roles WHERE id = ? AND workspace_id = ?").get(roleId, workspaceId))
    throw new StoreError("Cargo não encontrado.", 404);
}

/** Gera o convite (substitui um convite aberto para a mesma pessoa/cargo). Só o dono. */
export function createInvite(db: Database, user: SessionUser, workspaceId: string, input: { teamId?: string; roleId?: string; newEmployee?: boolean }) {
  requireOwner(db, user, workspaceId);
  const teamId = input.teamId || null, roleId = input.roleId || null;
  // Sem pessoa e sem cargo = convite aberto de funcionário: quem aceitar informa o nome e entra na equipe.
  if (!teamId && !roleId && !input.newEmployee) throw new StoreError("Escolha a pessoa da equipe ou um cargo.");
  return tx(db, () => {
    inviteTargetCheck(db, workspaceId, teamId, roleId);
    if (teamId && !roleId) {
      const taken = db.prepare("SELECT 1 FROM members WHERE workspace_id = ? AND role = 'employee' AND team_member_id = ?").get(workspaceId, teamId);
      if (taken) throw new StoreError("Essa pessoa já tem acesso. Para trocar, remova o acesso atual primeiro.");
    }
    if (teamId || roleId)
      db.prepare(
        "UPDATE invites SET revoked_at = ? WHERE workspace_id = ? AND used_at IS NULL AND revoked_at IS NULL AND COALESCE(team_member_id, '') = ? AND COALESCE(role_id, '') = ?",
      ).run(now(), workspaceId, teamId || "", roleId || "");
    const token = randomBytes(24).toString("base64url");
    const expires = new Date(Date.now() + INVITE_DAYS * 864e5).toISOString();
    db.prepare("INSERT INTO invites (token, workspace_id, team_member_id, role_id, created_by, expires_at) VALUES (?, ?, ?, ?, ?, ?)").run(token, workspaceId, teamId, roleId, user.id, expires);
    audit(db, workspaceId, user.id, "invite_created", { teamId, roleId });
    return { token, expires };
  });
}

/** Convites ainda válidos. Só o dono. */
export function listInvites(db: Database, user: SessionUser, workspaceId: string): InviteInfo[] {
  requireOwner(db, user, workspaceId);
  return db
    .prepare("SELECT token, team_member_id, role_id, expires_at FROM invites WHERE workspace_id = ? AND used_at IS NULL AND revoked_at IS NULL AND expires_at > ? ORDER BY created_at DESC")
    .all(workspaceId, now()) as InviteInfo[];
}

export function revokeInvite(db: Database, user: SessionUser, workspaceId: string, token: string) {
  requireOwner(db, user, workspaceId);
  db.prepare("UPDATE invites SET revoked_at = ? WHERE workspace_id = ? AND token = ? AND used_at IS NULL AND revoked_at IS NULL").run(now(), workspaceId, String(token || ""));
  audit(db, workspaceId, user.id, "invite_revoked");
}

function openInvite(db: Database, token: string) {
  if (typeof token !== "string" || token.length < 20 || token.length > 100) throw new StoreError("Convite inválido.", 404);
  const invite = db
    .prepare("SELECT token, workspace_id, team_member_id, role_id FROM invites WHERE token = ? AND used_at IS NULL AND revoked_at IS NULL AND expires_at > ?")
    .get(token, now()) as { token: string; workspace_id: string; team_member_id: string | null; role_id: string | null } | undefined;
  if (!invite) throw new StoreError("Este convite expirou ou já foi usado. Peça um novo ao dono da agência.", 404);
  return invite;
}

/** O que a pessoa convidada vê antes de criar a senha: só o nome da agência, o dela e o tipo de acesso. */
export function readInvite(db: Database, token: string) {
  const invite = openInvite(db, token);
  const ws = db.prepare("SELECT name FROM workspaces WHERE id = ?").get(invite.workspace_id) as { name: string } | undefined;
  const team = invite.team_member_id
    ? (db.prepare("SELECT data FROM team_members WHERE workspace_id = ? AND id = ?").get(invite.workspace_id, invite.team_member_id) as { data: string } | undefined)
    : undefined;
  const role = invite.role_id ? (db.prepare("SELECT name FROM roles WHERE id = ?").get(invite.role_id) as { name: string } | undefined) : undefined;
  return {
    agency: ws?.name || "Agência",
    name: team ? (JSON.parse(team.data) as { name: string }).name : "",
    access: role ? role.name : "Equipe",
    kind: invite.role_id ? ("member" as const) : ("employee" as const),
    /** Convite aberto: a pessoa informa o próprio nome e o cadastro dela na equipe é criado ao aceitar. */
    askName: !invite.team_member_id && !invite.role_id,
  };
}

/**
 * Aceita o convite: cria a conta (ou usa a que já existe) e libera o acesso do convite.
 * Conta que já existe e tem acesso a alguma agência precisa da senha atual; conta solta
 * (criada pelo cadastro antigo e nunca liberada) recebe a senha nova — o convite do dono é a autorização.
 */
export function acceptInvite(db: Database, token: string, email: string, password: string, name = "") {
  const mail = checkEmail(email);
  checkPassword(password);
  return tx(db, () => {
    const invite = openInvite(db, token);
    const generic = !invite.team_member_id && !invite.role_id;
    const personName = String(name || "").trim().replace(/\s+/g, " ").slice(0, 80);
    if (generic && personName.length < 2) throw new StoreError("Informe seu nome.");
    inviteTargetCheck(db, invite.workspace_id, invite.team_member_id, invite.role_id);
    const existing = db.prepare("SELECT id, password_hash FROM users WHERE email = ?").get(mail) as { id: string; password_hash: string } | undefined;
    let userId: string;
    if (existing) {
      const linked = db.prepare("SELECT COUNT(*) AS n FROM members WHERE user_id = ?").get(existing.id) as { n: number };
      if (membership(db, existing.id, invite.workspace_id)?.role === "admin") throw new StoreError("Esse e-mail é do dono da agência. Use outro e-mail.");
      if (linked.n > 0) {
        if (!verifyPassword(password, existing.password_hash)) throw new StoreError("Este e-mail já tem conta. Digite a senha dessa conta para aceitar o convite.", 401);
      } else {
        db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(hashPassword(password), existing.id);
        db.prepare("DELETE FROM sessions WHERE user_id = ?").run(existing.id);
      }
      userId = existing.id;
    } else {
      userId = randomUUID();
      db.prepare("INSERT INTO users (id, email, password_hash) VALUES (?, ?, ?)").run(userId, mail, hashPassword(password));
      audit(db, null, userId, "user_created", { email: mail, owner: false, invite: true });
    }
    if (invite.role_id) {
      db.prepare(
        "INSERT INTO members (workspace_id, user_id, role, role_id, team_member_id) VALUES (?, ?, 'member', ?, ?) ON CONFLICT(workspace_id, user_id) DO UPDATE SET role = 'member', role_id = excluded.role_id, team_member_id = excluded.team_member_id",
      ).run(invite.workspace_id, userId, invite.role_id, invite.team_member_id);
    } else {
      if (generic) {
        if (membership(db, userId, invite.workspace_id)) throw new StoreError("Este e-mail já tem acesso a esta agência. Use Entrar.");
        // Cria a pessoa na equipe (fim da lista), com histórico, e avança a versão para as telas abertas recarregarem.
        const teamId = randomUUID();
        const data = JSON.stringify({ id: teamId, name: personName, type: "Funcionário", email: mail, startDate: now().slice(0, 10) });
        const last = db.prepare("SELECT COALESCE(MAX(position), -1) AS p FROM team_members WHERE workspace_id = ?").get(invite.workspace_id) as { p: number };
        db.prepare("INSERT INTO team_members (workspace_id, id, position, data, updated_by) VALUES (?, ?, ?, ?, ?)").run(invite.workspace_id, teamId, last.p + 1, data, userId);
        db.prepare("INSERT INTO entity_history (workspace_id, user_id, collection, entity_id, action, before, after) VALUES (?, ?, 'team', ?, 'create', NULL, ?)").run(invite.workspace_id, userId, teamId, data);
        db.prepare("UPDATE workspaces SET version = version + 1 WHERE id = ?").run(invite.workspace_id);
        invite.team_member_id = teamId;
      }
      const taken = db
        .prepare("SELECT 1 FROM members WHERE workspace_id = ? AND role = 'employee' AND team_member_id = ? AND user_id <> ?")
        .get(invite.workspace_id, invite.team_member_id, userId);
      if (taken) throw new StoreError("Essa pessoa da equipe já está vinculada a outra conta. Peça um novo convite ao dono.");
      db.prepare(
        "INSERT INTO members (workspace_id, user_id, role, role_id, team_member_id) VALUES (?, ?, 'employee', NULL, ?) ON CONFLICT(workspace_id, user_id) DO UPDATE SET role = 'employee', role_id = NULL, team_member_id = excluded.team_member_id",
      ).run(invite.workspace_id, userId, invite.team_member_id);
    }
    db.prepare("UPDATE invites SET used_at = ?, used_by = ? WHERE token = ?").run(now(), userId, invite.token);
    audit(db, invite.workspace_id, userId, "invite_accepted", { teamId: invite.team_member_id, roleId: invite.role_id });
    return { id: userId, email: mail, kind: invite.role_id ? ("member" as const) : ("employee" as const) };
  });
}

// ---------- Prospecção: mensagens padrão e IA (só o dono) ----------
const TEMPLATE_KEYS = ["abertura", "retorno1", "retorno2", "portfolio", "reuniao", "proposta"] as const;
export const AI_MODELS = ["claude-haiku-5-5", "claude-sonnet-5-5", "claude-opus-5-5"] as const;
function setting(db: Database, workspaceId: string, key: string) {
  return (db.prepare("SELECT value FROM settings WHERE workspace_id = ? AND key = ?").get(workspaceId, key) as { value: string } | undefined)?.value;
}
function putSetting(db: Database, workspaceId: string, key: string, value: string | null) {
  if (value === null) db.prepare("DELETE FROM settings WHERE workspace_id = ? AND key = ?").run(workspaceId, key);
  else
    db.prepare(
      "INSERT INTO settings (workspace_id, key, value) VALUES (?, ?, ?) ON CONFLICT(workspace_id, key) DO UPDATE SET value = excluded.value, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')",
    ).run(workspaceId, key, value);
}
/** O que a tela recebe: textos, contexto da agência e se a IA está ligada. A chave nunca sai do servidor. */
export function getProspectingSettings(db: Database, user: SessionUser, workspaceId: string) {
  requireOwner(db, user, workspaceId);
  let templates: Record<string, string> = {};
  try {
    templates = JSON.parse(setting(db, workspaceId, "prospecting.templates") || "{}");
  } catch {}
  let openings: { id: string; title: string; text: string }[] = [];
  try {
    openings = JSON.parse(setting(db, workspaceId, "prospecting.openings") || "[]");
  } catch {}
  const key = setting(db, workspaceId, "ai.key") || "";
  return {
    templates,
    openings,
    about: setting(db, workspaceId, "prospecting.about") || DEFAULT_ABOUT,
    aiConfigured: Boolean(key),
    aiKeyEnd: key ? key.slice(-4) : "",
    aiModel: setting(db, workspaceId, "ai.model") || AI_MODELS[0],
  };
}
export function saveProspectingSettings(
  db: Database,
  user: SessionUser,
  workspaceId: string,
  input: { templates?: unknown; openings?: unknown; about?: unknown; aiKey?: unknown; aiModel?: unknown },
) {
  requireOwner(db, user, workspaceId);
  return tx(db, () => {
    if (input.templates !== undefined) {
      if (!input.templates || typeof input.templates !== "object" || Array.isArray(input.templates)) throw new StoreError("Mensagens inválidas.");
      const clean: Record<string, string> = {};
      for (const k of TEMPLATE_KEYS) {
        const v = (input.templates as Record<string, unknown>)[k];
        if (v === undefined || v === "") continue;
        if (typeof v !== "string" || v.length > 2000) throw new StoreError("Mensagem longa demais (máximo 2.000 caracteres).");
        clean[k] = v;
      }
      putSetting(db, workspaceId, "prospecting.templates", JSON.stringify(clean));
    }
    if (input.openings !== undefined) {
      if (!Array.isArray(input.openings) || input.openings.length > 30) throw new StoreError("Biblioteca de aberturas inválida (máximo 30).");
      const seen = new Set<string>();
      const clean = input.openings.map((o: unknown) => {
        const r = (o || {}) as Record<string, unknown>;
        const id = String(r.id || ""), title = String(r.title || "").trim(), text = String(r.text || "").trim();
        if (!/^[A-Za-z0-9_-]{1,64}$/.test(id) || seen.has(id)) throw new StoreError("Abertura inválida.");
        if (!title || title.length > 80) throw new StoreError("Dê um título para cada abertura (até 80 caracteres).");
        if (!text || text.length > 2000) throw new StoreError('A abertura "' + title + '" está vazia ou longa demais (máximo 2.000 caracteres).');
        seen.add(id);
        return { id, title, text };
      });
      putSetting(db, workspaceId, "prospecting.openings", clean.length ? JSON.stringify(clean) : null);
    }
    if (input.about !== undefined) {
      if (typeof input.about !== "string" || input.about.length > 3000) throw new StoreError("Texto sobre a agência longo demais (máximo 3.000 caracteres).");
      putSetting(db, workspaceId, "prospecting.about", input.about.trim() || null);
    }
    if (input.aiModel !== undefined) {
      if (!AI_MODELS.includes(String(input.aiModel) as (typeof AI_MODELS)[number])) throw new StoreError("Modelo de IA inválido.");
      putSetting(db, workspaceId, "ai.model", String(input.aiModel));
    }
    if (input.aiKey !== undefined) {
      const key = String(input.aiKey).trim();
      if (key && (!/^sk-ant-[A-Za-z0-9_-]{20,300}$/.test(key))) throw new StoreError("Chave inválida. A chave da Anthropic começa com sk-ant-.");
      putSetting(db, workspaceId, "ai.key", key || null);
      audit(db, workspaceId, user.id, key ? "ai_key_saved" : "ai_key_removed");
    }
    return getProspectingSettings(db, user, workspaceId);
  });
}
/** Chave e contexto para a chamada da IA. Só o dono; nunca devolvido ao navegador. */
export function aiCredentials(db: Database, user: SessionUser, workspaceId: string) {
  requireOwner(db, user, workspaceId);
  const key = setting(db, workspaceId, "ai.key");
  if (!key) throw new StoreError("A IA ainda não foi ligada. Cole a chave em Prospecção → Mensagens e IA.", 409);
  const ws = db.prepare("SELECT name FROM workspaces WHERE id = ?").get(workspaceId) as { name: string } | undefined;
  return { key, model: setting(db, workspaceId, "ai.model") || AI_MODELS[0], about: setting(db, workspaceId, "prospecting.about") || DEFAULT_ABOUT, agency: ws?.name || "Agência" };
}
