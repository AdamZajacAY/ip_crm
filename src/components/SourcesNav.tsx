import { Tabs } from "@/components/ui/primitives";

const ITEMS = [
  { key: "przeglad", label: "Przegląd źródeł", href: "/sources" },
  { key: "rekomendacje", label: "Rekomendacje", href: "/sources/rekomendacje" },
  { key: "outreach", label: "LinkedIn outreach", href: "/sources/outreach" },
  { key: "publikacje", label: "LinkedIn publikacje", href: "/sources/publikacje" },
  { key: "newsletter", label: "Newsletter", href: "/sources/newsletter" },
  { key: "konferencje", label: "Konferencje", href: "/sources/konferencje" },
];

export function SourcesNav({ active }: { active: string }) {
  return <Tabs items={ITEMS} active={active} />;
}
