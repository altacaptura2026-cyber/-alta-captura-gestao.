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
