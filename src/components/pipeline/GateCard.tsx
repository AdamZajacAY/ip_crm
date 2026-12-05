"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { readError, toast } from "@/components/ui/Toaster";
import {
  GATE_BOARD_THRESHOLD,
  GATE_CRITERIA,
  GATE_GO_THRESHOLD,
  GATE_MAX,
  gateBand,
  type GateDecision,
} from "@/lib/domain";

export type GateCardData = {
  scores: Record<string, number>;
  notes: string | null;
  assessedAt: string;
  assessedBy: string | null;
  boardDecision: string | null;
  boardNote: string | null;
  boardDecidedBy: string | null;
  boardDecidedAt: string | null;
} | null;

const BAND: Record<GateDecision, { icon: string; cls: string; text: string }> = {
  GO: { icon: "✓", cls: "bg-good-soft text-good border-good", text: "GO — przygotowujemy ofertę" },
  ZARZAD: { icon: "!", cls: "bg-warn-soft text-warn border-warn", text: "8–11 pkt — decyzja zarządu" },
  NO_GO: { icon: "✕", cls: "bg-crit-soft text-crit border-crit", text: "Poniżej 8 — rezygnacja z powodem w CRM" },
};

/**
 * Karta go/no-go — jedna bramka przed ofertą dla obu ścieżek.
 * Suma i pasmo liczone na żywo; zapis i decyzję zarządu waliduje serwer.
 */
export function GateCard({
  opportunityId,
  card,
  canEdit,
  canBoard,
  closed,
  dateLabel,
}: {
  opportunityId: string;
  card: GateCardData;
  canEdit: boolean;
  canBoard: boolean;
  closed: boolean;
  dateLabel: { assessed: string | null; board: string | null };
}) {
  const router = useRouter();
  const [scores, setScores] = useState<Record<string, number | undefined>>(() => ({ ...(card?.scores ?? {}) }));
  const [notes, setNotes] = useState(card?.notes ?? "");
  const [boardNote, setBoardNote] = useState("");
  const [pending, setPending] = useState(false);

  const scored = GATE_CRITERIA.filter((c) => typeof scores[c.key] === "number").length;
  const complete = scored === GATE_CRITERIA.length;
  const total = GATE_CRITERIA.reduce((s, c) => s + (scores[c.key] ?? 0), 0);
  const band = complete ? gateBand(total) : null;

  const savedTotal = card ? GATE_CRITERIA.reduce((s, c) => s + (card.scores[c.key] ?? 0), 0) : null;
  const savedBand = savedTotal !== null ? gateBand(savedTotal) : null;
  const dirty = useMemo(
    () => !card || GATE_CRITERIA.some((c) => card.scores[c.key] !== scores[c.key]) || (card.notes ?? "") !== notes,
    [card, scores, notes],
  );
  const editable = canEdit && !closed;

  async function send(url: string, method: "PUT" | "POST", body: unknown, okMsg: string) {
    setPending(true);
    try {
      const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (!res.ok) {
        toast(await readError(res));
        return;
      }
      toast(okMsg, "ok");
      router.refresh();
    } finally {
      setPending(false);
    }
  }

  return (
    <div>
      <ol className="space-y-3.5">
        {GATE_CRITERIA.map((c, i) => (
          <li key={c.key}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[13px] font-semibold leading-snug">
                  {i + 1}. {c.label}
                </p>
                <p className="text-[11.5px] leading-snug text-muted">{c.hint}</p>
              </div>
              <div className="flex shrink-0 overflow-hidden rounded-[2px] border border-ink" role="radiogroup" aria-label={c.label}>
                {[0, 1, 2, 3].map((v) => {
                  const active = scores[c.key] === v;
                  return (
                    <button
                      key={v}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      disabled={!editable}
                      onClick={() => setScores((s) => ({ ...s, [c.key]: v }))}
                      className={`h-7 w-7 border-l border-ink text-[12.5px] font-semibold first:border-l-0 ${
                        active ? "bg-ink text-white" : "bg-surface hover:bg-accent disabled:hover:bg-surface"
                      }`}
                    >
                      {v}
                    </button>
                  );
                })}
              </div>
            </div>
          </li>
        ))}
      </ol>

      <div className="mt-5 border-t border-rule pt-4">
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="eyebrow">Suma</p>
            <p className="mt-1 text-[30px] font-semibold leading-none tabular-nums">
              {total}
              <span className="text-[15px] font-normal text-muted"> / {GATE_MAX}</span>
            </p>
          </div>
          <p className="text-right text-[11.5px] leading-relaxed text-muted">
            ≥ {GATE_GO_THRESHOLD} GO
            <br />
            {GATE_BOARD_THRESHOLD}–{GATE_GO_THRESHOLD - 1} zarząd
            <br />
            &lt; {GATE_BOARD_THRESHOLD} rezygnacja
          </p>
        </div>
        {/* Skala progów: pozycja sumy na osi 0–18 */}
        <div className="relative mt-3 h-2 rounded-full bg-surface-2" aria-hidden="true">
          <span className="absolute inset-y-0 rounded-l-full bg-crit-soft" style={{ left: 0, width: `${(GATE_BOARD_THRESHOLD / GATE_MAX) * 100}%` }} />
          <span
            className="absolute inset-y-0 bg-warn-soft"
            style={{ left: `${(GATE_BOARD_THRESHOLD / GATE_MAX) * 100}%`, width: `${((GATE_GO_THRESHOLD - GATE_BOARD_THRESHOLD) / GATE_MAX) * 100}%` }}
          />
          <span
            className="absolute inset-y-0 rounded-r-full bg-good-soft"
            style={{ left: `${(GATE_GO_THRESHOLD / GATE_MAX) * 100}%`, right: 0 }}
          />
          <span className="absolute -top-1 h-4 w-[3px] rounded-[1px] bg-ink" style={{ left: `calc(${(total / GATE_MAX) * 100}% - 1.5px)` }} />
        </div>
        {band ? (
          <p className={`mt-3 flex items-center gap-2 rounded-[2px] border px-3 py-2 text-[13px] font-semibold ${BAND[band].cls}`}>
            <span aria-hidden="true">{BAND[band].icon}</span>
            {BAND[band].text}
          </p>
        ) : (
          <p className="mt-3 text-[12.5px] text-muted">
            Oceniono {scored} z {GATE_CRITERIA.length} kryteriów.
          </p>
        )}
      </div>

      {editable && (
        <div className="mt-4 space-y-2">
          <label htmlFor="gate-notes" className="eyebrow block">
            Uzasadnienie i ryzyka
          </label>
          <textarea id="gate-notes" className="field" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11.5px] text-muted">
              {dirty && card ? "Niezapisane zmiany · zmiana sumy kasuje decyzję zarządu" : ""}
            </span>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={!complete || !dirty || pending}
              onClick={() => send(`/api/opportunities/${opportunityId}/gate`, "PUT", { scores, notes }, "Karta zapisana")}
            >
              {card ? "Zapisz kartę" : "Zapisz ocenę"}
            </button>
          </div>
        </div>
      )}

      {card && (
        <div className="mt-4 space-y-3 border-t border-line pt-3 text-[12px] text-muted">
          <p>
            Pierwsza ocena: {dateLabel.assessed}
            {card.assessedBy ? ` · ${card.assessedBy}` : ""}
          </p>
          {!editable && card.notes && <p className="whitespace-pre-line text-ink-soft">{card.notes}</p>}

          {savedBand === "ZARZAD" && card.boardDecision && (
            <p className="text-[13px] text-ink">
              <span className={`mr-1.5 font-bold ${card.boardDecision === "GO" ? "text-good" : "text-crit"}`}>
                {card.boardDecision === "GO" ? "✓" : "✕"}
              </span>
              Zarząd: <strong>{card.boardDecision === "GO" ? "GO" : "rezygnacja"}</strong>
              {card.boardDecidedBy ? ` · ${card.boardDecidedBy}` : ""}
              {dateLabel.board ? `, ${dateLabel.board}` : ""}
              {card.boardNote && <span className="mt-1 block whitespace-pre-line text-[12.5px] text-ink-soft">{card.boardNote}</span>}
            </p>
          )}

          {savedBand === "ZARZAD" && !card.boardDecision && !closed && !dirty && (
            canBoard ? (
              <div className="space-y-2 rounded-[2px] border border-warn bg-warn-soft p-3">
                <p className="text-[13px] font-semibold text-ink">
                  <span className="mr-1 text-warn">!</span>Decyzja zarządu
                </p>
                <textarea
                  className="field"
                  rows={2}
                  placeholder="Uzasadnienie decyzji"
                  value={boardNote}
                  onChange={(e) => setBoardNote(e.target.value)}
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={pending}
                    onClick={() => send(`/api/opportunities/${opportunityId}/board`, "POST", { decision: "GO", note: boardNote }, "Zarząd: GO")}
                  >
                    ✓ GO
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={pending}
                    onClick={() =>
                      send(`/api/opportunities/${opportunityId}/board`, "POST", { decision: "NO_GO", note: boardNote }, "Zarząd: rezygnacja")
                    }
                  >
                    ✕ Rezygnacja
                  </button>
                </div>
              </div>
            ) : (
              <p className="text-[13px] text-ink">
                <span className="mr-1 font-bold text-warn">!</span>Czeka na decyzję zarządu.
              </p>
            )
          )}

          {!closed && !dirty && (savedBand === "NO_GO" || card.boardDecision === "NO_GO") && (
            <p className="text-[13px] text-ink">
              <span className="mr-1 font-bold text-crit">✕</span>Bramka wskazuje rezygnację — zamknij szansę przyciskiem „Zamknij” i
              wpisz powód.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
