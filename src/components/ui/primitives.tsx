import Link from "next/link";
import type { ReactNode } from "react";
import { KPI_STATUS_LABEL, formatKpiTarget, formatKpiValue, type KpiStatus } from "@/lib/kpi";
import type { KpiResult } from "@/server/services/metrics";

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="mb-7 flex flex-wrap items-end justify-between gap-4 border-b border-rule pb-5">
      <div className="max-w-3xl">
        {eyebrow && <p className="eyebrow mb-2">{eyebrow}</p>}
        <h1 className="text-[28px] leading-tight">{title}</h1>
        {description && <p className="mt-2 text-[14px] leading-relaxed text-ink-soft">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

export function Card({
  title,
  action,
  children,
  className = "",
  padded = true,
  description,
}: {
  title?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  padded?: boolean;
  description?: ReactNode;
}) {
  return (
    <section className={`rounded-[3px] border border-line bg-surface ${className}`}>
      {(title || action) && (
        <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-3.5">
          <div>
            {title && <h2 className="text-[15px]">{title}</h2>}
            {description && <p className="mt-0.5 text-[12.5px] text-muted">{description}</p>}
          </div>
          {action && <div className="flex shrink-0 items-center gap-2">{action}</div>}
        </div>
      )}
      <div className={padded ? "p-5" : ""}>{children}</div>
    </section>
  );
}

type Tone = "neutral" | "dark" | "accent" | "good" | "warn" | "crit" | "outline";

const PILL_TONE: Record<Tone, string> = {
  neutral: "bg-surface-2 text-ink",
  dark: "bg-ink text-white",
  accent: "bg-accent text-black",
  good: "bg-good-soft text-good",
  warn: "bg-warn-soft text-warn",
  crit: "bg-crit-soft text-crit",
  outline: "border border-line text-ink-soft",
};

export function Pill({ tone = "neutral", children, title }: { tone?: Tone; children: ReactNode; title?: string }) {
  return (
    <span
      title={title}
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-[2px] px-1.5 py-0.5 text-[11px] font-semibold ${PILL_TONE[tone]}`}
    >
      {children}
    </span>
  );
}

/** Segment klienta jako znacznik z literą — A i D neutralne, B i C (priorytet) czarne. */
export function SegmentTag({ segment, title }: { segment: string; title?: string }) {
  const priority = segment === "B" || segment === "C";
  return (
    <span
      title={title}
      className={`inline-flex h-5 w-5 items-center justify-center rounded-[2px] text-[11px] font-bold ${
        priority ? "bg-ink text-white" : "border border-ink text-ink"
      }`}
    >
      {segment}
    </span>
  );
}

const STATUS_ICON: Record<KpiStatus, string> = { GOOD: "✓", WARN: "!", CRIT: "✕", NONE: "–" };
const STATUS_TONE: Record<KpiStatus, Tone> = { GOOD: "good", WARN: "warn", CRIT: "crit", NONE: "outline" };

/** Status wskaźnika — zawsze ikona + etykieta, kolor tylko wzmacnia. */
export function StatusBadge({ status, compact = false }: { status: KpiStatus; compact?: boolean }) {
  return (
    <Pill tone={STATUS_TONE[status]} title={KPI_STATUS_LABEL[status]}>
      <span aria-hidden="true">{STATUS_ICON[status]}</span>
      {compact ? <span className="sr-only">{KPI_STATUS_LABEL[status]}</span> : KPI_STATUS_LABEL[status]}
    </Pill>
  );
}

const METER_FILL: Record<KpiStatus, string> = {
  GOOD: "bg-ink",
  WARN: "bg-warn",
  CRIT: "bg-crit",
  NONE: "bg-ramp-1",
};

/** Miernik: wypełnienie wobec celu, znacznik oczekiwanego tempa na torze. */
export function Meter({
  value,
  target,
  expected,
  status,
  label,
}: {
  value: number | null;
  target: number;
  expected?: number;
  status: KpiStatus;
  label: string;
}) {
  const max = Math.max(target, value ?? 0, 1e-9);
  const fill = value === null ? 0 : Math.min(100, (value / max) * 100);
  const marker = expected !== undefined && expected < target ? (expected / max) * 100 : null;
  return (
    <div
      className="relative h-1.5 w-full rounded-full bg-surface-2"
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value ?? undefined}
    >
      <div className={`h-full rounded-full ${METER_FILL[status]}`} style={{ width: `${fill}%` }} />
      {marker !== null && (
        <span
          className="absolute top-[-3px] h-3 w-[2px] bg-ink"
          style={{ left: `calc(${marker}% - 1px)` }}
          title="Oczekiwane tempo na dziś"
        />
      )}
      {target < max && (
        <span className="absolute top-[-3px] h-3 w-[2px] bg-muted" style={{ left: `calc(${(target / max) * 100}% - 1px)` }} />
      )}
    </div>
  );
}

/** Kafelek wskaźnika: etykieta, wartość, cel, miernik, status. */
export function KpiTile({
  kpi,
  href,
  compactLabel,
  hidePeriod = false,
}: {
  kpi: KpiResult;
  href?: string;
  compactLabel?: string;
  /** Okres podany już raz nad kafelkami (np. „tydzień 30 lis – 6 gru”). */
  hidePeriod?: boolean;
}) {
  const { def } = kpi;
  const footer = [
    hidePeriod ? null : kpi.period,
    kpi.detail,
    (def.kind === "CUMULATIVE" || def.kind === "BUILDUP") && kpi.expected < kpi.target
      ? `tempo: ${formatKpiValue(def.unit, kpi.expected)}`
      : null,
  ]
    .filter(Boolean)
    .join(" · ");
  const body = (
    <div className="flex h-full flex-col gap-2.5 rounded-[3px] border border-line bg-surface p-4 transition-colors hover:border-ink">
      <div className="flex items-start justify-between gap-2">
        <p className="text-[12.5px] font-medium leading-snug text-ink-soft">{compactLabel ?? def.label}</p>
        <StatusBadge status={kpi.status} compact />
      </div>
      <div className="flex items-baseline gap-2">
        <span className="text-[28px] font-semibold leading-none tracking-[-0.02em]">
          {formatKpiValue(def.unit, kpi.value)}
        </span>
        <span className="text-[12px] text-muted">cel {formatKpiTarget(def, kpi.target)}</span>
      </div>
      <Meter
        value={kpi.value}
        target={kpi.target}
        expected={def.kind === "CUMULATIVE" || def.kind === "BUILDUP" ? kpi.expected : undefined}
        status={kpi.status}
        label={def.label}
      />
      {footer && <p className="text-[11.5px] text-muted">{footer}</p>}
    </div>
  );
  return href ? (
    <Link href={href} className="block h-full">
      {body}
    </Link>
  ) : (
    body
  );
}

/** Siła źródła w segmencie: 3 = główne źródło, 0 = nie działa (jak na slajdzie 4). */
export function Dots({ value, muted = false }: { value: number; muted?: boolean }) {
  return (
    <span className="inline-flex gap-[3px]" role="img" aria-label={`${value} z 3`} title={`${value} z 3`}>
      {[1, 2, 3].map((i) => (
        <span
          key={i}
          className={`h-[9px] w-[9px] rounded-full ${
            i <= value ? (muted ? "bg-ramp-2" : "bg-ink") : "bg-surface-2"
          }`}
        />
      ))}
    </span>
  );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-[3px] border border-dashed border-line px-5 py-8 text-center">
      <p className="text-[14px] font-semibold">{title}</p>
      {children && <div className="mt-1.5 text-[13px] text-muted">{children}</div>}
    </div>
  );
}

/** Liczba z podpisem — dla prostych zestawień bez celu. */
export function Figure({ label, value, hint }: { label: string; value: ReactNode; hint?: ReactNode }) {
  return (
    <div>
      <p className="eyebrow">{label}</p>
      <p className="mt-1.5 text-[24px] font-semibold leading-none tracking-[-0.02em]">{value}</p>
      {hint && <p className="mt-1.5 text-[12px] text-muted">{hint}</p>}
    </div>
  );
}

export function Tabs({ items, active }: { items: { href: string; label: string; key: string }[]; active: string }) {
  return (
    <nav className="mb-6 flex flex-wrap gap-1 border-b border-line">
      {items.map((t) => (
        <Link
          key={t.key}
          href={t.href}
          className={`-mb-px border-b-2 px-3 py-2 text-[13px] font-semibold ${
            t.key === active ? "border-ink text-ink" : "border-transparent text-muted hover:text-ink"
          }`}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="eyebrow">{label}</dt>
      <dd className="mt-1 text-[13.5px]">{children}</dd>
    </div>
  );
}
