"use client";

import { useEffect, useState } from "react";

type Toast = { id: number; message: string; tone: "error" | "ok" };

/** Komunikaty po akcjach — jedno miejsce na błędy z API (np. bramka go/no-go). */
export function toast(message: string, tone: Toast["tone"] = "error") {
  window.dispatchEvent(new CustomEvent("ip-toast", { detail: { message, tone } }));
}

export function Toaster() {
  const [items, setItems] = useState<Toast[]>([]);

  useEffect(() => {
    let seq = 0;
    const onToast = (e: Event) => {
      const { message, tone } = (e as CustomEvent<{ message: string; tone: Toast["tone"] }>).detail;
      const id = ++seq;
      setItems((list) => [...list, { id, message, tone }]);
      setTimeout(() => setItems((list) => list.filter((t) => t.id !== id)), 6000);
    };
    window.addEventListener("ip-toast", onToast);
    return () => window.removeEventListener("ip-toast", onToast);
  }, []);

  return (
    <div className="pointer-events-none fixed bottom-5 right-5 z-[60] flex max-w-sm flex-col gap-2" aria-live="polite">
      {items.map((t) => (
        <div
          key={t.id}
          role="status"
          className={`pointer-events-auto rounded-[3px] border px-4 py-3 text-[13px] shadow-sm ${
            t.tone === "error" ? "border-crit bg-surface text-ink" : "border-ink bg-surface text-ink"
          }`}
        >
          <span className={`mr-2 font-bold ${t.tone === "error" ? "text-crit" : ""}`} aria-hidden="true">
            {t.tone === "error" ? "✕" : "✓"}
          </span>
          {t.message}
        </div>
      ))}
    </div>
  );
}

/** Czytelny komunikat z odpowiedzi błędu API (szczegóły Zod albo `error`). */
export async function readError(res: Response, fallback = "Nie udało się zapisać"): Promise<string> {
  const body = await res.json().catch(() => ({}));
  if (Array.isArray(body.details) && body.details.length) {
    return body.details
      .map((d: { message: string; path?: (string | number)[] }) => (d.path?.length ? `${d.path.join(".")}: ` : "") + d.message)
      .join(" · ");
  }
  return body.error ?? fallback;
}
