"use client";

import { toast } from "@/components/ui/Toaster";

/** Tekst do skopiowania jednym kliknięciem (klauzule, szablony wiadomości). */
export function CopyText({ text, label = "Kopiuj" }: { text: string; label?: string }) {
  return (
    <div className="space-y-2">
      <p className="whitespace-pre-wrap rounded-[2px] border border-line bg-bg px-3 py-2.5 text-[12.5px] leading-relaxed text-ink-soft">{text}</p>
      <button
        type="button"
        className="btn btn-secondary btn-sm"
        onClick={() => navigator.clipboard.writeText(text).then(() => toast("Skopiowano", "ok"))}
      >
        {label}
      </button>
    </div>
  );
}
