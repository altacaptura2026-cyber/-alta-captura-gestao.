// Caixa do mês, dia a dia: o que já entrou e saiu (acumulado, pela data efetiva)
// e a previsão do que ainda falta, pela data de vencimento.
import { cashMovements, remaining, scheduled, type Data } from "./model";

export type CashDay = { day: number; in: number; out: number };
export type CashFlow = {
  days: number;
  /** Último dia com valor real (hoje, no mês atual; 0 em mês futuro; último dia em mês passado). */
  through: number;
  actual: CashDay[];
  /** Saldo acumulado previsto de `through` até o fim do mês (começa no saldo real). */
  projected: { day: number; balance: number }[];
};

export function monthDays(month: string) {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

export function cashFlow(data: Data, month: string, now: string): CashFlow {
  const days = monthDays(month);
  const through = month < now.slice(0, 7) ? days : month > now.slice(0, 7) ? 0 : Number(now.slice(8, 10));
  const inByDay = new Array<number>(days + 1).fill(0), outByDay = new Array<number>(days + 1).fill(0);
  for (const e of data.entries) {
    if (e.archived) continue;
    for (const move of cashMovements(e)) {
      if (!move.date.startsWith(month)) continue;
      const d = Number(move.date.slice(8, 10));
      (e.type === "income" ? inByDay : outByDay)[d] += move.amount;
    }
  }
  const actual: CashDay[] = [];
  let accIn = 0, accOut = 0;
  for (let d = 1; d <= through; d++) {
    accIn += inByDay[d];
    accOut += outByDay[d];
    actual.push({ day: d, in: accIn, out: accOut });
  }
  // O que falta: pelo vencimento; o que já venceu entra no primeiro dia da previsão.
  const pending = new Array<number>(days + 2).fill(0);
  for (const e of scheduled(data, month)) {
    if (e.paidDate || e.archived || !e.dueDate.startsWith(month)) continue;
    const d = Math.max(Number(e.dueDate.slice(8, 10)), Math.min(through + 1, days));
    pending[d] += (e.type === "income" ? 1 : -1) * remaining(e);
  }
  const projected: { day: number; balance: number }[] = [];
  if (through < days) {
    let balance = accIn - accOut;
    projected.push({ day: through, balance });
    for (let d = through + 1; d <= days; d++) {
      balance += pending[d];
      projected.push({ day: d, balance });
    }
  }
  return { days, through, actual, projected };
}
