"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Modal } from "@/components/ui/FormDialog";
import { readError, toast } from "@/components/ui/Toaster";
import { LOSS_FACTORS, LOSS_FACTOR_LABEL, WIN_FACTORS, WIN_FACTOR_LABEL } from "@/lib/domain";

type Outcome = "UMOWA" | "PRZEGRANA" | "REZYGNACJA";

const OUTCOMES: { key: Outcome; label: string; hint: string }[] = [
  { key: "UMOWA", label: "Umowa", hint: "Wygrana — zaliczka, płatności etapowe, Karta Projektu" },
  { key: "PRZEGRANA", label: "Przegrana", hint: "Zapisz czynniki i wnioski — wracają w przeglądzie kwartalnym" },
  { key: "REZYGNACJA", label: "Rezygnacja", hint: "Po bramce go/no-go albo z innego powodu — powód obowiązkowy" },
];

/** Zamknięcie szansy z polami zależnymi od wyniku. Reguły (np. umowa tylko po GO) pilnuje serwer. */
export function CloseDialog({
  opportunityId,
  financial,
  gateGo,
  suggested,
  value,
}: {
  opportunityId: string;
  financial: boolean;
  gateGo: boolean;
  suggested?: Outcome;
  value: number | null;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [outcome, setOutcome] = useState<Outcome>(suggested ?? (gateGo ? "UMOWA" : "PRZEGRANA"));
  const [factors, setFactors] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [amount, setAmount] = useState(value !== null ? String(value) : "");
  const [contract, setContract] = useState({ hasAdvance: false, hasStagedPayments: false, projectCardDone: false });
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const list = outcome === "UMOWA" ? WIN_FACTORS : LOSS_FACTORS;
  const labels: Record<string, string> = outcome === "UMOWA" ? WIN_FACTOR_LABEL : LOSS_FACTOR_LABEL;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setPending(true);
    setError(null);
    const body: Record<string, unknown> = { outcome, decisionNote: note || null };
    if (outcome === "UMOWA") {
      body.winFactors = factors;
      Object.assign(body, contract);
      if (financial) body.value = amount === "" ? null : Number(amount.replace(/\s/g, "").replace(",", "."));
    } else {
      body.lossFactors = factors;
    }
    try {
      const res = await fetch(`/api/opportunities/${opportunityId}/close`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        setError(await readError(res));
        return;
      }
      toast(outcome === "UMOWA" ? "Gratulacje — umowa zapisana" : "Szansa zamknięta", "ok");
      setOpen(false);
      router.refresh();
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <button type="button" className="btn btn-secondary" onClick={() => setOpen(true)}>
        Zamknij szansę
      </button>
      {open && (
        <Modal title="Zamknięcie szansy" onClose={() => setOpen(false)} wide>
          <form onSubmit={submit} className="space-y-5">
            <fieldset>
              <legend className="eyebrow mb-2">Wynik</legend>
              <div className="grid gap-2 sm:grid-cols-3">
                {OUTCOMES.map((o) => {
                  const disabled = o.key === "UMOWA" && !gateGo;
                  return (
                    <label
                      key={o.key}
                      className={`flex cursor-pointer flex-col rounded-[2px] border p-3 ${
                        outcome === o.key ? "border-ink bg-accent" : "border-line hover:border-ink"
                      } ${disabled ? "cursor-not-allowed opacity-50" : ""}`}
                    >
                      <span className="flex items-center gap-2 text-[14px] font-semibold">
                        <input
                          type="radio"
                          name="outcome"
                          className="accent-black"
                          checked={outcome === o.key}
                          disabled={disabled}
                          onChange={() => {
                            setOutcome(o.key);
                            setFactors([]);
                          }}
                        />
                        {o.label}
                      </span>
                      <span className="mt-1 text-[11.5px] leading-snug text-ink-soft">
                        {disabled ? "Wymaga decyzji GO na karcie go/no-go" : o.hint}
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>

            {outcome !== "REZYGNACJA" && (
              <fieldset>
                <legend className="eyebrow mb-2">{outcome === "UMOWA" ? "Co zdecydowało o wygranej" : "Dlaczego przegraliśmy"}</legend>
                <div className="grid gap-1.5 sm:grid-cols-2">
                  {list.map((f) => (
                    <label key={f} className="flex items-start gap-2 text-[13px]">
                      <input
                        type="checkbox"
                        className="mt-0.5 h-4 w-4 accent-black"
                        checked={factors.includes(f)}
                        onChange={(e) => setFactors((s) => (e.target.checked ? [...s, f] : s.filter((x) => x !== f)))}
                      />
                      {labels[f]}
                    </label>
                  ))}
                </div>
              </fieldset>
            )}

            {outcome === "UMOWA" && (
              <fieldset className="grid gap-3 sm:grid-cols-2">
                <legend className="eyebrow mb-2">Warunki umowy</legend>
                {financial && (
                  <div className="sm:col-span-2">
                    <label htmlFor="close-value" className="eyebrow mb-1.5 block">
                      Honorarium netto z umowy (PLN)
                    </label>
                    <input id="close-value" className="field" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
                  </div>
                )}
                {(
                  [
                    ["hasAdvance", "Zaliczka"],
                    ["hasStagedPayments", "Płatności etapowe"],
                    ["projectCardDone", "Karta Projektu przygotowana"],
                  ] as const
                ).map(([k, label]) => (
                  <label key={k} className="flex items-center gap-2 text-[13px]">
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-black"
                      checked={contract[k]}
                      onChange={(e) => setContract((c) => ({ ...c, [k]: e.target.checked }))}
                    />
                    {label}
                  </label>
                ))}
              </fieldset>
            )}

            <div>
              <label htmlFor="close-note" className="eyebrow mb-1.5 block">
                {outcome === "REZYGNACJA" ? "Powód rezygnacji *" : outcome === "PRZEGRANA" ? "Wnioski" : "Notatka"}
              </label>
              <textarea
                id="close-note"
                className="field"
                rows={3}
                required={outcome === "REZYGNACJA"}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </div>

            {error && (
              <p role="alert" className="rounded-[2px] border border-crit bg-crit-soft px-3 py-2 text-[13px]">
                <span className="mr-1.5 font-bold text-crit">✕</span>
                {error}
              </p>
            )}

            <div className="flex justify-end gap-2 border-t border-line pt-4">
              <button type="button" className="btn btn-ghost" onClick={() => setOpen(false)}>
                Anuluj
              </button>
              <button type="submit" className="btn btn-primary" disabled={pending}>
                {pending ? "Zapisywanie…" : "Zamknij szansę"}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
