import Link from "next/link";
import type { ReactNode } from "react";

/**
 * Wykresy bez biblioteki — HTML/CSS. Zasady: słupek ≤ 24 px, zaokrąglony koniec
 * danych (4 px) i prosta podstawa, jedna seria = jeden kolor bez legendy,
 * wartość przy końcu słupka, podpowiedź (title) na każdym znaczniku,
 * tekst wyłącznie w kolorach tekstu.
 */

export type FunnelRow = {
  label: string;
  sub?: string;
  value: number;
  target: number;
  /** Oczekiwane tempo na dziś */
  expected?: number;
  /** Krok rampy porządkowej: 3 = najciemniejszy */
  step: 1 | 2 | 3;
};

const RAMP = { 1: "bg-ramp-1", 2: "bg-ramp-2", 3: "bg-ramp-3" } as const;

/** Lejek: wartość wobec rocznego celu, znacznik tempa i celu na torze. */
export function FunnelChart({ rows }: { rows: FunnelRow[] }) {
  const max = Math.max(...rows.map((r) => Math.max(r.target, r.value)), 1);
  return (
    <div className="space-y-4">
      {rows.map((r) => {
        const width = (r.value / max) * 100;
        const targetAt = (r.target / max) * 100;
        const paceAt =
          r.expected !== undefined ? (r.expected / max) * 100 : null;
        return (
          <div
            key={r.label}
            className="grid grid-cols-[minmax(120px,170px)_1fr] items-center gap-4"
          >
            <div>
              <p className="text-[13.5px] font-semibold leading-tight">
                {r.label}
              </p>
              {r.sub && (
                <p className="mt-0.5 text-[11.5px] text-muted">{r.sub}</p>
              )}
            </div>
            {/* Prawy margines toru mieści etykietę „wartość / cel” przy pełnym słupku. */}
            <div className="pr-16">
              <div
                className="relative h-[22px]"
                title={`${r.label}: ${r.value} z ${r.target}${r.expected !== undefined ? ` · tempo na dziś ${Math.round(r.expected)}` : ""}`}
              >
                <div
                  className="absolute inset-y-0 left-0 rounded-r-[4px] bg-surface-2"
                  style={{ width: `${targetAt}%` }}
                />
                <div
                  className={`absolute inset-y-0 left-0 rounded-r-[4px] ${RAMP[r.step]}`}
                  style={{
                    width: `${Math.max(width, r.value > 0 ? 0.8 : 0)}%`,
                  }}
                />
                {paceAt !== null && paceAt < targetAt && (
                  <span
                    className="absolute -top-1 -bottom-1 w-[2px] bg-accent"
                    style={{ left: `${paceAt}%` }}
                    aria-hidden="true"
                  />
                )}
                <span
                  className="absolute top-1/2 -translate-y-1/2 whitespace-nowrap pl-2 text-[12.5px] font-semibold tabular-nums"
                  style={{ left: `${Math.max(width, targetAt)}%` }}
                >
                  {r.value}{" "}
                  <span className="font-normal text-muted">/ {r.target}</span>
                </span>
              </div>
            </div>
          </div>
        );
      })}
      <p className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-[11.5px] text-muted">
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-5 rounded-r-[3px] bg-surface-2" />{" "}
          cel roczny
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-3 w-[2px] bg-accent" /> tempo na dziś
        </span>
      </p>
    </div>
  );
}

export type BarRow = {
  key: string;
  label: ReactNode;
  value: number;
  display?: string;
  href?: string;
  hint?: string;
};

/** Lista słupków poziomych — jedna seria, wartość przy końcu. */
export function BarList({
  rows,
  empty = "Brak danych",
}: {
  rows: BarRow[];
  empty?: string;
}) {
  const max = Math.max(...rows.map((r) => r.value), 0);
  if (max === 0) return <p className="text-[13px] text-muted">{empty}</p>;
  return (
    <ul className="space-y-2.5">
      {rows.map((r) => {
        const inner = (
          <div
            className="grid grid-cols-[minmax(110px,180px)_1fr] items-center gap-3"
            title={r.hint ?? `${r.display ?? r.value}`}
          >
            <span className="truncate text-[13px]">{r.label}</span>
            <div className="relative flex h-[16px] items-center">
              <div
                className="h-full rounded-r-[4px] bg-ink"
                style={{
                  width: `${(r.value / max) * 85}%`,
                  minWidth: r.value > 0 ? 3 : 0,
                }}
              />
              <span className="pl-2 text-[12.5px] font-semibold tabular-nums">
                {r.display ?? r.value}
              </span>
            </div>
          </div>
        );
        return (
          <li key={r.key}>
            {r.href ? (
              <Link href={r.href} className="block hover:bg-surface-3">
                {inner}
              </Link>
            ) : (
              inner
            )}
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Kolumny tygodniowe: 8 tygodni, linia celu, bieżący tydzień w żółtym akcencie.
 * Wartości puste (brak danych) rysujemy jako kreskę, nie zero.
 */
export function WeekColumns({
  values,
  target,
  labels,
  format,
}: {
  values: (number | null)[];
  target: number;
  labels: string[];
  format: (v: number | null) => string;
}) {
  const max = Math.max(target, ...values.map((v) => v ?? 0), 1e-9);
  const targetAt = (target / max) * 100;
  return (
    <div
      className="relative flex h-[34px] items-end gap-[2px]"
      role="img"
      aria-label={`Ostatnie ${values.length} tygodni`}
    >
      <span
        className="absolute inset-x-0 border-t border-dashed border-muted/70"
        style={{ bottom: `${targetAt}%` }}
        aria-hidden="true"
      />
      {values.map((v, i) => {
        const current = i === values.length - 1;
        return (
          <span
            key={i}
            title={`${labels[i]}: ${format(v)}`}
            className={`relative flex-1 rounded-t-[2px] ${v === null ? "bg-transparent" : current ? "bg-accent" : "bg-ink"}`}
            style={{
              height:
                v === null
                  ? "2px"
                  : `${Math.max((v / max) * 100, v > 0 ? 6 : 2)}%`,
              borderTop: v === null ? "2px solid var(--line)" : undefined,
            }}
          />
        );
      })}
    </div>
  );
}
