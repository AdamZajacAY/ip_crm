"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { signIn } from "next-auth/react";

/**
 * Adres powrotu po logowaniu — wyłącznie ścieżka w tej aplikacji. Samo `startsWith("/")`
 * przepuszczało `//zla-strona.pl` (adres względny wobec protokołu = inna domena),
 * czyli otwarte przekierowanie przydatne w phishingu.
 */
function safeCallback(raw: string | null): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/\\")) return "/dashboard";
  return raw;
}

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const callbackUrl = safeCallback(params.get("callbackUrl"));

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [needsCode, setNeedsCode] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setPending(true);
    setError(null);
    const res = await signIn("credentials", { email, password, code: needsCode ? code : "", redirect: false });
    if (res?.error) {
      setPending(false);
      if (res.code === "2fa_required") {
        setNeedsCode(true);
        return;
      }
      if (res.code === "2fa_invalid") {
        setCode("");
        setError("Nieprawidłowy albo już użyty kod. Wpisz aktualny kod z aplikacji.");
        return;
      }
      // Komunikat celowo nie rozróżnia złego hasła od nieistniejącego konta ani blokady.
      setError("Nieprawidłowy e-mail lub hasło, albo konto jest zablokowane.");
      return;
    }
    router.push(callbackUrl);
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="mt-7 space-y-4">
      <div className={needsCode ? "hidden" : ""}>
        <label htmlFor="email" className="eyebrow mb-1.5 block">
          E-mail
        </label>
        <input
          id="email"
          type="email"
          required
          autoComplete="username"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="field"
        />
      </div>
      <div className={needsCode ? "hidden" : ""}>
        <label htmlFor="password" className="eyebrow mb-1.5 block">
          Hasło
        </label>
        <input
          id="password"
          type="password"
          required
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="field"
        />
      </div>
      {needsCode && (
        <div>
          <label htmlFor="code" className="eyebrow mb-1.5 block">
            Kod z aplikacji uwierzytelniającej
          </label>
          <input
            id="code"
            type="text"
            required
            autoFocus
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={20}
            value={code}
            onChange={(e) => setCode(e.target.value)}
            className="field text-center text-[18px] tracking-[0.3em]"
            placeholder="000000"
          />
          <p className="mt-1.5 text-[12px] text-muted">
            6 cyfr z aplikacji w telefonie. Bez telefonu wpisz jeden z kodów awaryjnych (xxxx-xxxx).
          </p>
        </div>
      )}
      {error && (
        <p role="alert" className="rounded-[2px] border border-crit bg-crit-soft px-3 py-2 text-[13px]">
          {error}
        </p>
      )}
      <button type="submit" disabled={pending} className="btn btn-primary w-full justify-center py-2.5">
        {pending ? "Logowanie…" : needsCode ? "Potwierdź kod" : "Zaloguj się"}
      </button>
      {needsCode && (
        <button
          type="button"
          className="w-full text-center text-[12.5px] text-muted underline-offset-2 hover:underline"
          onClick={() => {
            setNeedsCode(false);
            setCode("");
            setPassword("");
            setError(null);
          }}
        >
          ← Wróć do e-maila i hasła
        </button>
      )}
    </form>
  );
}
