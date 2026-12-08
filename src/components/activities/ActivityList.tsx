"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { NoteDialog, NoteEntry, RowMenu, type NoteItem } from "@/components/notes/Notes";
import { FormDialogBody, type FormValues } from "@/components/ui/FormDialog";
import { readError, toast } from "@/components/ui/Toaster";
import { activityFields, type FormOptions } from "@/lib/forms";

export type ActivityItem = {
  id: string;
  kind: string;
  kindLabel: string;
  title: string;
  description: string | null;
  outcome: string | null;
  when: string;
  location: string | null;
  done: boolean;
  overdue: boolean;
  newContact: boolean;
  /** „co tydzień do 31.03.2027” albo null */
  recurrence: string | null;
  archived: boolean;
  notes: NoteItem[];
  owner: string;
  context: { label: string; href: string | null }[];
  canEdit: boolean;
  initial: FormValues;
  fixed: Record<string, string>;
};

const shortDay = (iso: string) =>
  new Date(iso).toLocaleDateString("pl-PL", { timeZone: "Europe/Warsaw", day: "numeric", month: "short", weekday: "short" });

/**
 * Lista aktywności: odhaczenie „zrobione”, edycja, notatki, archiwum i usunięcie — bez
 * przeładowania strony. Odhaczenie zadania cyklicznego tworzy następne wystąpienie.
 */
export function ActivityList({
  items,
  options,
  salesWriter,
  empty = "Brak aktywności.",
  showContext = true,
}: {
  items: ActivityItem[];
  options: FormOptions;
  salesWriter: boolean;
  empty?: string;
  showContext?: boolean;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState<ActivityItem | null>(null);
  const [noting, setNoting] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  async function request(id: string, method: "PATCH" | "DELETE", body?: Record<string, unknown>, okMsg?: string) {
    setBusy(id);
    try {
      const res = await fetch(`/api/activities/${id}`, {
        method,
        headers: { "Content-Type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      if (!res.ok) {
        toast(await readError(res));
        return;
      }
      const data = (await res.json().catch(() => null)) as { next?: { dueAt: string | null } | null } | null;
      if (data?.next?.dueAt) toast(`${okMsg ?? "Zapisano"} · następne: ${shortDay(data.next.dueAt)}`, "ok");
      else if (okMsg) toast(okMsg, "ok");
      router.refresh();
    } finally {
      setBusy(null);
    }
  }

  if (!items.length) return <p className="py-2 text-[13px] text-muted">{empty}</p>;

  return (
    <>
      <ul className="divide-y divide-line">
        {items.map((a) => (
          <li key={a.id} className={`flex gap-3 py-3 ${a.archived ? "opacity-70" : ""}`}>
            <input
              type="checkbox"
              aria-label={a.done ? "Oznacz jako niezrobione" : "Oznacz jako zrobione"}
              title={a.done ? "Zrobione — kliknij, aby cofnąć" : "Oznacz jako zrobione"}
              className="mt-1 h-4 w-4 shrink-0 accent-black"
              checked={a.done}
              disabled={!a.canEdit || a.archived || busy === a.id}
              onChange={(e) => request(a.id, "PATCH", { completed: e.target.checked }, e.target.checked ? "Zrobione" : undefined)}
            />
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px]">
                <span className="font-semibold uppercase tracking-[0.06em]">{a.kindLabel}</span>
                <span className={a.overdue ? "font-semibold text-crit" : "text-muted"}>
                  {a.overdue && <span aria-hidden="true">✕ </span>}
                  {a.when}
                  {a.overdue && " · po terminie"}
                </span>
                {a.recurrence && (
                  <span className="rounded-[2px] border border-line px-1 font-semibold text-ink-soft" title="Zadanie cykliczne">
                    <span aria-hidden="true">↻ </span>
                    {a.recurrence}
                  </span>
                )}
                {a.newContact && <span className="rounded-[2px] bg-accent px-1 font-semibold text-black">nowy kontakt</span>}
                {a.archived && <span className="rounded-[2px] bg-surface-2 px-1 font-semibold">archiwum</span>}
              </p>
              <p className={`mt-0.5 text-[13.5px] font-semibold leading-snug ${a.done ? "text-muted line-through decoration-1" : ""}`}>
                {a.title}
              </p>
              {showContext && a.context.length > 0 && (
                <p className="mt-0.5 text-[12px] text-ink-soft">
                  {a.context.map((c, i) => (
                    <span key={i}>
                      {i > 0 && <span className="text-muted"> · </span>}
                      {c.href ? (
                        <Link href={c.href} className="hover:underline">
                          {c.label}
                        </Link>
                      ) : (
                        c.label
                      )}
                    </span>
                  ))}
                </p>
              )}
              {a.description && <p className="mt-1 whitespace-pre-line text-[12.5px] text-ink-soft">{a.description}</p>}
              {a.outcome && <p className="mt-1 whitespace-pre-line border-l-2 border-accent pl-2 text-[12.5px]">{a.outcome}</p>}
              {a.notes.length > 0 && (
                <div className="mt-2 space-y-2 border-l-2 border-line pl-2.5">
                  {a.notes.map((n) => (
                    <NoteEntry key={n.id} note={n} compact />
                  ))}
                </div>
              )}
              <p className="mt-1 text-[11.5px] text-muted">
                {a.owner}
                {a.location ? ` · ${a.location}` : ""}
              </p>
            </div>
            {a.canEdit && (
              <div className="flex shrink-0 items-start gap-1">
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setNoting(a.id)}>
                  Notatka
                </button>
                {!a.archived && (
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditing(a)}>
                    Edytuj
                  </button>
                )}
                <RowMenu
                  items={[
                    a.archived
                      ? { label: "Przywróć z archiwum", onClick: () => void request(a.id, "PATCH", { archived: false }, "Przywrócono") }
                      : {
                          label: a.recurrence && !a.done ? "Archiwizuj (kończy serię)" : "Archiwizuj",
                          onClick: () => void request(a.id, "PATCH", { archived: true }, "W archiwum"),
                        },
                    {
                      label: "Usuń",
                      danger: true,
                      onClick: () => window.confirm("Usunąć tę aktywność razem z notatkami?") && void request(a.id, "DELETE", undefined, "Usunięto"),
                    },
                  ]}
                />
              </div>
            )}
          </li>
        ))}
      </ul>
      {editing && (
        <FormDialogBody
          title="Edycja aktywności"
          fields={activityFields(options, { fixed: editing.fixed, salesWriter })}
          initial={editing.initial}
          url={`/api/activities/${editing.id}`}
          method="PATCH"
          submitLabel="Zapisz"
          successMessage="Zapisano"
          onClose={() => setEditing(null)}
        />
      )}
      {noting && <NoteDialog target={{ activityId: noting }} onClose={() => setNoting(null)} />}
    </>
  );
}
