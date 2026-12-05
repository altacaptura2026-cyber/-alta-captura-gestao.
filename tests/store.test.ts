import { test } from "node:test";
import assert from "node:assert/strict";
import { emptyData } from "../src/lib/model";
import {
  changeOwnPassword,
  employeeStatus,
  getDocument,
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
  assert.equal(saveDocument(db, owner, ws, getDocument(db, owner).data, version), version + 1);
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
