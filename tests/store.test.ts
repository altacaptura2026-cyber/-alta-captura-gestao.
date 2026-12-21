import { test } from "node:test";
import assert from "node:assert/strict";
import { emptyData } from "../src/lib/model";
import {
  changeOwnPassword,
  employeeStatus,
  employeeUpdate,
  createApprovalLink,
  readApproval,
  decideApproval,
  getDocument,
  grantAccess,
  listHistory,
  listRoles,
  saveRole,
  deleteRole,
  grantEmployee,
  listEmployees,
  login,
  openDatabase,
  resetEmployeePassword,
  revokeEmployee,
  saveDocument,
  sessionUser,
  setupRequired,
  signUp,
  StoreError,
} from "../src/server/store";

function setup() {
  const db = openDatabase(":memory:");
  const owner = signUp(db, "Dono@Alta.com", "senha-forte-1");
  const doc = getDocument(db, owner);
  const data = emptyData();
  data.team.push({ id: "t1", name: "Nicolas" }, { id: "t2", name: "Arthur" });
  data.clients.push({ id: "c1", name: "Pet Company", service: "Social", email: "x@y.com", monthlyFee: 150000 });
  data.clients.push({ id: "c2", name: "Outro", service: "Site" });
  data.tasks.push(
    { id: "k1", title: "Editar reels", status: "todo", assigneeId: "t1", clientId: "c1", notes: "usar trilha" },
    { id: "k2", title: "Captação", status: "todo", assigneeId: "t2", clientId: "c2" },
    { id: "k3", title: "Arquivada", status: "todo", assigneeId: "t1", archived: true },
  );
  data.entries.push({ id: "e1", title: "Mensalidade", type: "income", amount: 150000, dueDate: "2026-12-10" });
  const version = saveDocument(db, owner, doc.workspaceId, data, doc.version);
  return { db, owner, ws: doc.workspaceId, version };
}
const code = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return e instanceof StoreError ? e.status : -1;
  }
  return 0;
};

test("primeira conta vira dono e cria a agência; as próximas não", () => {
  const db = openDatabase(":memory:");
  assert.equal(setupRequired(db), true);
  const owner = signUp(db, "dono@alta.com", "senha-forte-1");
  assert.equal(owner.owner, true);
  assert.equal(setupRequired(db), false);
  const other = signUp(db, "func@alta.com", "senha-forte-2");
  assert.equal(other.owner, false);
  assert.equal(getDocument(db, owner).role, "admin");
  assert.equal(code(() => getDocument(db, other)), 403);
  assert.equal(code(() => signUp(db, "FUNC@alta.com", "outra-senha-3")), 409);
});

test("login com senha certa cria sessão; errada é recusada", () => {
  const { db } = setup();
  const s = login(db, "dono@alta.com", "senha-forte-1");
  assert.equal(sessionUser(db, s.token)?.email, "dono@alta.com");
  assert.equal(code(() => login(db, "dono@alta.com", "errada-errada")), 401);
  assert.equal(code(() => login(db, "ninguem@alta.com", "senha-forte-1")), 401);
  assert.equal(sessionUser(db, "token-falso"), null);
});

test("dono salva com controle de versão e validação no servidor", () => {
  const { db, owner, ws, version } = setup();
  assert.equal(code(() => saveDocument(db, owner, ws, emptyData(), version - 1)), 409);
  assert.equal(code(() => saveDocument(db, owner, ws, { schemaVersion: 2 }, version)), 400);
  assert.equal(code(() => saveDocument(db, owner, ws, { ...emptyData(), clients: "x" }, version)), 400);
  const changed = getDocument(db, owner).data;
  changed.clients[1].service = "Site + Tráfego";
  assert.equal(saveDocument(db, owner, ws, changed, version), version + 1);
});

test("funcionário vê só as próprias demandas e clientes sem dados sensíveis", () => {
  const { db, owner, ws } = setup();
  const func = signUp(db, "nicolas@alta.com", "senha-forte-2");
  grantEmployee(db, owner, ws, "nicolas@alta.com", "t1");
  const view = getDocument(db, func);
  assert.equal(view.role, "employee");
  assert.deepEqual(view.data.tasks.map((t) => t.id), ["k1"]);
  assert.deepEqual(view.data.clients, [{ id: "c1", name: "Pet Company", service: "Social" }]);
  assert.equal(view.data.entries.length, 0);
  assert.equal(view.data.team.length, 0);
  assert.equal(code(() => saveDocument(db, func, ws, view.data, view.version)), 403);
  assert.equal(code(() => listEmployees(db, func, ws)), 403);
});

test("funcionário muda só o status da própria demanda, com versão", () => {
  const { db, owner, ws } = setup();
  const func = signUp(db, "nicolas@alta.com", "senha-forte-2");
  grantEmployee(db, owner, ws, "nicolas@alta.com", "t1");
  const v = getDocument(db, func).version;
  assert.equal(code(() => employeeStatus(db, func, ws, "k2", "done", v)), 404);
  assert.equal(code(() => employeeStatus(db, func, ws, "k3", "done", v)), 404);
  assert.equal(code(() => employeeStatus(db, func, ws, "k1", "pronto", v)), 400);
  assert.equal(code(() => employeeStatus(db, func, ws, "k1", "done", v - 1)), 409);
  employeeStatus(db, func, ws, "k1", "done", v);
  assert.equal(getDocument(db, owner).data.tasks.find((t) => t.id === "k1")?.status, "done");
  assert.equal(code(() => employeeStatus(db, owner, ws, "k1", "todo", v + 1)), 403);
});

test("liberar, listar, redefinir senha e revogar acesso", () => {
  const { db, owner, ws } = setup();
  assert.equal(code(() => grantEmployee(db, owner, ws, "naoexiste@alta.com", "t1")), 400);
  const func = signUp(db, "arthur@alta.com", "senha-forte-2");
  assert.equal(code(() => grantEmployee(db, owner, ws, "arthur@alta.com", "inexistente")), 400);
  grantEmployee(db, owner, ws, "arthur@alta.com", "t2");
  const other = signUp(db, "outro@alta.com", "senha-forte-3");
  assert.equal(code(() => grantEmployee(db, owner, ws, "outro@alta.com", "t2")), 400);
  assert.deepEqual(listEmployees(db, owner, ws).map((m) => m.email), ["arthur@alta.com"]);
  const session = login(db, "arthur@alta.com", "senha-forte-2");
  resetEmployeePassword(db, owner, ws, func.id, "nova-senha-123");
  assert.equal(sessionUser(db, session.token), null);
  login(db, "arthur@alta.com", "nova-senha-123");
  revokeEmployee(db, owner, ws, func.id);
  assert.equal(code(() => getDocument(db, func)), 403);
  assert.equal(code(() => resetEmployeePassword(db, owner, ws, other.id, "nova-senha-123")), 404);
});

test("troca da própria senha exige a atual e encerra as sessões", () => {
  const { db, owner } = setup();
  const s = login(db, "dono@alta.com", "senha-forte-1");
  assert.equal(code(() => changeOwnPassword(db, owner, "errada", "nova-senha-123")), 401);
  changeOwnPassword(db, owner, "senha-forte-1", "nova-senha-123");
  assert.equal(sessionUser(db, s.token), null);
  login(db, "dono@alta.com", "nova-senha-123");
});

test("cargo sem Financeiro não vê valores, não altera Financeiro e preserva campos escondidos", () => {
  const { db, owner, ws } = setup();
  const roleId = saveRole(db, owner, ws, {
    name: "Social media",
    permissions: { clientes: "edit", demandas: "edit", financeiro: "none", equipe: "view" },
  });
  const user = signUp(db, "social@alta.com", "senha-forte-9");
  grantAccess(db, owner, ws, { email: "social@alta.com", roleId });
  const doc = getDocument(db, user);
  assert.equal(doc.role, "editor");
  assert.equal(doc.permissions.financeiro, "none");
  assert.deepEqual(doc.data.entries, []);
  assert.equal(doc.data.clients[0].monthlyFee, undefined);
  // edita o cliente e tenta mandar lançamentos: lançamentos são ignorados, mensalidade fica
  const next = structuredClone(doc.data);
  next.clients[0].name = "Pet Company RN";
  next.entries.push({ id: "e9", title: "Falso", type: "income", amount: 1, dueDate: "2026-12-01" });
  saveDocument(db, user, ws, next, doc.version);
  const full = getDocument(db, owner).data;
  assert.equal(full.clients[0].name, "Pet Company RN");
  assert.equal(full.clients[0].monthlyFee, 150000);
  assert.deepEqual(full.entries.map((e) => e.id), ["e1"]);
  // equipe só leitura
  const again = getDocument(db, user);
  const bad = structuredClone(again.data);
  bad.team[0].name = "Mudou";
  assert.equal(code(() => saveDocument(db, user, ws, bad, again.version)), 403);
});

test("histórico registra quem criou, alterou e excluiu; só o dono lê", () => {
  const { db, owner, ws } = setup();
  const doc = getDocument(db, owner);
  const next = structuredClone(doc.data);
  next.clients[0].service = "Tráfego";
  next.clients = next.clients.filter((c) => c.id !== "c2");
  saveDocument(db, owner, ws, next, doc.version);
  const h = listHistory(db, owner, ws);
  assert.equal(h[0].email, "dono@alta.com");
  assert.ok(h.some((i) => i.action === "update" && i.entityId === "c1" && i.fields.includes("service")));
  assert.ok(h.some((i) => i.action === "delete" && i.entityId === "c2" && i.label === "Outro"));
  assert.ok(h.some((i) => i.action === "create" && i.entityId === "k1"));
  const other = signUp(db, "x@alta.com", "senha-forte-9");
  grantAccess(db, owner, ws, { email: "x@alta.com", roleId: listRoles(db, owner, ws)[0].id });
  assert.equal(code(() => listHistory(db, other, ws)), 403);
  // salvar sem mudança não sobe versão
  const cur = getDocument(db, owner);
  assert.equal(saveDocument(db, owner, ws, cur.data, cur.version), cur.version);
});

test("cargos padrão protegidos; cargo em uso não é excluído", () => {
  const { db, owner, ws } = setup();
  const roles = listRoles(db, owner, ws);
  assert.deepEqual(roles.map((r) => r.name).sort(), ["Consulta", "Edição total"]);
  assert.equal(code(() => deleteRole(db, owner, ws, roles[0].id)), 400);
  const id = saveRole(db, owner, ws, { name: "Editor de vídeo", permissions: { demandas: "edit" } });
  signUp(db, "v@alta.com", "senha-forte-9");
  grantAccess(db, owner, ws, { email: "v@alta.com", roleId: id });
  assert.equal(code(() => deleteRole(db, owner, ws, id)), 409);
  assert.equal(code(() => saveRole(db, owner, ws, { name: "editor de VÍDEO", permissions: {} })), 0); // acento diferente = nome diferente
});

test("migra banco antigo (documento único + editor/viewer) sem perder nada", async () => {
  const { DatabaseSync } = (process as unknown as { getBuiltinModule(id: string): typeof import("node:sqlite") }).getBuiltinModule("node:sqlite");
  const { mkdtempSync } = await import("node:fs");
  const { join } = await import("node:path");
  const { tmpdir } = await import("node:os");
  const file = join(mkdtempSync(join(tmpdir(), "gestao-")), "old.db");
  const old = new DatabaseSync(file);
  const data = emptyData();
  data.clients.push({ id: "c1", name: "Pet Company", monthlyFee: 1000 });
  data.tasks.push({ id: "k1", title: "Reels", status: "todo" });
  old.exec(`
    CREATE TABLE users (id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE COLLATE NOCASE, password_hash TEXT NOT NULL, created_at TEXT);
    CREATE TABLE workspaces (id TEXT PRIMARY KEY, name TEXT NOT NULL, created_at TEXT);
    CREATE TABLE members (workspace_id TEXT NOT NULL, user_id TEXT NOT NULL, role TEXT NOT NULL CHECK (role IN ('admin','editor','viewer','employee')), team_member_id TEXT, PRIMARY KEY (workspace_id, user_id));
    CREATE TABLE documents (workspace_id TEXT PRIMARY KEY, data TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 0, updated_at TEXT, updated_by TEXT);
  `);
  old.prepare("INSERT INTO users VALUES ('u1','dono@alta.com','x',null),('u2','ed@alta.com','x',null),('u3','vi@alta.com','x',null)").run();
  old.prepare("INSERT INTO workspaces VALUES ('w1','Alta Captura',null)").run();
  old.prepare("INSERT INTO members VALUES ('w1','u1','admin',null),('w1','u2','editor',null),('w1','u3','viewer',null)").run();
  old.prepare("INSERT INTO documents (workspace_id, data, version) VALUES ('w1', ?, 7)").run(JSON.stringify(data));
  old.close();
  const db = openDatabase(file);
  const owner = { id: "u1", email: "dono@alta.com" };
  const doc = getDocument(db, owner);
  assert.equal(doc.version, 7);
  assert.equal(doc.data.clients[0].monthlyFee, 1000);
  assert.equal(doc.data.tasks[0].title, "Reels");
  assert.equal(getDocument(db, { id: "u2", email: "ed@alta.com" }).role, "editor");
  assert.equal(getDocument(db, { id: "u3", email: "vi@alta.com" }).role, "viewer");
  assert.ok(db.prepare("SELECT 1 FROM documents WHERE workspace_id='w1'").get(), "documento antigo preservado");
  db.close();
  const reopened = openDatabase(file); // rodar de novo não duplica
  assert.equal(getDocument(reopened, owner).data.clients.length, 1);
});

test("funcionário avança etapa do conteúdo e marca o checklist só da própria demanda", () => {
  const { db, owner, ws } = setup();
  const doc = getDocument(db, owner);
  const next = structuredClone(doc.data);
  next.tasks.push(
    { id: "c9", title: "Reels Pet", status: "todo", kind: "content", stage: "ideia", format: "Reels", postDate: "2026-12-10", clientId: "c1", assigneeId: "t1", checklist: [{ id: "a", text: "Roteiro aprovado" }, { id: "b", text: "Legenda" }] },
    { id: "c10", title: "Outro", status: "todo", kind: "content", stage: "ideia", assigneeId: "t2" },
  );
  saveDocument(db, owner, ws, next, doc.version);
  const func = signUp(db, "nicolas2@alta.com", "senha-forte-2");
  grantEmployee(db, owner, ws, "nicolas2@alta.com", "t1");
  let view = getDocument(db, func);
  const mine = view.data.tasks.find((t) => t.id === "c9")!;
  assert.equal(mine.stage, "ideia");
  assert.equal(mine.checklist?.length, 2);
  assert.equal(mine.format, "Reels");
  let v = employeeUpdate(db, func, ws, "c9", { stage: "edicao" }, view.version);
  v = employeeUpdate(db, func, ws, "c9", { checklist: { id: "a", done: true } }, v);
  view = getDocument(db, func);
  const after = view.data.tasks.find((t) => t.id === "c9")!;
  assert.equal(after.stage, "edicao");
  assert.equal(after.status, "doing");
  assert.equal(after.checklist?.[0].done, true);
  assert.equal(code(() => employeeUpdate(db, func, ws, "c10", { stage: "postado" }, v)), 404);
  assert.equal(code(() => employeeUpdate(db, func, ws, "c9", { stage: "publicado" }, v)), 400);
  assert.equal(code(() => employeeUpdate(db, func, ws, "k1", { stage: "edicao" }, v)), 400);
  employeeUpdate(db, func, ws, "c9", { stage: "postado" }, v);
  assert.equal(getDocument(db, owner).data.tasks.find((t) => t.id === "c9")!.status, "done");
});

test("link de aprovação: cliente aprova ou pede ajuste sem login, sem ver dados internos", () => {
  const { db, owner, ws } = setup();
  const doc = getDocument(db, owner);
  const next = structuredClone(doc.data);
  next.tasks.push({ id: "p1", title: "Reels lançamento", status: "doing", kind: "content", stage: "aprovacao", format: "Reels", postDate: "2026-12-12", clientId: "c1", notes: "briefing interno: cliente difícil", caption: "Legenda do post", previewUrl: "https://drive.google.com/x" });
  saveDocument(db, owner, ws, next, doc.version);
  assert.equal(code(() => createApprovalLink(db, owner, ws, "k1")), 404); // tarefa comum não tem aprovação
  const { token } = createApprovalLink(db, owner, ws, "p1");
  assert.equal(createApprovalLink(db, owner, ws, "p1").token, token); // reaproveita
  const view = readApproval(db, token);
  assert.equal(view.client, "Pet Company");
  assert.equal(view.caption, "Legenda do post");
  assert.equal(JSON.stringify(view).includes("briefing interno"), false);
  assert.equal(JSON.stringify(view).includes("150000"), false);
  assert.equal(code(() => decideApproval(db, token, { decision: "changes", name: "Thuan" })), 400); // ajuste exige comentário
  decideApproval(db, token, { decision: "changes", name: "Thuan", comment: "Trocar a música" });
  let task = getDocument(db, owner).data.tasks.find((t) => t.id === "p1")!;
  assert.equal(task.stage, "edicao");
  assert.equal(task.approvals?.[0].comment, "Trocar a música");
  decideApproval(db, token, { decision: "approved", name: "Thuan" });
  task = getDocument(db, owner).data.tasks.find((t) => t.id === "p1")!;
  assert.equal(task.stage, "agendado");
  assert.equal(listHistory(db, owner, ws)[0].email, "cliente pelo link");
  const renewed = createApprovalLink(db, owner, ws, "p1", true).token;
  assert.notEqual(renewed, token);
  assert.equal(code(() => readApproval(db, token)), 404); // link antigo deixa de valer
  assert.equal(code(() => readApproval(db, "x".repeat(30))), 404);
});

test("leads de prospecção: só o dono vê e altera; gestor com Clientes e funcionário recebem vazio; WhatsApp não repete", () => {
  const { db, owner, ws } = setup();
  const doc = getDocument(db, owner);
  const next = structuredClone(doc.data);
  next.leads.push({ id: "L1", company: "Clínica Vet", channel: "whatsapp", stage: "novo", createdAt: "2026-12-07", phone: "(84) 98888-1111" });
  const v1 = saveDocument(db, owner, ws, next, doc.version);
  assert.equal(getDocument(db, owner).data.leads[0].company, "Clínica Vet");
  assert.ok(listHistory(db, owner, ws).some((h) => h.collection === "leads" && h.action === "create"));
  // gestor com Clientes em edição: não vê os leads e, ao salvar, não apaga nem altera nada deles
  const roleId = saveRole(db, owner, ws, { name: "Comercial", permissions: { clientes: "edit", demandas: "edit" } });
  const u = signUp(db, "comercial@alta.com", "senha-forte-9");
  grantAccess(db, owner, ws, { email: "comercial@alta.com", roleId });
  const seen = getDocument(db, u);
  assert.deepEqual(seen.data.leads, []);
  const mine = structuredClone(seen.data);
  mine.leads.push({ id: "X", company: "Intruso", channel: "whatsapp", stage: "novo" });
  mine.clients.push({ id: "novo-cliente", name: "Cliente do gestor" });
  saveDocument(db, u, ws, mine, v1);
  const after = getDocument(db, owner);
  assert.deepEqual(after.data.leads.map((l) => l.id), ["L1"]);
  assert.ok(after.data.clients.some((c) => c.id === "novo-cliente"));
  const f = signUp(db, "func3@alta.com", "senha-forte-9");
  grantEmployee(db, owner, ws, "func3@alta.com", "t1");
  assert.deepEqual(getDocument(db, f).data.leads, []);
  // WhatsApp duplicado: recusado em lead novo e em troca de número, com ou sem 55 e pontuação
  const dup = structuredClone(after.data);
  dup.leads.push({ id: "L2", company: "Outra", channel: "whatsapp", stage: "novo", phone: "5584988881111" });
  assert.throws(() => saveDocument(db, owner, ws, dup, after.version), /já está cadastrado em "Clínica Vet"/);
  dup.leads[1].phone = "84 97777-2222";
  const v3 = saveDocument(db, owner, ws, dup, after.version);
  const edit = structuredClone(getDocument(db, owner).data);
  edit.leads[1].phone = "84988881111";
  assert.throws(() => saveDocument(db, owner, ws, edit, v3), /já está cadastrado/);
  edit.leads[1].phone = "84 97777-2222";
  edit.leads[1].observation = "Sem link na bio";
  assert.ok(saveDocument(db, owner, ws, edit, v3) > v3);
});

