"use client";

export default function AppError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="mx-auto max-w-md py-20 text-center">
      <p className="eyebrow">Błąd</p>
      <h1 className="mt-2 text-[24px]">Nie udało się wczytać widoku</h1>
      <p className="mt-2 text-[13.5px] text-ink-soft">Spróbuj ponownie. Jeśli błąd wraca, zgłoś go administratorowi.</p>
      <button type="button" onClick={reset} className="btn btn-primary mt-5">
        Spróbuj ponownie
      </button>
    </div>
  );
}
