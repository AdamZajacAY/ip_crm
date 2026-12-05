import { MONTHS, MONTH_NAME } from "@/lib/finance/dict";
import { formatMoney } from "@/lib/format";

/**
 * Wykresy modułu Finanse — SVG bez biblioteki, w języku wykresów CRM: jedna oś,
 * cienkie znaczniki, zaokrąglony koniec słupka (4 px), linie siatki jako ciągłe
 * włoskowate linie, podpowiedź (title) na całej szerokości miesiąca, wartości
 * podpisane tylko tam, gdzie niosą wniosek (szczyt, minimum, koniec roku).
 *
 * Kolory z palety strony IP: wpływy — czerń (słupki), koszty — ciemna szarość
 * (linia schodkowa, inny kształt znacznika = rozróżnienie bez koloru), saldo ujemne
 * — kolor stanu „krytyczny” z podpisem, nigdy sam kolor.
 */

// Szerokość widoku ≈ szerokość karty w siatce dwóch kolumn — tekst wykresu ma wtedy ~12 px.
const W = 600;
const H = 250;
const PAD = { top: 18, right: 12, bottom: 26, left: 84 };
const PLOT_W = W - PAD.left - PAD.right;
const PLOT_H = H - PAD.top - PAD.bottom;
const BAND = PLOT_W / 12;
// Na telefonie wykres nie kurczy się poniżej ~520 px (tekst ≥ 10 px) — karta przewija go w poziomie.
const SVG_CLASS = "h-auto w-full min-w-[520px] max-w-[760px]";

const money = (v: number) => formatMoney(v);
const compact = (v: number) => formatMoney(v, true);

/** „Ładne” podziałki osi: 0, 100 tys., 200 tys. … obejmujące [min, max]. */
function niceTicks(min: number, max: number, count = 4): number[] {
  const span = Math.max(max - min, 1);
  const raw = span / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? 10 * mag;
  const start = Math.floor(min / step) * step;
  const ticks: number[] = [];
  for (let v = start; v <= max + step * 0.001; v += step) ticks.push(Math.round(v));
  if (ticks[ticks.length - 1] < max) ticks.push(ticks[ticks.length - 1] + step);
  return ticks;
}

function YAxis({ ticks, y, zeroStrong = false }: { ticks: number[]; y: (v: number) => number; zeroStrong?: boolean }) {
  return (
    <g aria-hidden="true">
      {ticks.map((t) => (
        <g key={t}>
          <line
            x1={PAD.left}
            x2={W - PAD.right}
            y1={y(t)}
            y2={y(t)}
            className={t === 0 && zeroStrong ? "stroke-ink" : "stroke-line"}
            strokeWidth={1}
          />
          <text x={PAD.left - 8} y={y(t) + 4} textAnchor="end" className="fill-muted text-[12px] tabular-nums">
            {compact(t)}
          </text>
        </g>
      ))}
    </g>
  );
}

function XAxis() {
  return (
    <g aria-hidden="true">
      {MONTHS.map((m, i) => (
        <text key={m} x={PAD.left + BAND * i + BAND / 2} y={H - 8} textAnchor="middle" className="fill-muted text-[12px]">
          {m}
        </text>
      ))}
    </g>
  );
}

/** Słupek z zaokrąglonym końcem danych (4 px) i prostą podstawą. */
function barPath(x: number, w: number, yTop: number, yBase: number): string {
  const h = yBase - yTop;
  if (h <= 0) return "";
  const r = Math.min(4, h, w / 2);
  return `M${x},${yBase} V${yTop + r} Q${x},${yTop} ${x + r},${yTop} H${x + w - r} Q${x + w},${yTop} ${x + w},${yTop + r} V${yBase} Z`;
}

export type FlowMonth = { revenue: number; costs: number; profit: number };

/** Wpływy (słupki) i koszty (linia schodkowa) miesiąc po miesiącu — jedna oś w złotych. */
export function MonthlyFlowChart({ months, costLabel = "Koszty" }: { months: FlowMonth[]; costLabel?: string }) {
  const max = Math.max(...months.map((m) => Math.max(m.revenue, m.costs)), 1);
  const ticks = niceTicks(0, max);
  const top = ticks[ticks.length - 1];
  const y = (v: number) => PAD.top + PLOT_H - (v / top) * PLOT_H;
  const barW = Math.min(24, BAND * 0.5);
  const peak = months.reduce((best, m, i) => (m.revenue > months[best].revenue ? i : best), 0);

  let costPath = "";
  months.forEach((m, i) => {
    const x0 = PAD.left + BAND * i + 4;
    const x1 = PAD.left + BAND * (i + 1) - 4;
    costPath += `${i === 0 ? "M" : "L"}${x0},${y(m.costs)} L${x1},${y(m.costs)} `;
  });

  return (
    <figure>
      <figcaption className="mb-2 flex flex-wrap items-center gap-x-5 gap-y-1 text-[12px] text-ink-soft">
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-3 w-2.5 rounded-t-[2px] bg-ramp-3" aria-hidden="true" /> Wpływy
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-[2px] w-5 bg-ramp-2" aria-hidden="true" /> {costLabel}
        </span>
      </figcaption>
      <div className="overflow-x-auto">
        <svg viewBox={`0 0 ${W} ${H}`} className={SVG_CLASS} role="img" aria-label="Wpływy i koszty w kolejnych miesiącach">
          <YAxis ticks={ticks} y={y} />
          {months.map((m, i) => {
            const x = PAD.left + BAND * i + (BAND - barW) / 2;
            return <path key={i} d={barPath(x, barW, y(m.revenue), y(0))} className="fill-ramp-3" />;
          })}
          <path d={costPath} fill="none" className="stroke-ramp-2" strokeWidth={2} strokeLinejoin="round" />
          {months[peak].revenue > 0 && (
            <text
              x={peak === 11 ? W - PAD.right : peak === 0 ? PAD.left : PAD.left + BAND * peak + BAND / 2}
              y={y(months[peak].revenue) - 6}
              textAnchor={peak === 11 ? "end" : peak === 0 ? "start" : "middle"}
              className="fill-ink text-[12px] font-semibold tabular-nums"
            >
              {compact(months[peak].revenue)}
            </text>
          )}
          <XAxis />
          {months.map((m, i) => (
            <rect key={i} x={PAD.left + BAND * i} y={PAD.top} width={BAND} height={PLOT_H} fill="transparent" className="hover:fill-ink/5">
              <title>{`${MONTH_NAME[i]}: wpływy ${money(m.revenue)} · ${costLabel.toLowerCase()} ${money(m.costs)} · wynik ${money(m.profit)}`}</title>
            </rect>
          ))}
        </svg>
      </div>
    </figure>
  );
}

/** Saldo gotówki na koniec miesiąca, z wyraźną linią zera i polem poniżej zera. */
export function CashChart({ opening, cash, label = "Saldo gotówki" }: { opening: number; cash: number[]; label?: string }) {
  const values = [opening, ...cash];
  const ticks = niceTicks(Math.min(0, ...values), Math.max(0, ...values));
  const lo = ticks[0];
  const hi = ticks[ticks.length - 1];
  const y = (v: number) => PAD.top + PLOT_H - ((v - lo) / (hi - lo || 1)) * PLOT_H;
  // Punkt 0 = 1 stycznia (lewa krawędź), punkty 1–12 = koniec miesiąca pod jego podpisem.
  const x = (i: number) => (i === 0 ? PAD.left : PAD.left + BAND * (i - 1) + BAND / 2);
  const pts = values.map((v, i) => ({ x: x(i), y: y(v), v }));
  const line = pts.map((p, i) => `${i ? "L" : "M"}${p.x},${p.y}`).join(" ");
  const zero = y(0);
  const below = `M${pts[0].x},${zero} ${pts.map((p) => `L${p.x},${Math.max(p.y, zero)}`).join(" ")} L${pts[pts.length - 1].x},${zero} Z`;
  const minIdx = values.reduce((best, v, i) => (v < values[best] ? i : best), 0);
  const end = pts[pts.length - 1];
  const anyNegative = values.some((v) => v < 0);
  // Podpis końca roku po tej stronie punktu, z której nie nadchodzi linia: gdy linia schodzi
  // z góry (któryś z dwóch poprzednich punktów wyżej), podpis idzie pod punkt — o ile mieści się nad osią X.
  const fromAbove = pts.slice(-3, -1).some((p) => p.y < end.y - 2);
  const endLabelY = fromAbove && end.y + 20 <= H - PAD.bottom ? end.y + 18 : end.y - 8;

  return (
    <figure>
      <div className="overflow-x-auto">
        <svg viewBox={`0 0 ${W} ${H}`} className={SVG_CLASS} role="img" aria-label={label}>
          <YAxis ticks={ticks} y={y} zeroStrong />
          {anyNegative && <path d={below} className="fill-crit-soft" />}
          <path d={line} fill="none" className="stroke-ink" strokeWidth={2} strokeLinejoin="round" />
          {pts.slice(1).map((p, i) => (
            <circle key={i} cx={p.x} cy={p.y} r={3.5} className="fill-ink stroke-surface" strokeWidth={2} />
          ))}
          {minIdx > 0 && pts.length - 1 - minIdx >= 2 && (
            <text x={pts[minIdx].x} y={pts[minIdx].y + 16} textAnchor="middle" className="fill-ink text-[12px] font-semibold tabular-nums">
              {compact(values[minIdx])}
            </text>
          )}
          <text x={end.x - 6} y={endLabelY} textAnchor="end" className="fill-ink text-[12px] font-semibold tabular-nums">
            {compact(end.v)}
          </text>
          {anyNegative && (
            <text x={W - PAD.right - 4} y={Math.min(zero + 14, H - PAD.bottom - 4)} textAnchor="end" className="fill-crit text-[12px] font-semibold">
              ✕ poniżej zera
            </text>
          )}
          <XAxis />
          {values.slice(1).map((v, i) => (
            <rect key={i} x={PAD.left + BAND * i} y={PAD.top} width={BAND} height={PLOT_H} fill="transparent">
              <title>{`Koniec miesiąca ${MONTH_NAME[i]}: ${money(v)}`}</title>
            </rect>
          ))}
        </svg>
      </div>
    </figure>
  );
}
