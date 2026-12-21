"use client";
import { money } from "@/lib/model";
import type { CashFlow } from "@/lib/cashflow";

/** Valor em reais com os centavos mais discretos. */
export function Money({ cents }: { cents: number }) {
  const s = money(cents);
  const i = s.lastIndexOf(",");
  return (
    <span className="money">
      {i > 0 ? s.slice(0, i) : s}
      {i > 0 ? <span className="cents">{s.slice(i)}</span> : null}
    </span>
  );
}

const W = 600, H = 140, PAD = 6;

/** Saldo do caixa no mês: linha cheia até hoje, tracejada na previsão. Só desenho; os números ficam fora. */
export function CashChart({ flow, label }: { flow: CashFlow; label: string }) {
  const actual = [{ day: 0, balance: 0 }, ...flow.actual.map((d) => ({ day: d.day, balance: d.in - d.out }))];
  const all = [...actual, ...flow.projected];
  const min = Math.min(0, ...all.map((p) => p.balance)), max = Math.max(1, ...all.map((p) => p.balance));
  const x = (day: number) => (day / flow.days) * W;
  const y = (v: number) => PAD + (1 - (v - min) / (max - min || 1)) * (H - PAD * 2);
  const line = (pts: { day: number; balance: number }[]) => pts.map((p, i) => (i ? "L" : "M") + x(p.day).toFixed(1) + " " + y(p.balance).toFixed(1)).join(" ");
  const last = actual[actual.length - 1];
  const hasActual = flow.through > 0;
  return (
    <figure className="cash-chart" role="img" aria-label={label}>
      <div className="cash-plot">
        <svg viewBox={"0 0 " + W + " " + H} preserveAspectRatio="none" aria-hidden="true">
          <line className="cash-zero" x1="0" x2={W} y1={y(0)} y2={y(0)} vectorEffect="non-scaling-stroke" />
          {hasActual ? <path className="cash-area" d={line(actual) + " L" + x(last.day).toFixed(1) + " " + y(0).toFixed(1) + " L0 " + y(0).toFixed(1) + " Z"} /> : null}
          {flow.projected.length > 1 ? <path className="cash-proj" d={line(flow.projected)} vectorEffect="non-scaling-stroke" /> : null}
          {hasActual ? <path className="cash-line" d={line(actual)} vectorEffect="non-scaling-stroke" pathLength={1} /> : null}
        </svg>
        {hasActual && flow.projected.length ? (
          <span className="cash-now" style={{ left: (x(last.day) / W) * 100 + "%", top: (y(last.balance) / H) * 100 + "%" }} />
        ) : null}
      </div>
      <figcaption>
        <span>Dia 1</span>
        <span className="cash-legend">
          <i className="solid" /> Saldo do caixa
          {flow.projected.length > 1 ? <><i className="dash" /> Previsão</> : null}
        </span>
        <span>Dia {flow.days}</span>
      </figcaption>
    </figure>
  );
}
