import { test } from "node:test";
import assert from "node:assert/strict";
import {
  emptyData,
  monthly,
  monthlySubscriptions,
  onDay,
  parseMoney,
  scheduled,
  validateData,
  exportCsv,
  addPayment,
  removePayment,
  paidSoFar,
  remaining,
  cashMovements,
  status,
  type Entry,
} from "../src/lib/model";
test("valores são inteiros em centavos e rejeitam texto inválido", () => {
  assert.equal(parseMoney("1.234,56"), 123456);
  assert.equal(parseMoney("1200.50"), 120050);
  assert.throws(() => parseMoney("-10"));
  assert.throws(() => parseMoney("10,999"));
});
test("vencimentos respeitam fim do mês e ano bissexto", () => {
  assert.equal(onDay("2026-02", 31), "2026-02-28");
  assert.equal(onDay("2028-02", 31), "2028-02-29");
});
test("anuais distinguem caixa de custo mensal equivalente", () => {
  const d = emptyData();
  d.subscriptions.push({
    id: "s",
    name: "Ferramenta",
    amount: 120000,
    frequency: "yearly",
    renewalDate: "2026-01-31",
  });
  assert.equal(monthlySubscriptions(d), 10000);
  assert.equal(monthly(d, "2026-02").expense, 0);
  assert.equal(monthly(d, "2027-01").expense, 120000);
});
test("previsão não vira receita até confirmação e respeita mês do pagamento", () => {
  const d = emptyData();
  d.clients.push({
    id: "c",
    name: "Cliente",
    monthlyFee: 300000,
    dueDay: 31,
    startDate: "2026-01-01",
  });
  const planned = scheduled(d, "2026-02")[0];
  assert.equal(monthly(d, "2026-02").received, 0);
  d.entries.push({ ...planned, paidDate: "2026-03-01" });
  assert.equal(monthly(d, "2026-02").received, 0);
  assert.equal(monthly(d, "2026-03").received, 300000);
  assert.equal(scheduled(d, "2026-02").length, 1);
});
test("arquivar cobrança recorrente não a recria e uma venda avulsa não suprime mensalidade", () => {
  const d = emptyData();
  d.clients.push({
    id: "c",
    name: "Cliente",
    monthlyFee: 10000,
    dueDay: 5,
    startDate: "2026-01-01",
  });
  d.entries.push({
    id: "avulsa",
    title: "Projeto avulso",
    type: "income",
    amount: 5000,
    dueDate: "2026-02-05",
    clientId: "c",
  });
  assert.equal(scheduled(d, "2026-02").length, 2);
  const recurring = scheduled(d, "2026-02").find((e) => e.origin === "client")!;
  d.entries.push({ ...recurring, archived: true });
  assert.equal(scheduled(d, "2026-02").length, 1);
});
test("pausa preserva registros confirmados e interrompe previsão", () => {
  const d = emptyData();
  d.clients.push({
    id: "c",
    name: "Cliente",
    monthlyFee: 10000,
    dueDay: 5,
    startDate: "2026-01-01",
    active: false,
  });
  d.entries.push({
    id: "paid",
    title: "Recebido",
    type: "income",
    amount: 10000,
    dueDate: "2026-02-05",
    paidDate: "2026-02-05",
  });
  assert.equal(scheduled(d, "2026-02").length, 1);
  assert.equal(monthly(d, "2026-02").received, 10000);
});
test("importação rejeita datas impossíveis, duplicatas, dinheiro fracionado e versões incompatíveis", () => {
  const d = emptyData();
  assert.equal(validateData(d).schemaVersion, 1);
  assert.throws(() => validateData({ ...d, schemaVersion: 2 }));
  assert.throws(() =>
    validateData({
      ...d,
      clients: [
        { id: "c", name: "A" },
        { id: "c", name: "B" },
      ],
    }),
  );
  assert.throws(() =>
    validateData({
      ...d,
      entries: [
        {
          id: "e",
          title: "Inválido",
          type: "expense",
          amount: 12.5,
          dueDate: "2026-02-30",
        },
      ],
    }),
  );
});
test("exportação CSV impede fórmulas executáveis e escapa aspas", () => {
  const csv = exportCsv([
    {
      id: "e",
      title: '=HYPERLINK("x")',
      type: "income",
      amount: 10000,
      dueDate: "2026-02-01",
    },
  ]);
  assert.ok(csv.includes("'=HYPERLINK"));
  assert.ok(csv.includes('""x""'));
});

test("pagamento parcial: caixa pela data de cada parte e restante continua em aberto", () => {
  const data = emptyData();
  const drone: Entry = { id: "d1", title: "Drone", type: "expense", amount: 600000, dueDate: "2026-11-01" };
  let e = addPayment(drone, 200000, "2026-11-03", "p1");
  assert.equal(e.paidDate, undefined);
  assert.equal(paidSoFar(e), 200000);
  assert.equal(remaining(e), 400000);
  assert.throws(() => addPayment(e, 400001, "2026-11-10", "p2"), /passa do que falta/);
  data.entries.push(e);
  const nov = monthly(data, "2026-11");
  assert.equal(nov.spent, 200000);
  assert.equal(nov.payable, 400000);
  assert.equal(status(e, "2026-12-05"), "overdue");
  // quitar o restante em dezembro: caixa de dezembro recebe só o restante
  e = addPayment(e, 400000, "2026-12-02", "p2");
  assert.equal(e.paidDate, "2026-12-02");
  data.entries = [e];
  assert.equal(monthly(data, "2026-11").spent, 200000);
  assert.equal(monthly(data, "2026-12").spent, 400000);
  // "Paguei" depois de uma parcial: o restante conta na data da quitação
  const other: Entry = { ...addPayment(drone, 100000, "2026-11-03", "x1"), paidDate: "2026-12-01" };
  assert.deepEqual(cashMovements(other), [{ date: "2026-11-03", amount: 100000 }, { date: "2026-12-01", amount: 500000 }]);
  // remover a parte que quitou reabre
  const reopened = removePayment(e, "p2");
  assert.equal(reopened.paidDate, undefined);
  assert.equal(remaining(reopened), 400000);
  assert.equal(validateData({ ...data, entries: [e] }).entries[0].payments?.length, 2);
  assert.throws(() => validateData({ ...data, entries: [{ ...drone, payments: [{ id: "a", date: "2026-11-01", amount: 700000 }] }] }), /passam do valor/);
});

test("conteúdo valida etapa, checklist e entregas combinadas", () => {
  const ok = { ...emptyData(), clients: [{ id: "c", name: "Cliente", monthlyDeliverables: 12 }], tasks: [{ id: "t", title: "Reels", status: "todo", kind: "content", stage: "roteiro", postDate: "2026-12-10", checklist: [{ id: "a", text: "Roteiro" }] }] };
  assert.equal(validateData(ok).tasks[0].stage, "roteiro");
  assert.throws(() => validateData({ ...ok, tasks: [{ ...ok.tasks[0], stage: "publicado" }] }), /Etapa/);
  assert.throws(() => validateData({ ...ok, tasks: [{ ...ok.tasks[0], checklist: [{ id: "a", text: "" }] }] }), /checklist/);
  assert.throws(() => validateData({ ...ok, clients: [{ id: "c", name: "C", monthlyDeliverables: -1 }] }), /Entregas/);
});

test("retorno do cliente: ajuste em aberto primeiro, aprovação recente aparece, antiga some", async () => {
  const { clientFeedback, CHECKLIST_TEMPLATES } = await import("../src/lib/content");
  const now = new Date("2026-12-05T12:00:00Z");
  const base = { status: "doing" as const, kind: "content" as const };
  const tasks = [
    { ...base, id: "a", title: "Aprovado ontem", stage: "agendado" as const, approvals: [{ id: "1", at: "2026-12-04T10:00:00Z", decision: "approved" as const, name: "Ana" }] },
    { ...base, id: "b", title: "Ajuste", stage: "edicao" as const, approvals: [{ id: "2", at: "2026-11-01T10:00:00Z", decision: "changes" as const, name: "Ana", comment: "Trocar música" }] },
    { ...base, id: "c", title: "Aprovado há muito", stage: "postado" as const, approvals: [{ id: "3", at: "2026-10-01T10:00:00Z", decision: "approved" as const, name: "Ana" }] },
  ];
  assert.deepEqual(clientFeedback(tasks, now).map((f) => f.task.id), ["b", "a"]);
  assert.ok(CHECKLIST_TEMPLATES.Reels.length >= 4);
});
