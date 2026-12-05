import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { LoginForm } from "@/components/LoginForm";
import { LogoMark } from "@/components/ui/Logo";
import { getCurrentUser } from "@/server/session";

export const metadata = { title: "Logowanie — IP CRM" };
export const dynamic = "force-dynamic";

export default async function LoginPage() {
  // Ważna sesja (sprawdzona w bazie, nie tylko JWT) — od razu do pulpitu.
  if (await getCurrentUser()) redirect("/dashboard");

  return (
    <main className="grid min-h-screen lg:grid-cols-[1.1fr_1fr]">
      <section className="hidden flex-col justify-between border-r border-rule px-14 py-12 lg:flex">
        <div className="flex items-center gap-3">
          <LogoMark size={40} />
          <div className="text-[18px] leading-[1.05] tracking-[-0.01em]">
            inicjatywa
            <br />
            projektowa
          </div>
        </div>
        <div>
          <p className="eyebrow">CRM · sprzedaż 2027</p>
          <h1 className="mt-3 max-w-[520px] text-[44px] leading-[1.05]">Skąd mają przychodzić nowi klienci</h1>
          <p className="mt-4 max-w-[460px] text-[15px] leading-relaxed text-ink-soft">
            Pięć źródeł leadów, dwie ścieżki sprzedaży i jedna bramka przed ofertą. Wspólnik sprzedaje, COO koordynuje,
            liczby mówią, co działa.
          </p>
        </div>
        <dl className="grid max-w-[520px] grid-cols-3 gap-6 border-t border-rule pt-5">
          {[
            ["48", "spotkań z zamawiającymi B i C"],
            ["20", "wstępnych analiz chłonności"],
            ["6", "umów z relacyjnej ścieżki"],
          ].map(([n, l]) => (
            <div key={n}>
              <dt className="text-[30px] font-semibold leading-none tracking-[-0.02em]">{n}</dt>
              <dd className="mt-1.5 text-[12px] leading-snug text-muted">{l}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="flex items-center justify-center px-5 py-12">
        <div className="w-full max-w-[380px]">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <LogoMark size={36} />
            <div className="text-[16px] leading-[1.05]">
              inicjatywa
              <br />
              projektowa
            </div>
          </div>
          <h2 className="text-[24px]">Zaloguj się</h2>
          <p className="mt-1 text-[13.5px] text-muted">Konto zakłada administrator.</p>
          <Suspense>
            <LoginForm />
          </Suspense>
          <p className="mt-8 border-t border-line pt-4 text-[11.5px] leading-relaxed text-muted">
            System używa wyłącznie niezbędnych plików cookie (sesja logowania). Logowania są zapisywane w celu ochrony kont.{" "}
            <Link href="/rodo" className="link">
              Informacja o przetwarzaniu danych
            </Link>
          </p>
        </div>
      </section>
    </main>
  );
}
