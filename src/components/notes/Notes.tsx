"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { FormDialogBody } from "@/components/ui/FormDialog";
import { readError, toast } from "@/components/ui/Toaster";

export type NoteItem = { id: string; body: string; author: string; at: string; canEdit: boolean };
export type NoteTarget = { activityId: string } | { opportunityId: string } | { clientId: string };

const NOTE_FIELD = { name: "body", label: "Notatka", type: "textarea" as const, required: true };

/** Pole „dodaj notatkę” — zapis bez otwierania okna. */
export function NoteComposer({ target, placeholder = "Dodaj notatkę…" }: { target: NoteTarget; placeholder?: string }) {
  const router = useRouter();
  const [body, setBody] = useState("");
  const [pending, setPending] = useState(false);

  async function save() {
    if (!body.trim()) return;
    setPending(true);
    try {
      const res = await fetch("/api/notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...target, body }),
      });
      if (!res.ok) {
        toast(await readError(res));
        return;
      }
      setBody("");
      toast("Notatka dodana", "ok");
      router.refresh();
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
      <textarea
        aria-label="Nowa notatka"
        value={body}
        onChange={(e) => setBody(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) void save();
        }}
        rows={2}
        placeholder={placeholder}
        className="field min-h-[60px] flex-1"
      />
      <button type="button" className="btn btn-secondary" disabled={pending || !body.trim()} onClick={() => void save()}>
        Dodaj
      </button>
    </div>
  );
}

/** Jedna notatka: treść, autor i czas; poprawia i usuwa autor albo zespół sprzedaży. */
export function NoteEntry({ note, compact = false }: { note: NoteItem; compact?: boolean }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);

  async function remove() {
    if (!window.confirm("Usunąć notatkę?")) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/notes/${note.id}`, { method: "DELETE" });
      if (!res.ok) {
        toast(await readError(res));
        return;
      }
      toast("Usunięto", "ok");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={`group ${compact ? "text-[12.5px]" : "text-[13px]"}`}>
      <p className="whitespace-pre-line leading-snug">{note.body}</p>
      <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11.5px] text-muted">
        <span>
          {note.author} · {note.at}
        </span>
        {note.canEdit && (
          <>
            <button type="button" className="hover:text-ink hover:underline" onClick={() => setEditing(true)}>
              popraw
            </button>
            <button type="button" className="hover:text-crit hover:underline" disabled={busy} onClick={() => void remove()}>
              usuń
            </button>
          </>
        )}
      </p>
      {editing && (
        <FormDialogBody
          title="Edycja notatki"
          fields={[NOTE_FIELD]}
          initial={{ body: note.body }}
          url={`/api/notes/${note.id}`}
          method="PATCH"
          submitLabel="Zapisz"
          successMessage="Zapisano"
          onClose={() => setEditing(false)}
        />
      )}
    </div>
  );
}

/** Okno „Nowa notatka” do aktywności (z listy). */
export function NoteDialog({ target, onClose }: { target: NoteTarget; onClose: () => void }) {
  const [key, id] = Object.entries(target)[0];
  return (
    <FormDialogBody
      title="Nowa notatka"
      fields={[{ name: key, type: "hidden" }, NOTE_FIELD]}
      initial={{ [key]: id }}
      url="/api/notes"
      method="POST"
      submitLabel="Dodaj"
      successMessage="Notatka dodana"
      onClose={onClose}
    />
  );
}

/** Małe menu „⋯” z akcjami rzadszymi niż edycja — zamyka się kliknięciem obok i klawiszem Esc. */
export function RowMenu({
  label = "Więcej",
  trigger = "⋯",
  items,
}: {
  label?: string;
  trigger?: ReactNode;
  items: { label: ReactNode; onClick: () => void; danger?: boolean }[];
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  return (
    <div ref={ref} className="relative">
      <button type="button" className="btn btn-ghost btn-sm" aria-label={label} aria-haspopup="menu" aria-expanded={open} title={label} onClick={() => setOpen((v) => !v)}>
        {trigger}
      </button>
      {open && (
        <ul role="menu" className="absolute right-0 z-20 mt-1 min-w-[160px] rounded-[3px] border border-ink bg-surface py-1 shadow-sm">
          {items.map((item, i) => (
            <li key={i} role="none">
              <button
                type="button"
                role="menuitem"
                className={`block w-full px-3 py-1.5 text-left text-[13px] hover:bg-surface-3 ${item.danger ? "text-crit" : ""}`}
                onClick={() => {
                  setOpen(false);
                  item.onClick();
                }}
              >
                {item.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
