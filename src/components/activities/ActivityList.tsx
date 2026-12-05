"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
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
  owner: string;
  context: { label: string; href: string | null }[];
  canEdit: boolean;
  initial: FormValues;
  fixed: Record<string, string>;
};

/** Lista aktywności: odhaczenie „zrobione", edycja, usunięcie — bez przeładowania strony. */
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
  const [busy, setBusy] = useState<string | null>(null);

  async function request(id: string, method: "PATCH" | "DELETE", body?: unknown, okMsg?: string) {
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
      if (okMsg) toast(okMsg, "ok");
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
          <li key={a.id} className="flex gap-3 py-3">
            <input
              type="checkbox"
              aria-label={a.done ? "Oznacz jako niezrobione" : "Oznacz jako zrobione"}
              title={a.done ? "Zrobione — kliknij, aby cofnąć" : "Oznacz jako zrobione"}
              className="mt-1 h-4 w-4 shrink-0 accent-black"
              checked={a.done}
              disabled={!a.canEdit || busy === a.id}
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
                {a.newContact && <span className="rounded-[2px] bg-accent px-1 font-semibold text-black">nowy kontakt</span>}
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
              {a.outcome && (
                <p className="mt-1 whitespace-pre-line border-l-2 border-accent pl-2 text-[12.5px]">{a.outcome}</p>
              )}
              <p className="mt-1 text-[11.5px] text-muted">
                {a.owner}
                {a.location ? ` · ${a.location}` : ""}
              </p>
            </div>
            {a.canEdit && (
              <div className="flex shrink-0 items-start gap-1">
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditing(a)}>
                  Edytuj
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  aria-label="Usuń"
                  title="Usuń"
                  disabled={busy === a.id}
                  onClick={() => window.confirm("Usunąć tę aktywność?") && request(a.id, "DELETE", undefined, "Usunięto")}
                >
                  ✕
                </button>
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
    </>
  );
}
