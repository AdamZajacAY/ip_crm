import type { ReactNode } from "react";
import { FormDialog } from "@/components/ui/FormDialog";
import { daysUntil } from "@/lib/format";
import { activityFields, type FormOptions } from "@/lib/forms";
import { plural } from "@/lib/text";
import type { ContactStats } from "@/server/activityStats";

/** Pasek wskaźników kontaktu na karcie firmy i leada. Stan zawsze ikoną i słowem, nie samym kolorem. */
export function ContactStrip({ stats, extra }: { stats: ContactStats; extra?: { label: string; value: ReactNode; hint?: ReactNode } }) {
  const ago = stats.lastContactAt ? -(daysUntil(stats.lastContactAt) ?? 0) : null;
  const tiles: { label: string; value: ReactNode; hint?: ReactNode; warn?: boolean }[] = [
    {
      label: "Spotkania",
      value: stats.meetingsDone,
      hint: stats.meetingsPlanned ? `odbyte · ${stats.meetingsPlanned} zaplanowane` : "odbyte",
    },
    { label: "Telefony", value: stats.callsDone, hint: stats.callsPlanned ? `odbyte · ${stats.callsPlanned} zaplanowane` : "odbyte" },
    {
      label: "Zadania otwarte",
      value: stats.tasksOpen,
      hint: stats.overdue ? `✕ ${stats.overdue} po terminie` : "wszystko w terminie",
      warn: stats.overdue > 0,
    },
    {
      label: "Ostatni kontakt",
      value: ago === null ? "—" : ago <= 0 ? "dziś" : `${ago} ${plural(ago, "dzień", "dni", "dni")}`,
      hint: ago === null ? "brak odbytego spotkania i telefonu" : "temu · spotkanie lub telefon",
    },
    ...(extra ? [extra] : []),
  ];
  return (
    <section className="mb-6 rounded-[3px] border border-line bg-surface">
      <div className="grid grid-cols-2 divide-line sm:grid-cols-3 lg:grid-cols-6 lg:divide-x">
        {tiles.map((t) => (
          <div key={t.label} className="px-4 py-3">
            <p className="eyebrow">{t.label}</p>
            <p className="mt-1 text-[20px] font-semibold leading-none tracking-[-0.02em]">{t.value}</p>
            {t.hint && <p className={`mt-1 text-[11.5px] ${t.warn ? "font-semibold text-crit" : "text-muted"}`}>{t.hint}</p>}
          </div>
        ))}
        <div className="col-span-2 px-4 py-3 sm:col-span-3 lg:col-span-1">
          <p className="eyebrow">Następny krok</p>
          {stats.next ? (
            <>
              <p className={`mt-1 text-[13px] font-semibold leading-snug ${stats.next.overdue ? "text-crit" : ""}`}>
                {stats.next.overdue && <span aria-hidden="true">✕ </span>}
                {stats.next.label}
              </p>
              <p className="mt-0.5 text-[11.5px] text-muted">
                {stats.next.when}
                {stats.next.overdue ? " · po terminie" : ""}
              </p>
            </>
          ) : (
            <p className="mt-1 text-[13px] font-semibold text-warn">! brak — zaplanuj</p>
          )}
        </div>
      </div>
    </section>
  );
}

/** Szybkie dodanie zadania, spotkania i telefonu w kontekście firmy albo leada — krótki formularz. */
export function QuickAdd({
  options,
  salesWriter,
  fixed,
  initial,
}: {
  options: FormOptions;
  salesWriter: boolean;
  fixed: Record<string, string>;
  initial: Record<string, string>;
}) {
  const kinds = [
    { kind: "ZADANIE", label: "Zadanie", title: "Nowe zadanie" },
    { kind: "SPOTKANIE", label: "Spotkanie", title: "Nowe spotkanie" },
    { kind: "ROZMOWA", label: "Telefon", title: "Nowy telefon" },
  ] as const;
  return (
    <div className="flex flex-wrap gap-1.5">
      {kinds.map((k) => (
        <FormDialog
          key={k.kind}
          title={k.title}
          trigger={`+ ${k.label}`}
          triggerSize="sm"
          triggerVariant="secondary"
          fields={activityFields(options, { fixed, salesWriter, kind: k.kind })}
          initial={{ ...initial, kind: k.kind }}
          url="/api/activities"
          successMessage="Dodano"
        />
      ))}
    </div>
  );
}
