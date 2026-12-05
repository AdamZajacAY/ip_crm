"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { signOut } from "next-auth/react";
import { readError, toast } from "@/components/ui/Toaster";

async function post(url: string, body?: unknown) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) throw new Error(await readError(res, "Nie udało się"));
  return res.json().catch(() => ({}));
}

// ── Zmiana hasła ─────────────────────────────────────────────────────────────

export function PasswordChange() {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [repeat, setRepeat] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (next !== repeat) return setError("Nowe hasła nie są takie same");
    setPending(true);
    try {
      await post("/api/account/password", { currentPassword: current, newPassword: next });
      toast("Hasło zmienione — zaloguj się nowym hasłem", "ok");
      await signOut({ callbackUrl: "/login" });
    } catch (err) {
      setError((err as Error).message);
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-3 sm:grid-cols-3">
      <label className="block">
        <span className="eyebrow mb-1.5 block">Obecne hasło</span>
        <input type="password" className="field" autoComplete="current-password" required value={current} onChange={(e) => setCurrent(e.target.value)} />
      </label>
      <label className="block">
        <span className="eyebrow mb-1.5 block">Nowe hasło</span>
        <input type="password" className="field" autoComplete="new-password" required minLength={12} value={next} onChange={(e) => setNext(e.target.value)} />
      </label>
      <label className="block">
        <span className="eyebrow mb-1.5 block">Powtórz nowe hasło</span>
        <input type="password" className="field" autoComplete="new-password" required minLength={12} value={repeat} onChange={(e) => setRepeat(e.target.value)} />
      </label>
      <p className="text-[12px] text-muted sm:col-span-3">
        Minimum 12 znaków. Najłatwiej: trzy–cztery przypadkowe słowa, np. „okno-beton-sosna-latarnia”. Po zmianie zalogujesz się
        ponownie na wszystkich urządzeniach.
      </p>
      {error && (
        <p role="alert" className="rounded-[2px] border border-crit bg-crit-soft px-3 py-2 text-[13px] sm:col-span-3">
          {error}
        </p>
      )}
      <div className="sm:col-span-3">
        <button type="submit" className="btn btn-primary" disabled={pending}>
          {pending ? "Zapisywanie…" : "Zmień hasło"}
        </button>
      </div>
    </form>
  );
}

// ── Weryfikacja dwuetapowa ───────────────────────────────────────────────────

function RecoveryCodes({ codes, onDone }: { codes: string[]; onDone: () => void }) {
  const text = codes.join("\n");
  return (
    <div className="space-y-3">
      <p className="rounded-[2px] border border-warn bg-warn-soft px-3 py-2 text-[13px]">
        <strong>Zapisz te kody teraz</strong> — nie pokażemy ich ponownie. Każdy działa raz, gdy nie masz przy sobie telefonu. Przechowuj je
        w menedżerze haseł albo wydrukowane w bezpiecznym miejscu.
      </p>
      <pre className="grid grid-cols-2 gap-x-6 gap-y-1 rounded-[2px] border border-line bg-bg px-4 py-3 font-mono text-[14px] sm:grid-cols-5">
        {codes.map((c) => (
          <span key={c}>{c}</span>
        ))}
      </pre>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => navigator.clipboard.writeText(text).then(() => toast("Skopiowano", "ok"))}
        >
          Kopiuj
        </button>
        <a className="btn btn-secondary btn-sm" download="ip-crm-kody-awaryjne.txt" href={`data:text/plain;charset=utf-8,${encodeURIComponent(text)}`}>
          Pobierz .txt
        </a>
        <button type="button" className="btn btn-primary btn-sm" onClick={onDone}>
          Zapisałem kody
        </button>
      </div>
    </div>
  );
}

export function TwoFactor({ enabled, codesLeft }: { enabled: boolean; codesLeft: number }) {
  const router = useRouter();
  const [setup, setSetup] = useState<{ qr: string; secret: string } | null>(null);
  const [codes, setCodes] = useState<string[] | null>(null);
  const [mode, setMode] = useState<"none" | "disable" | "regen">("none");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function run(fn: () => Promise<void>) {
    setPending(true);
    setError(null);
    try {
      await fn();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setPending(false);
    }
  }

  const done = () => {
    setSetup(null);
    setCodes(null);
    setMode("none");
    setCode("");
    setPassword("");
    router.refresh();
  };

  if (codes) return <RecoveryCodes codes={codes} onDone={done} />;

  const errorBox = error && (
    <p role="alert" className="rounded-[2px] border border-crit bg-crit-soft px-3 py-2 text-[13px]">
      {error}
    </p>
  );
  const codeInput = (
    <input
      className="field max-w-[180px] text-center text-[17px] tracking-[0.25em]"
      inputMode="numeric"
      autoComplete="one-time-code"
      placeholder="000000"
      maxLength={20}
      value={code}
      onChange={(e) => setCode(e.target.value)}
      aria-label="Kod z aplikacji"
    />
  );

  if (!enabled) {
    if (!setup) {
      return (
        <div className="space-y-3">
          <p className="text-[13.5px] leading-relaxed text-ink-soft">
            Przy logowaniu, oprócz hasła, podasz 6-cyfrowy kod z aplikacji w telefonie (Google Authenticator, Microsoft Authenticator,
            1Password, Bitwarden). Nawet wykradzione hasło nie wystarczy wtedy, żeby wejść do CRM.
          </p>
          {errorBox}
          <button
            type="button"
            className="btn btn-primary"
            disabled={pending}
            onClick={() => run(async () => setSetup(await post("/api/account/2fa/setup")))}
          >
            Włącz weryfikację dwuetapową
          </button>
        </div>
      );
    }
    return (
      <div className="grid gap-6 sm:grid-cols-[220px_1fr]">
        {/* eslint-disable-next-line @next/next/no-img-element -- kod QR jako data: URL, bez optymalizacji */}
        <img src={setup.qr} alt="Kod QR do zeskanowania aplikacją uwierzytelniającą" width={220} height={220} className="rounded-[2px] border border-line" />
        <div className="space-y-3 text-[13.5px]">
          <ol className="list-decimal space-y-1.5 pl-5 text-ink-soft">
            <li>Otwórz aplikację uwierzytelniającą i dodaj konto (zwykle „+”).</li>
            <li>Zeskanuj kod QR. Nie działa? Wpisz ręcznie klucz:</li>
          </ol>
          <p className="select-all rounded-[2px] border border-line bg-bg px-3 py-2 font-mono text-[13px] tracking-wide">{setup.secret}</p>
          <p className="text-ink-soft">3. Wpisz 6 cyfr, które pokazuje aplikacja:</p>
          <div className="flex flex-wrap items-center gap-2">
            {codeInput}
            <button
              type="button"
              className="btn btn-primary"
              disabled={pending || code.trim().length < 6}
              onClick={() => run(async () => setCodes((await post("/api/account/2fa/enable", { code })).recoveryCodes))}
            >
              Potwierdź i włącz
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={done}>
              Anuluj
            </button>
          </div>
          {errorBox}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <p className="text-[13.5px]">
        <span className="font-semibold text-good">✓ Włączona.</span>{" "}
        <span className="text-ink-soft">
          Zostało kodów awaryjnych: <strong>{codesLeft}</strong>
          {codesLeft <= 3 && " — wygeneruj nowe."}
        </span>
      </p>
      {mode === "none" && (
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setMode("regen")}>
            Nowe kody awaryjne
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setMode("disable")}>
            Wyłącz
          </button>
        </div>
      )}
      {mode === "regen" && (
        <div className="flex flex-wrap items-center gap-2">
          {codeInput}
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={pending}
            onClick={() => run(async () => setCodes((await post("/api/account/2fa/recovery", { code })).recoveryCodes))}
          >
            Wygeneruj (stare przestaną działać)
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={done}>
            Anuluj
          </button>
        </div>
      )}
      {mode === "disable" && (
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="password"
            className="field max-w-[220px]"
            placeholder="Hasło"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-label="Hasło"
          />
          {codeInput}
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={pending}
            onClick={() =>
              run(async () => {
                await post("/api/account/2fa/disable", { password, code });
                toast("Weryfikacja dwuetapowa wyłączona", "ok");
                done();
              })
            }
          >
            Wyłącz weryfikację
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={done}>
            Anuluj
          </button>
        </div>
      )}
      {errorBox}
    </div>
  );
}

// ── Wyloguj wszędzie ─────────────────────────────────────────────────────────

export function LogoutEverywhere() {
  const [pending, setPending] = useState(false);
  return (
    <button
      type="button"
      className="btn btn-secondary"
      disabled={pending}
      onClick={async () => {
        if (!window.confirm("Wylogować ze wszystkich urządzeń, także z tego?")) return;
        setPending(true);
        try {
          await post("/api/account/logout-all");
          await signOut({ callbackUrl: "/login" });
        } catch (err) {
          toast((err as Error).message);
          setPending(false);
        }
      }}
    >
      Wyloguj ze wszystkich urządzeń
    </button>
  );
}
