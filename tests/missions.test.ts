import test from "node:test";
import assert from "node:assert/strict";
import { dailyMissions } from "../src/lib/missions";
import { emptyData, type Data } from "../src/lib/model";

test("missões do dia: cobrar e ajustes primeiro, postar hoje, pagar, planejar cliente; feito some", () => {
  const data: Data = {
    ...emptyData(),
    clients: [{ id: "c", name: "Pet Company", monthlyDeliverables: 4 }],
    entries: [
      { id: "r1", title: "Mensalidade Pet", type: "income", amount: 120000, dueDate: "2026-11-25", clientId: "c" },
      { id: "p1", title: "Drone", type: "expense", amount: 600000, dueDate: "2026-12-01", payments: [{ id: "x", date: "2026-12-02", amount: 100000 }] },
      { id: "ok", title: "Pago", type: "expense", amount: 1000, dueDate: "2026-12-01", paidDate: "2026-12-01" },
    ],
    tasks: [
      { id: "t1", title: "Reels", status: "doing", kind: "content", stage: "agendado", postDate: "2026-12-06", clientId: "c" },
      { id: "t2", title: "Carrossel", status: "doing", kind: "content", stage: "edicao", postDate: "2026-12-09", clientId: "c", approvals: [{ id: "a", at: "2026-12-05T10:00:00Z", decision: "changes", name: "Thuan", comment: "Trocar foto" }] },
      { id: "t3", title: "Ligar contador", status: "todo", dueDate: "2026-12-03" },
      { id: "t4", title: "Story", status: "doing", kind: "content", stage: "aprovacao", postDate: "2026-12-08", clientId: "c", assigneeId: "n" },
      { id: "t5", title: "Feito", status: "done", dueDate: "2026-12-01" },
    ],
  };
  const missions = dailyMissions(data, "2026-12-06");
  assert.deepEqual(missions.map((m) => m.kind), ["charge", "client-changes", "post-today", "late-task", "pay", "send-approval", "plan-client"]);
  assert.match(missions.find((m) => m.kind === "pay")!.detail, /5\.000,00/); // mostra só o que falta
  assert.match(missions.find((m) => m.kind === "client-changes")!.detail, /Trocar foto/);
  assert.match(missions.find((m) => m.kind === "plan-client")!.detail, /3 de 4/);
  // pagar e postar resolvem as missões
  data.entries[0] = { ...data.entries[0], paidDate: "2026-12-06" };
  data.tasks[0] = { ...data.tasks[0], stage: "postado", status: "done" };
  const after = dailyMissions(data, "2026-12-06").map((m) => m.kind);
  assert.equal(after.includes("charge"), false);
  assert.equal(after.includes("post-today"), false);
});

test("missões incluem reunião de hoje e a fila de prospecção agrupada", () => {
  const data: Data = {
    ...emptyData(),
    leads: [
      { id: "a", company: "Vet A", channel: "instagram", stage: "novo", createdAt: "2026-12-06" },
      { id: "b", company: "Vet B", channel: "whatsapp", stage: "abordado", approachedAt: "2026-12-01T10:00:00Z" },
      { id: "c", company: "Vet C", channel: "whatsapp", stage: "reuniao", meetingAt: "2026-12-06T15:00" },
    ],
  };
  const m = dailyMissions(data, "2026-12-06");
  assert.deepEqual(m.map((x) => x.kind), ["meeting", "prospect"]);
  assert.match(m[0].detail, /15:00/);
  assert.match(m[1].title, /2 contatos/);
  assert.match(m[1].detail, /Vet B \(retorno 1\), Vet A \(abertura\)/);
});
