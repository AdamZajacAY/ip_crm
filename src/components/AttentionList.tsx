import Link from "next/link";
import type { AttentionItem } from "@/server/services/attention";
import { EmptyState } from "@/components/ui/primitives";

const TONE = {
  crit: { icon: "✕", cls: "text-crit", label: "Pilne" },
  warn: { icon: "!", cls: "text-warn", label: "Do zrobienia" },
  info: { icon: "→", cls: "text-ink", label: "Przypomnienie" },
} as const;

export function AttentionList({ items, limit = 12 }: { items: AttentionItem[]; limit?: number }) {
  if (!items.length) return <EmptyState title="Wszystko na bieżąco">Follow-upy, karty go/no-go i referencje są w terminie.</EmptyState>;
  const shown = items.slice(0, limit);
  return (
    <ul className="divide-y divide-line">
      {shown.map((it) => (
        <li key={it.id}>
          <Link href={it.href} className="flex gap-3 py-2.5 hover:bg-surface-3">
            <span className={`w-4 shrink-0 text-center text-[13px] font-bold ${TONE[it.tone].cls}`} title={TONE[it.tone].label}>
              {TONE[it.tone].icon}
            </span>
            <span className="min-w-0">
              <span className="block text-[13.5px] font-semibold leading-snug">{it.title}</span>
              <span className="block text-[12px] text-muted">{it.detail}</span>
            </span>
          </Link>
        </li>
      ))}
      {items.length > limit && <li className="pt-2.5 text-[12px] text-muted">…i {items.length - limit} kolejnych</li>}
    </ul>
  );
}
