"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { SegmentTag } from "@/components/ui/primitives";
import { readError, toast } from "@/components/ui/Toaster";

export type BoardCard = {
  id: string;
  title: string;
  stage: string;
  clientName: string;
  segment: string;
  sourceLabel: string;
  owner: string | null;
  value: number | null | undefined;
  gate: { total: number; decision: "GO" | "ZARZAD" | "NO_GO" | null } | null;
  nextStep: { label: string; due: string | null; overdue: boolean } | null;
  deadline: { label: string; days: number } | null;
};

export type BoardColumn = { stage: string; label: string; hint: string; probability: number };

const GATE_TEXT = { GO: "GO", ZARZAD: "Zarząd", NO_GO: "NO-GO" } as const;
const GATE_CLS = {
  GO: "bg-good-soft text-good",
  ZARZAD: "bg-warn-soft text-warn",
  NO_GO: "bg-crit-soft text-crit",
} as const;
const GATE_ICON = { GO: "✓", ZARZAD: "!", NO_GO: "✕" } as const;

function initials(name: string | null) {
  if (!name) return "—";
  return name
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

/**
 * Tablica etapów. Przeciągnięcie karty wysyła zmianę etapu; serwer pilnuje bramki
 * go/no-go (bez karty lub z decyzją NO-GO nie przejdzie dalej) — wtedy karta wraca
 * na miejsce, a komunikat serwera pojawia się w powiadomieniu.
 */
export function PipelineBoard({
  columns,
  cards: initialCards,
  showValue,
}: {
  columns: BoardColumn[];
  cards: BoardCard[];
  showValue: boolean;
}) {
  const router = useRouter();
  const [cards, setCards] = useState(initialCards);
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);

  useEffect(() => setCards(initialCards), [initialCards]);

  async function move(id: string, stage: string) {
    const card = cards.find((c) => c.id === id);
    if (!card || card.stage === stage) return;
    const previous = card.stage;
    setCards((list) => list.map((c) => (c.id === id ? { ...c, stage } : c)));
    const res = await fetch(`/api/opportunities/${id}/stage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ stage }),
    });
    if (!res.ok) {
      setCards((list) => list.map((c) => (c.id === id ? { ...c, stage: previous } : c)));
      toast(await readError(res, "Nie udało się zmienić etapu"));
      return;
    }
    router.refresh();
  }

  return (
    <div className="-mx-1 overflow-x-auto pb-3">
      <div className="grid min-w-[1060px] auto-cols-fr grid-flow-col gap-3 px-1">
        {columns.map((col) => {
          const list = cards.filter((c) => c.stage === col.stage);
          const sum = list.reduce((s, c) => s + (c.value ?? 0), 0);
          return (
            <section
              key={col.stage}
              onDragOver={(e) => {
                e.preventDefault();
                setOver(col.stage);
              }}
              onDragLeave={() => setOver((s) => (s === col.stage ? null : s))}
              onDrop={(e) => {
                e.preventDefault();
                setOver(null);
                const id = e.dataTransfer.getData("text/plain");
                if (id) void move(id, col.stage);
              }}
              className={`flex min-h-[420px] flex-col rounded-[3px] border ${
                over === col.stage ? "border-ink bg-surface-3" : "border-line bg-surface-3/60"
              }`}
            >
              <header className="border-b border-rule px-3 pb-2.5 pt-3">
                <div className="flex items-baseline justify-between gap-2">
                  <h2 className="text-[13px] font-semibold uppercase tracking-[0.04em]">{col.label}</h2>
                  <span className="text-[12px] font-semibold tabular-nums">{list.length}</span>
                </div>
                <p className="mt-0.5 line-clamp-2 text-[11.5px] leading-snug text-muted" title={col.hint}>
                  {col.hint}
                </p>
                {showValue && sum > 0 && (
                  <p className="mt-1 text-[11.5px] tabular-nums text-ink-soft">
                    {new Intl.NumberFormat("pl-PL", { notation: "compact", maximumFractionDigits: 1 }).format(sum)} zł ·{" "}
                    {Math.round(col.probability * 100)}%
                  </p>
                )}
              </header>
              <ul className="flex flex-1 flex-col gap-2 p-2">
                {list.map((c) => (
                  <li
                    key={c.id}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData("text/plain", c.id);
                      e.dataTransfer.effectAllowed = "move";
                      setDragging(c.id);
                    }}
                    onDragEnd={() => setDragging(null)}
                    className={`cursor-grab rounded-[2px] border bg-surface p-3 active:cursor-grabbing ${
                      dragging === c.id ? "border-ink opacity-60" : "border-line hover:border-ink"
                    }`}
                  >
                    <div className="flex items-start gap-2">
                      <SegmentTag segment={c.segment} />
                      <Link href={`/pipeline/${c.id}`} className="min-w-0 flex-1 text-[13px] font-semibold leading-snug hover:underline">
                        {c.title}
                      </Link>
                    </div>
                    <p className="mt-1.5 truncate text-[12px] text-ink-soft">{c.clientName}</p>
                    <p className="text-[11.5px] text-muted">{c.sourceLabel}</p>

                    {(c.gate || c.deadline) && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {c.gate?.decision && (
                          <span
                            className={`inline-flex items-center gap-1 rounded-[2px] px-1.5 py-0.5 text-[10.5px] font-semibold ${GATE_CLS[c.gate.decision]}`}
                            title={`Karta go/no-go: ${c.gate.total} pkt`}
                          >
                            <span aria-hidden="true">{GATE_ICON[c.gate.decision]}</span>
                            {GATE_TEXT[c.gate.decision]} · {c.gate.total}
                          </span>
                        )}
                        {c.deadline && (
                          <span
                            className={`inline-flex rounded-[2px] px-1.5 py-0.5 text-[10.5px] font-semibold ${
                              c.deadline.days <= 7 ? "bg-crit-soft text-crit" : "bg-surface-2 text-ink"
                            }`}
                            title="Termin złożenia"
                          >
                            {c.deadline.label}
                          </span>
                        )}
                      </div>
                    )}

                    <div className="mt-2.5 flex items-end justify-between gap-2 border-t border-line pt-2">
                      <span className="min-w-0 text-[11.5px] leading-snug">
                        {c.nextStep ? (
                          <span className={c.nextStep.overdue ? "font-semibold text-crit" : "text-ink-soft"}>
                            {c.nextStep.overdue && <span aria-hidden="true">✕ </span>}
                            {c.nextStep.due ?? ""} {c.nextStep.label}
                          </span>
                        ) : (
                          <span className="font-semibold text-warn">! brak następnego kroku</span>
                        )}
                      </span>
                      <span className="flex shrink-0 items-center gap-1.5">
                        {showValue && c.value ? (
                          <span className="text-[11.5px] font-semibold tabular-nums">
                            {new Intl.NumberFormat("pl-PL", { notation: "compact", maximumFractionDigits: 1 }).format(c.value)}
                          </span>
                        ) : null}
                        <span
                          className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-ink px-1 text-[9.5px] font-bold text-white"
                          title={c.owner ?? "Bez prowadzącego"}
                        >
                          {initials(c.owner)}
                        </span>
                      </span>
                    </div>
                  </li>
                ))}
                {!list.length && <li className="px-1 py-4 text-center text-[12px] text-muted">Przeciągnij tutaj</li>}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}
