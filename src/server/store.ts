// Banco próprio da gestão (SQLite embutido no Node, sem dependências externas).
// Substitui o Supabase: contas, sessões, papéis, documento da agência e auditoria.
// Toda permissão é decidida aqui, no servidor — a tela só exibe.
import { randomBytes, randomUUID, scryptSync, timingSafeEqual, createHash } from "node:crypto";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { emptyData, validateData, type Data, type Task } from "../lib/model";

type SqliteModule = typeof import("node:sqlite");
type Database = InstanceType<SqliteModule["DatabaseSync"]>;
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

const SESSION_DAYS = 30;
const EMPTY_DOC = JSON.stringify(emptyData());

function sqlite(): SqliteModule {
  // getBuiltinModule evita que o empacotador do Next tente resolver "node:sqlite".
  const loader = process as unknown as { getBuiltinModule(id: string): unknown };
  return loader.getBuiltinModule("node:sqlite") as SqliteModule;
}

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
    CREATE TABLE IF NOT EXISTS members (
      workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      role TEXT NOT NULL CHECK (role IN ('admin','editor','viewer','employee')),
      team_member_id TEXT,
      PRIMARY KEY (workspace_id, user_id)
    );
    CREATE UNIQUE INDEX IF NOT EXISTS members_employee_team
      ON members(workspace_id, team_member_id) WHERE role = 'employee';
    CREATE INDEX IF NOT EXISTS members_user ON members(user_id);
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
  `);
  return db;
}

function tx<T>(db: Database, run: () => T): T {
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
      db.prepare("INSERT INTO workspaces (id, name) VALUES (?, ?)").run(workspace, "Alta Captura");
      db.prepare("INSERT INTO members (workspace_id, user_id, role) VALUES (?, ?, 'admin')").run(workspace, id);
      db.prepare("INSERT INTO documents (workspace_id, data) VALUES (?, ?)").run(workspace, EMPTY_DOC);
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
  db.prepare("DELETE FROM sessions WHERE expires_at < ?").run(new Date().toISOString());
  db.prepare("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)").run(sha(token), userId, expires);
  return { token, expires };
}

export function sessionUser(db: Database, token: string | undefined): SessionUser | null {
  if (!token) return null;
  const row = db
    .prepare(
      "SELECT u.id, u.email FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?",
    )
    .get(sha(token), new Date().toISOString()) as SessionUser | undefined;
  return row || null;
}

export function logout(db: Database, token: string | undefined) {
  if (token) db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(sha(token));
}

function sha(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

// ---------- acesso à agência ----------
type Membership = { workspace_id: string; role: Role; team_member_id: string | null };
export function membership(db: Database, userId: string, workspaceId?: string): Membership | null {
  const row = (
    workspaceId
      ? db.prepare("SELECT workspace_id, role, team_member_id FROM members WHERE user_id = ? AND workspace_id = ?").get(userId, workspaceId)
      : db.prepare("SELECT workspace_id, role, team_member_id FROM members WHERE user_id = ? ORDER BY workspace_id LIMIT 1").get(userId)
  ) as Membership | undefined;
  return row || null;
}
function requireMember(db: Database, user: SessionUser, workspaceId?: string) {
  const m = membership(db, user.id, workspaceId);
  if (!m)
    throw new StoreError(
      "Seu acesso ainda não foi liberado. Peça ao dono para vincular seu e-mail a uma pessoa da equipe.",
      403,
    );
  return m;
}
function readDoc(db: Database, workspaceId: string) {
  const row = db.prepare("SELECT data, version FROM documents WHERE workspace_id = ?").get(workspaceId) as
    | { data: string; version: number }
    | undefined;
  if (!row) throw new StoreError("Espaço da agência indisponível.", 404);
  return { data: validateData(JSON.parse(row.data)), version: row.version };
}

/** Projeção do funcionário: só as próprias demandas ativas e os clientes delas (id, nome, serviço). */
export function employeeProjection(doc: Data, teamId: string): Data {
  const tasks: Task[] = doc.tasks
    .filter((t) => t.assigneeId === teamId && !t.archived)
    .map((t) => strip({ id: t.id, title: t.title, status: t.status, dueDate: t.dueDate, clientId: t.clientId, assigneeId: teamId, notes: t.notes }));
  const clientIds = new Set(tasks.map((t) => t.clientId).filter(Boolean));
  const clients = doc.clients
    .filter((c) => clientIds.has(c.id))
    .map((c) => strip({ id: c.id, name: c.name, service: c.service }));
  return { schemaVersion: 1, clients, tasks, entries: [], subscriptions: [], team: [] };
}
function strip<T extends Record<string, unknown>>(value: T): T {
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined && v !== null)) as T;
}

export function getDocument(db: Database, user: SessionUser, workspaceId?: string) {
  const m = requireMember(db, user, workspaceId);
  const doc = readDoc(db, m.workspace_id);
  if (m.role === "employee") {
    if (!m.team_member_id) throw new StoreError("Acesso de funcionário sem pessoa vinculada.", 403);
    return { data: employeeProjection(doc.data, m.team_member_id), version: doc.version, workspaceId: m.workspace_id, role: m.role };
  }
  return { data: doc.data, version: doc.version, workspaceId: m.workspace_id, role: m.role };
}

export function saveDocument(db: Database, user: SessionUser, workspaceId: string, input: unknown, expectedVersion: number) {
  const m = requireMember(db, user, workspaceId);
  if (m.role !== "admin" && m.role !== "editor")
    throw new StoreError("Seu acesso é de consulta. Um administrador pode liberar a edição.", 403);
  let data: Data;
  try {
    data = validateData(input); // validação no servidor: nada fora do formato é gravado
  } catch (e) {
    throw new StoreError(e instanceof Error ? e.message : "Dados inválidos.", 400);
  }
  return tx(db, () => {
    const current = db.prepare("SELECT version FROM documents WHERE workspace_id = ?").get(workspaceId) as { version: number } | undefined;
    if (!current) throw new StoreError("Espaço da agência indisponível.", 404);
    if (current.version !== expectedVersion)
      throw new StoreError("Outra pessoa alterou os dados. Recarregue antes de salvar.", 409);
    const next = current.version + 1;
    db.prepare("UPDATE documents SET data = ?, version = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now'), updated_by = ? WHERE workspace_id = ?").run(
      JSON.stringify(data),
      next,
      user.id,
      workspaceId,
    );
    audit(db, workspaceId, user.id, "document_saved", { version: next });
    return next;
  });
}

export function employeeStatus(db: Database, user: SessionUser, workspaceId: string, taskId: string, status: string, expectedVersion: number) {
  if (!["todo", "doing", "done"].includes(status)) throw new StoreError("Status inválido.");
  const m = requireMember(db, user, workspaceId);
  if (m.role !== "employee" || !m.team_member_id) throw new StoreError("Acesso de funcionário necessário.", 403);
  return tx(db, () => {
    const doc = readDoc(db, workspaceId);
    if (doc.version !== expectedVersion)
      throw new StoreError("A demanda mudou. Recarregue e tente de novo.", 409);
    const task = doc.data.tasks.find((t) => t.id === taskId && t.assigneeId === m.team_member_id && !t.archived);
    if (!task) throw new StoreError("Demanda indisponível.", 404);
    const before = task.status;
    task.status = status as Task["status"];
    const next = doc.version + 1;
    db.prepare("UPDATE documents SET data = ?, version = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now'), updated_by = ? WHERE workspace_id = ?").run(
      JSON.stringify(doc.data),
      next,
      user.id,
      workspaceId,
    );
    audit(db, workspaceId, user.id, "task_status", { taskId, before, after: status });
    return next;
  });
}

// ---------- acessos da equipe (só o dono) ----------
function requireOwner(db: Database, user: SessionUser, workspaceId: string) {
  const m = requireMember(db, user, workspaceId);
  if (m.role !== "admin") throw new StoreError("Somente o dono pode gerenciar acessos.", 403);
  return m;
}

export function listEmployees(db: Database, user: SessionUser, workspaceId: string) {
  requireOwner(db, user, workspaceId);
  return db
    .prepare(
      "SELECT m.user_id, m.team_member_id, u.email FROM members m JOIN users u ON u.id = m.user_id WHERE m.workspace_id = ? AND m.role = 'employee' ORDER BY u.email",
    )
    .all(workspaceId) as { user_id: string; team_member_id: string; email: string }[];
}

export function grantEmployee(db: Database, user: SessionUser, workspaceId: string, email: string, teamId: string) {
  requireOwner(db, user, workspaceId);
  const mail = checkEmail(email);
  return tx(db, () => {
    const doc = readDoc(db, workspaceId);
    if (!doc.data.team.some((p) => p.id === teamId && !p.archived))
      throw new StoreError("Pessoa da equipe indisponível.");
    const target = db.prepare("SELECT id FROM users WHERE email = ?").get(mail) as { id: string } | undefined;
    if (!target) throw new StoreError("Essa pessoa ainda não criou a conta. Envie o link de cadastro da equipe.");
    if (target.id === user.id) throw new StoreError("O dono não pode virar funcionário.");
    const existing = membership(db, target.id, workspaceId);
    if (existing && existing.role !== "employee") throw new StoreError("Esse e-mail já tem acesso de gestão.");
    const taken = db
      .prepare("SELECT user_id FROM members WHERE workspace_id = ? AND role = 'employee' AND team_member_id = ? AND user_id <> ?")
      .get(workspaceId, teamId, target.id);
    if (taken) throw new StoreError("Essa pessoa da equipe já está vinculada a outra conta.");
    db.prepare(
      "INSERT INTO members (workspace_id, user_id, role, team_member_id) VALUES (?, ?, 'employee', ?) ON CONFLICT(workspace_id, user_id) DO UPDATE SET team_member_id = excluded.team_member_id",
    ).run(workspaceId, target.id, teamId);
    audit(db, workspaceId, user.id, "employee_granted", { email: mail, teamId });
  });
}

export function revokeEmployee(db: Database, user: SessionUser, workspaceId: string, employeeId: string) {
  requireOwner(db, user, workspaceId);
  tx(db, () => {
    db.prepare("DELETE FROM members WHERE workspace_id = ? AND user_id = ? AND role = 'employee'").run(workspaceId, employeeId);
    db.prepare("DELETE FROM sessions WHERE user_id = ?").run(employeeId);
    audit(db, workspaceId, user.id, "employee_revoked", { userId: employeeId });
  });
}

/** O dono define uma nova senha para um funcionário da agência (não há e-mail de recuperação). */
export function resetEmployeePassword(db: Database, user: SessionUser, workspaceId: string, employeeId: string, password: string) {
  requireOwner(db, user, workspaceId);
  checkPassword(password);
  const m = membership(db, employeeId, workspaceId);
  if (!m || m.role !== "employee") throw new StoreError("Funcionário não encontrado nesta agência.", 404);
  tx(db, () => {
    db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(hashPassword(password), employeeId);
    db.prepare("DELETE FROM sessions WHERE user_id = ?").run(employeeId);
    audit(db, workspaceId, user.id, "employee_password_reset", { userId: employeeId });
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
