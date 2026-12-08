"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { signOut } from "next-auth/react";
import { Logo } from "@/components/ui/Logo";
import { ROLE_LABEL, type Role } from "@/lib/domain";
import { canRead, type ModuleKey } from "@/lib/rbac";

type NavItem = { href: string; label: string; module: ModuleKey; children?: { href: string; label: string }[] };

const NAV: NavItem[] = [
  { href: "/dashboard", label: "Pulpit", module: "dashboard" },
  { href: "/pipeline", label: "Pipeline", module: "pipeline" },
  { href: "/leads", label: "Leady", module: "clients" },
  { href: "/clients", label: "Klienci", module: "clients" },
  { href: "/contacts", label: "Osoby", module: "clients" },
  { href: "/activities", label: "Aktywności", module: "activities" },
  {
    href: "/sources",
    label: "Źródła leadów",
    module: "sources",
    children: [
      { href: "/sources/rekomendacje", label: "Rekomendacje" },
      { href: "/sources/outreach", label: "LinkedIn outreach" },
      { href: "/sources/publikacje", label: "Publikacje" },
      { href: "/sources/newsletter", label: "Newsletter" },
      { href: "/sources/konferencje", label: "Konferencje" },
    ],
  },
  { href: "/kpi", label: "KPI i cele", module: "kpi" },
  { href: "/finance", label: "Finanse", module: "finance" },
  { href: "/time", label: "Czas sprzedaży", module: "time" },
  { href: "/privacy", label: "Ochrona danych", module: "privacy" },
  { href: "/admin", label: "Administracja", module: "admin" },
];

export function Sidebar({ user }: { user: { fullName: string; role: Role; position: string | null } }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const items = NAV.filter((n) => canRead(user.role, n.module));
  const isActive = (href: string) => pathname === href || pathname.startsWith(href + "/");

  return (
    <>
      <div className="flex items-center justify-between border-b border-rule px-5 py-3 lg:hidden">
        <Logo />
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
          {open ? "Zamknij" : "Menu"}
        </button>
      </div>

      <aside
        className={`${open ? "block" : "hidden"} border-b border-rule bg-bg lg:sticky lg:top-0 lg:block lg:h-screen lg:w-[248px] lg:shrink-0 lg:border-b-0 lg:border-r`}
      >
        <div className="flex h-full flex-col px-5 py-6">
          <div className="hidden lg:block">
            <Logo subtitle="CRM · sprzedaż" />
          </div>

          <nav className="mt-2 flex-1 lg:mt-9" aria-label="Główna nawigacja">
            <ul className="space-y-0.5">
              {items.map((item) => {
                const active = isActive(item.href) && !(item.children && item.children.some((c) => isActive(c.href)));
                const sectionActive = isActive(item.href);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={() => setOpen(false)}
                      className={`flex items-center gap-2.5 rounded-[2px] px-2.5 py-[7px] text-[14px] ${
                        active ? "bg-accent font-semibold text-black" : sectionActive ? "font-semibold" : "text-ink-soft hover:text-ink"
                      }`}
                    >
                      {item.label}
                    </Link>
                    {item.children && (
                      <ul className="mb-1 ml-2.5 mt-0.5 space-y-0.5 border-l border-line pl-2.5">
                        {item.children.map((c) => (
                          <li key={c.href}>
                            <Link
                              href={c.href}
                              onClick={() => setOpen(false)}
                              className={`block rounded-[2px] px-2 py-[5px] text-[13px] ${
                                isActive(c.href) ? "bg-accent font-semibold text-black" : "text-muted hover:text-ink"
                              }`}
                            >
                              {c.label}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                );
              })}
            </ul>
          </nav>

          <div className="mt-6 border-t border-rule pt-4">
            <p className="text-[13px] font-semibold">{user.fullName}</p>
            <p className="text-[11.5px] text-muted">{user.position ?? ROLE_LABEL[user.role]}</p>
            <div className="mt-3 flex gap-4">
              <Link
                href="/konto"
                onClick={() => setOpen(false)}
                className={`text-[12px] font-semibold underline-offset-2 hover:text-ink hover:underline ${isActive("/konto") ? "text-ink" : "text-muted"}`}
              >
                Moje konto
              </Link>
              <button
                type="button"
                onClick={() => signOut({ callbackUrl: "/login" })}
                className="text-[12px] font-semibold text-muted underline-offset-2 hover:text-ink hover:underline"
              >
                Wyloguj
              </button>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}
