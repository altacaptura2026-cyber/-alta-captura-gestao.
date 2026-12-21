import { test } from "node:test";
import assert from "node:assert/strict";
import { emptyData } from "../src/lib/model";
import {
  acceptInvite, createInvite, getDocument, listInvites, listMembers, listRoles, login, openDatabase, readInvite,
  revokeInvite, saveDocument, signUp, StoreError,
} from "../src/server/store";

function setup() {
  const db = openDatabase(":memory:");
  const owner = signUp(db, "dono@alta.com", "senha-forte-1");
  const doc = getDocument(db, owner);
  const data = emptyData();
  data.team.push({ id: "t1", name: "Nicolas" }, { id: "t2", name: "Arthur" }, { id: "t3", name: "Saiu", archived: true });
  data.tasks.push({ id: "k1", title: "Editar reels", status: "todo", assigneeId: "t1" }, { id: "k2", title: "Outra", status: "todo", assigneeId: "t2" });
  saveDocument(db, owner, doc.workspaceId, data, doc.version);
  return { db, owner, ws: doc.workspaceId };
}
const code = (fn: () => unknown) => {
  try { fn(); } catch (e) { return e instanceof StoreError ? e.status : -1; }
  return 0;
};

test("convite: dono gera, pessoa cria a senha pelo link e já entra só com as próprias demandas", () => {
  const { db, owner, ws } = setup();
  const { token } = createInvite(db, owner, ws, { teamId: "t1" });
  assert.deepEqual(readInvite(db, token), { agency: "Alta Captura", name: "Nicolas", access: "Equipe", kind: "employee" });
  assert.equal(listInvites(db, owner, ws).length, 1);
  assert.equal(code(() => acceptInvite(db, token, "nicolas@alta.com", "curta")), 400);
  const user = acceptInvite(db, token, "Nicolas@Alta.com", "senha-forte-2");
  assert.equal(user.kind, "employee");
  const view = getDocument(db, user);
  assert.equal(view.role, "employee");
  assert.deepEqual(view.data.tasks.map((t) => t.id), ["k1"]);
  assert.ok(login(db, "nicolas@alta.com", "senha-forte-2").token);
  // uso único; some da lista; pessoa já com acesso não recebe outro convite
  assert.equal(code(() => acceptInvite(db, token, "outro@alta.com", "senha-forte-3")), 404);
  assert.equal(code(() => readInvite(db, token)), 404);
  assert.equal(listInvites(db, owner, ws).length, 0);
  assert.equal(code(() => createInvite(db, owner, ws, { teamId: "t1" })), 400);
  assert.equal(listMembers(db, owner, ws).length, 1);
});

test("convite: só o dono gera; novo convite substitui o anterior; cancelado e inválido não valem", () => {
  const { db, owner, ws } = setup();
  const first = createInvite(db, owner, ws, { teamId: "t2" }).token;
  const second = createInvite(db, owner, ws, { teamId: "t2" }).token;
  assert.equal(code(() => readInvite(db, first)), 404);
  assert.equal(readInvite(db, second).name, "Arthur");
  revokeInvite(db, owner, ws, second);
  assert.equal(code(() => acceptInvite(db, second, "arthur@alta.com", "senha-forte-2")), 404);
  assert.equal(code(() => readInvite(db, "curto")), 404);
  assert.equal(code(() => createInvite(db, owner, ws, { teamId: "t3" })), 400);
  assert.equal(code(() => createInvite(db, owner, ws, {})), 400);
  const t = createInvite(db, owner, ws, { teamId: "t2" }).token;
  const arthur = acceptInvite(db, t, "arthur@alta.com", "senha-forte-2");
  assert.equal(code(() => createInvite(db, arthur, ws, { teamId: "t1" })), 403);
  assert.equal(code(() => listInvites(db, arthur, ws)), 403);
  // o dono não pode ser "convidado" na própria agência
  const again = createInvite(db, owner, ws, { teamId: "t1" }).token;
  assert.equal(code(() => acceptInvite(db, again, "dono@alta.com", "senha-forte-1")), 400);
});

test("convite: conta solta do cadastro antigo recebe a senha nova; conta com acesso exige a senha atual; cargo", () => {
  const { db, owner, ws } = setup();
  signUp(db, "nicolas@alta.com", "senha-esquecida-9"); // criou conta e nunca foi liberado
  const t1 = createInvite(db, owner, ws, { teamId: "t1" }).token;
  acceptInvite(db, t1, "nicolas@alta.com", "senha-nova-123");
  assert.ok(login(db, "nicolas@alta.com", "senha-nova-123").token);
  assert.equal(code(() => login(db, "nicolas@alta.com", "senha-esquecida-9")), 401);
  // já tem acesso: outro convite (cargo) só com a senha atual
  const role = listRoles(db, owner, ws)[0];
  const t2 = createInvite(db, owner, ws, { roleId: role.id }).token;
  assert.equal(readInvite(db, t2).access, role.name);
  assert.equal(code(() => acceptInvite(db, t2, "nicolas@alta.com", "senha-errada-000")), 401);
  const member = acceptInvite(db, t2, "nicolas@alta.com", "senha-nova-123");
  assert.equal(member.kind, "member");
  assert.notEqual(getDocument(db, member).role, "employee");
});
