"use client";

import { useState } from "react";
import { readError, toast } from "@/components/ui/Toaster";
import { formatDate } from "@/lib/format";

/**
 * Lista wykluczeń trzyma tylko skróty adresów — sprawdzić można konkretny e-mail,
 * np. zanim ktoś doda osobę z nowego źródła albo gdy osoba sama wróciła i wyraziła zgodę.
 */
export function SuppressionCheck({ canRemove }: { canRemove: boolean }) {
  const [email, setEmail] = useState("");
  const [result, setResult] = useState<{ listed: boolean; reason: string | null; since: string | null } | null>(null);
  const [pending, setPending] = useState(false);

  async function call(action: "check" | "remove") {
    setPending(true);
    try {
      const res = await fetch("/api/privacy/suppression", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, action }),
      });
      if (!res.ok) return toast(await readError(res, "Nie udało się"));
      const data = await res.json();
      if (action === "remove") {
        toast("Zdjęto z listy wykluczeń", "ok");
        setResult({ listed: false, reason: null, since: null });
      } else setResult(data);
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <input
          type="email"
          className="field max-w-[300px]"
          placeholder="adres@firma.pl"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            setResult(null);
          }}
          aria-label="Adres e-mail do sprawdzenia"
        />
        <button type="button" className="btn btn-secondary" disabled={pending || !email.includes("@")} onClick={() => call("check")}>
          Sprawdź
        </button>
      </div>
      {result &&
        (result.listed ? (
          <div className="flex flex-wrap items-center gap-3 text-[13px]">
            <span className="font-semibold text-crit">
              ✕ Na liście — {result.reason === "SPRZECIW" ? "sprzeciw" : "żądanie usunięcia"} od {formatDate(result.since)}
            </span>
            {canRemove && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                disabled={pending}
                onClick={() => {
                  if (window.confirm("Zdjąć adres z listy wykluczeń? Rób to tylko wtedy, gdy osoba sama wyraziła zgodę na kontakt.")) call("remove");
                }}
              >
                Zdejmij z listy
              </button>
            )}
          </div>
        ) : (
          <p className="text-[13px] font-semibold text-good">✓ Adresu nie ma na liście wykluczeń</p>
        ))}
    </div>
  );
}
