import test from "node:test";
import assert from "node:assert/strict";
import { cashFlow, monthDays } from "../src/lib/cashflow";
import { emptyData, type Data } from "../src/lib/model";

test("caixa do mês: acumulado pela data efetiva e previsão pelo vencimento, fechando no mesmo resultado", () => {
  const data: Data = {
    ...emptyData(),
    entries: [
      { id: "a", title: "Entrou", type: "income", amount: 100000, dueDate: "2026-12-05", paidDate: "2026-12-07" },
      { id: "b", title: "Parte", type: "income", amount: 50000, dueDate: "2026-12-10", payments: [{ id: "p", date: "2026-12-12", amount: 20000 }] },
      { id: "c", title: "Saiu", type: "expense", amount: 30000, dueDate: "2026-12-03", paidDate: "2026-12-03" },
      { id: "d", title: "A pagar", type: "expense", amount: 40000, dueDate: "2026-12-28" },
      { id: "e", title: "A receber", type: "income", amount: 70000, dueDate: "2026-12-25" },
      { id: "f", title: "Outro mês", type: "income", amount: 999, dueDate: "2026-11-25", paidDate: "2026-11-25" },
      { id: "g", title: "Arquivado", type: "income", amount: 999, dueDate: "2026-12-02", paidDate: "2026-12-02", archived: true },
    ],
  };
  const f = cashFlow(data, "2026-12", "2026-12-15");
  assert.equal(f.days, 31);
  assert.equal(f.through, 15);
  assert.deepEqual(f.actual[2], { day: 3, in: 0, out: 30000 });
  assert.deepEqual(f.actual[6], { day: 7, in: 100000, out: 30000 });
  assert.deepEqual(f.actual[14], { day: 15, in: 120000, out: 30000 });
  // previsão começa no saldo real; o atrasado (resto de "b") entra no dia seguinte a hoje
  assert.deepEqual(f.projected[0], { day: 15, balance: 90000 });
  assert.deepEqual(f.projected[1], { day: 16, balance: 120000 });
  // fecha em: entrou 120 + falta 30 + 70 − saiu 30 − falta pagar 40 = 150 mil centavos
  assert.equal(f.projected.at(-1)!.balance, 150000);
  // mês passado não tem previsão; mês futuro não tem realizado
  assert.equal(cashFlow(data, "2026-11", "2026-12-15").projected.length, 0);
  assert.equal(cashFlow(data, "2027-01", "2026-12-15").actual.length, 0);
  assert.equal(monthDays("2028-02"), 29);
});
