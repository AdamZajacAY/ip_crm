import Link from "next/link";
import { LogoMark } from "@/components/ui/Logo";

export default function NotFound() {
  return (
    <main className="flex min-h-screen items-center justify-center px-5 text-center">
      <div>
        <LogoMark size={44} className="mx-auto" />
        <p className="eyebrow mt-6">404</p>
        <h1 className="mt-2 text-[26px]">Nie znaleziono strony</h1>
        <Link href="/dashboard" className="btn btn-primary mt-5">
          Wróć na pulpit
        </Link>
      </div>
    </main>
  );
}
