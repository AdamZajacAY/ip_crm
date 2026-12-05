"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { readError, toast } from "@/components/ui/Toaster";

type SyncResponse = { status: "ZAKTUALIZOWANO" | "BEZ_ZMIAN" | "POMINIETO"; fileName?: string };

async function runSync(year: number, body: { force?: boolean; auto?: boolean }) {
  return fetch("/api/finance/drive/sync", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ year, ...body }),
  });
}

/** Wskazanie pliku na Dysku Google i ręczna synchronizacja. */
export function DrivePanel({
  year,
  link,
  keepNames: initialKeepNames,
  configured,
  connected,
}: {
  year: number;
  link: string;
  keepNames: boolean;
  configured: boolean;
  connected: boolean;
}) {
  const router = useRouter();
  const [value, setValue] = useState(link);
  const [keepNames, setKeepNames] = useState(initialKeepNames);
  const [pending, setPending] = useState<null | "save" | "sync" | "remove">(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setPending("save");
    try {
      const res = await fetch("/api/finance/drive", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ year, link: value, keepNames }),
      });
      if (!res.ok) {
        toast(await readError(res));
        return;
      }
      toast("Zapisano plik na Dysku", "ok");
      if (configured) await sync(true);
      router.refresh();
    } finally {
      setPending(null);
    }
  }

  async function sync(force: boolean) {
    setPending("sync");
    try {
      const res = await runSync(year, { force });
      if (!res.ok) {
        toast(await readError(res, "Synchronizacja nie powiodła się"));
        router.refresh();
        return;
      }
      const data = (await res.json()) as SyncResponse;
      toast(
        data.status === "ZAKTUALIZOWANO"
          ? `Zaktualizowano budżet z pliku „${data.fileName}”`
          : data.status === "BEZ_ZMIAN"
            ? "Plik na Dysku się nie zmienił"
            : "Synchronizacja już trwa",
        "ok",
      );
      router.refresh();
    } finally {
      setPending(null);
    }
  }

  async function remove() {
    if (!window.confirm("Odłączyć plik z Dysku? Dane budżetu w CRM zostaną bez zmian.")) return;
    setPending("remove");
    try {
      const res = await fetch(`/api/finance/drive?rok=${year}`, { method: "DELETE" });
      if (!res.ok) toast(await readError(res));
      else toast("Odłączono plik z Dysku", "ok");
      router.refresh();
    } finally {
      setPending(null);
    }
  }

  return (
    <form onSubmit={save} className="space-y-4">
      <div>
        <label htmlFor="drive-link" className="eyebrow mb-1.5 block">
          Link do arkusza budżetu {year} na Dysku Google
        </label>
        <input
          id="drive-link"
          className="field"
          placeholder="https://docs.google.com/spreadsheets/d/…"
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
        <p className="mt-1 text-[12px] text-muted">Arkusz Google albo plik .xlsx w tym samym układzie co import ręczny.</p>
      </div>
      <label className="flex items-start gap-2.5 text-[13.5px]">
        <input type="checkbox" className="mt-0.5 h-4 w-4 accent-black" checked={keepNames} onChange={(e) => setKeepNames(e.target.checked)} />
        <span>
          Zachowaj imiona i nazwiska z zakładki „Zespół”
          <span className="block text-[12px] text-muted">Domyślnie „Osoba 1, Osoba 2…”.</span>
        </span>
      </label>
      <div className="flex flex-wrap gap-2">
        <button type="submit" className="btn btn-primary" disabled={!value.trim() || pending !== null}>
          {pending === "save" ? "Zapisuję…" : connected ? "Zapisz zmiany" : "Połącz plik"}
        </button>
        {connected && configured && (
          <>
            <button type="button" className="btn btn-secondary" disabled={pending !== null} onClick={() => sync(false)}>
              {pending === "sync" ? "Synchronizuję…" : "Synchronizuj teraz"}
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              disabled={pending !== null}
              onClick={() => sync(true)}
              title="Wczytaj ponownie, nawet jeśli plik się nie zmienił"
            >
              Wczytaj ponownie
            </button>
          </>
        )}
        {connected && (
          <button type="button" className="btn btn-ghost" disabled={pending !== null} onClick={remove}>
            Odłącz
          </button>
        )}
      </div>
    </form>
  );
}

/**
 * Automatyczna synchronizacja przy otwarciu modułu: serwer sam pomija ją, jeśli
 * ostatnia była mniej niż godzinę temu albo plik na Dysku się nie zmienił.
 * Po imporcie odświeża stronę, żeby pokazać nowe liczby.
 */
export function AutoSync({ year }: { year: number }) {
  const router = useRouter();
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    runSync(year, { auto: true })
      .then(async (res) => {
        if (!res.ok) return;
        const data = (await res.json()) as SyncResponse;
        if (data.status === "ZAKTUALIZOWANO") {
          toast(`Budżet zaktualizowany z Dysku Google („${data.fileName}”)`, "ok");
          router.refresh();
        }
      })
      .catch(() => {});
  }, [year, router]);
  return null;
}
