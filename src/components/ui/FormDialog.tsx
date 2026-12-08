"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { readError, toast } from "@/components/ui/Toaster";

export type Option = { value: string; label: string; parent?: string | null };

/** Warunek widoczności: pole `field` ma jedną z wartości `is`. */
export type Condition = { field: string; is: string | string[] };

export type FieldSpec =
  | {
      name: string;
      label: string;
      type: "text" | "email" | "url" | "textarea" | "number" | "date" | "time" | "password";
      /** np. "current-password" / "new-password" — menedżer haseł wie, co podpowiedzieć */
      autoComplete?: string;
      required?: boolean;
      placeholder?: string;
      hint?: string;
      step?: string;
      half?: boolean;
      /**
       * Przycisk obok pola: GET `url` + wartość pola. Odpowiedź `{ fields, title?, note? }` —
       * podgląd znalezionych wartości, które użytkownik wstawia do formularza jednym kliknięciem.
       * `map` przenosi pole odpowiedzi na inne pole formularza (np. `name` → `company`).
       */
      lookup?: Lookup;
      /** Pole widać tylko, gdy wskazane pole jest puste (np. „nowa firma”, gdy nie wybrano z listy) */
      onlyIfEmpty?: string;
      /** Pole widać tylko przy wskazanej wartości innego pola (np. „Kto polecił” przy źródle „Rekomendacje”) */
      onlyIf?: Condition;
      /** Podpowiedzi przy wpisywaniu (lista istniejących nazw); można wpisać też własną wartość */
      suggestions?: string[];
    }
  | {
      name: string;
      label: string;
      type: "select";
      options: Option[];
      required?: boolean;
      hint?: string;
      half?: boolean;
      /** Opcje filtrowane wartością innego pola (np. osoby danego klienta) */
      parentField?: string;
      emptyLabel?: string;
      onlyIfEmpty?: string;
      onlyIf?: Condition;
    }
  | { name: string; label: string; type: "checkbox"; hint?: string; half?: boolean; onlyIf?: Condition }
  | { name: string; label: string; type: "checkboxes"; options: Option[]; hint?: string }
  | { name: string; type: "hidden" }
  | { type: "section"; label: string; name?: undefined };

export type Lookup = { url: string; label: string; map?: Record<string, string> };

export type FormValues = Record<string, string | boolean | string[] | number | null | undefined>;

/**
 * Okno formularza dla prostych encji. Konwersja wartości wynika z typu pola:
 * liczba → number albo null, pole wyboru → boolean, puste → null.
 * Walidację robi serwer (Zod) — komunikat 422 pokazujemy przy formularzu.
 */
export function FormDialog({
  title,
  trigger,
  triggerVariant = "primary",
  triggerSize = "md",
  fields,
  initial = {},
  url,
  method = "POST",
  submitLabel = "Zapisz",
  redirectTo,
  description,
  successMessage,
}: {
  title: string;
  trigger: ReactNode;
  triggerVariant?: "primary" | "secondary" | "ghost";
  triggerSize?: "sm" | "md";
  fields: FieldSpec[];
  initial?: FormValues;
  url: string;
  method?: "POST" | "PATCH" | "PUT";
  submitLabel?: string;
  /** `{id}` zastępowane identyfikatorem z odpowiedzi */
  redirectTo?: string;
  description?: ReactNode;
  successMessage?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className={`btn btn-${triggerVariant} ${triggerSize === "sm" ? "btn-sm" : ""}`}
        onClick={() => setOpen(true)}
      >
        {trigger}
      </button>
      {open && (
        <FormDialogBody
          title={title}
          fields={fields}
          initial={initial}
          url={url}
          method={method}
          submitLabel={submitLabel}
          redirectTo={redirectTo}
          description={description}
          successMessage={successMessage}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

export function Modal({ title, onClose, children, wide = false }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    ref.current?.querySelector<HTMLElement>("input,select,textarea,button")?.focus();
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4 sm:p-8" onClick={onClose}>
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className={`my-auto w-full ${wide ? "max-w-[760px]" : "max-w-[580px]"} rounded-[3px] border border-ink bg-surface`}
      >
        <div className="flex items-center justify-between border-b border-rule px-6 py-4">
          <h2 className="text-[18px]">{title}</h2>
          <button type="button" onClick={onClose} className="btn btn-ghost" aria-label="Zamknij">
            ✕
          </button>
        </div>
        <div className="px-6 py-5">{children}</div>
      </div>
    </div>
  );
}

function initialState(fields: FieldSpec[], initial: FormValues): FormValues {
  const out: FormValues = { ...initial };
  for (const f of fields) {
    if (!f.name || f.name in out) continue;
    if (f.type === "checkbox") out[f.name] = false;
    else if (f.type === "checkboxes") out[f.name] = [];
    else out[f.name] = "";
  }
  return out;
}

/** Nazwy pól ukrytych w krótkich formularzach — do podglądu danych z rejestru (KRS). */
const HIDDEN_LABEL: Record<string, string> = {
  address: "Adres",
  city: "Miasto",
  region: "Region",
  website: "Strona www",
  segment: "Segment",
  orgType: "Typ organizacji",
};

function isConditionallyHidden(f: FieldSpec, values: FormValues): boolean {
  if ("onlyIfEmpty" in f && f.onlyIfEmpty && values[f.onlyIfEmpty]) return true;
  if ("onlyIf" in f && f.onlyIf) {
    const allowed = Array.isArray(f.onlyIf.is) ? f.onlyIf.is : [f.onlyIf.is];
    return !allowed.includes(String(values[f.onlyIf.field] ?? ""));
  }
  return false;
}

function toBody(fields: FieldSpec[], values: FormValues) {
  const body: Record<string, unknown> = {};
  for (const f of fields) {
    if (!f.name) continue;
    const v = values[f.name];
    if (isConditionallyHidden(f, values)) {
      // Ukryte pole czyści wartość (np. partner po zmianie źródła); ukryty checkbox po prostu nie jedzie.
      if (f.type !== "checkbox") body[f.name] = null;
      continue;
    }
    switch (f.type) {
      case "checkbox":
        body[f.name] = !!v;
        break;
      case "checkboxes":
        body[f.name] = Array.isArray(v) ? v : [];
        break;
      case "number":
        body[f.name] = v === "" || v === null || v === undefined ? null : Number(String(v).replace(",", "."));
        break;
      case "hidden":
        body[f.name] = v === "" ? null : v;
        break;
      default:
        body[f.name] = v === "" || v === undefined ? null : v;
    }
  }
  return body;
}

export function FormDialogBody({
  title,
  fields,
  initial,
  url,
  method,
  submitLabel,
  redirectTo,
  description,
  successMessage,
  onClose,
}: {
  title: string;
  fields: FieldSpec[];
  initial: FormValues;
  url: string;
  method: "POST" | "PATCH" | "PUT";
  submitLabel: string;
  redirectTo?: string;
  description?: ReactNode;
  successMessage?: string;
  onClose: () => void;
}) {
  const router = useRouter();
  const [values, setValues] = useState<FormValues>(() => initialState(fields, initial));
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const set = (name: string, value: FormValues[string]) => setValues((prev) => ({ ...prev, [name]: value }));

  // Wyszukiwanie (np. NIP → KRS): wynik czeka na podgląd, do formularza trafia dopiero po „Wstaw”.
  const [found, setFound] = useState<{
    field: string;
    fields: Record<string, string>;
    /** Czytelne nazwy wartości z kodów (np. typ organizacji) — do podglądu */
    labels: Record<string, string>;
    title?: string;
    note?: string;
  } | null>(null);
  const [searching, setSearching] = useState<string | null>(null);
  const fieldNames = useMemo(() => new Set(fields.map((f) => f.name).filter(Boolean) as string[]), [fields]);

  async function runLookup(name: string, lookup: Lookup) {
    const value = String(values[name] ?? "").trim();
    if (!value) {
      setError("Najpierw wpisz wartość, którą mam wyszukać.");
      return;
    }
    setSearching(name);
    setError(null);
    setFound(null);
    try {
      const res = await fetch(lookup.url + encodeURIComponent(value));
      if (!res.ok) {
        setError(await readError(res));
        return;
      }
      const data = await res.json();
      const rename = (k: string) => lookup.map?.[k] ?? k;
      const pick = (obj: unknown) =>
        Object.fromEntries(
          Object.entries((obj ?? {}) as Record<string, string>)
            .map(([k, v]) => [rename(k), v] as const)
            .filter(([k]) => fieldNames.has(k)),
        );
      setFound({ field: name, fields: pick(data.fields), labels: pick(data.labels), title: data.title, note: data.note });
    } finally {
      setSearching(null);
    }
  }

  function applyFound() {
    if (!found) return;
    setValues((prev) => ({ ...prev, ...found.fields }));
    setFound(null);
    toast("Wstawiono dane — sprawdź je i zapisz formularz", "ok");
  }

  const display = (name: string, value: string) => {
    const f = fields.find((x) => x.name === name);
    if (f && f.type === "select") return f.options.find((o) => o.value === value)?.label ?? value;
    return value;
  };
  const labelFor = (name: string) => {
    const f = fields.find((x) => x.name === name);
    return f && "label" in f && f.label ? f.label : (HIDDEN_LABEL[name] ?? name);
  };

  // Pole zależne traci wartość, gdy zmienia się rodzic (osoba innego klienta).
  const parentKey = useMemo(
    () => fields.map((f) => (f.type === "select" && f.parentField ? String(values[f.parentField] ?? "") : "")).join("|"),
    [fields, values],
  );
  const lastParent = useRef(parentKey);
  useEffect(() => {
    if (lastParent.current === parentKey) return;
    lastParent.current = parentKey;
    setValues((prev) => {
      const next = { ...prev };
      for (const f of fields) {
        if (f.type !== "select" || !f.parentField) continue;
        const parent = String(prev[f.parentField] ?? "");
        const current = String(prev[f.name] ?? "");
        if (current && !f.options.some((o) => o.value === current && (!o.parent || o.parent === parent))) next[f.name] = "";
      }
      return next;
    });
  }, [parentKey, fields]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setPending(true);
    setError(null);
    try {
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(toBody(fields, values)),
      });
      if (!res.ok) {
        setError(await readError(res));
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (successMessage) toast(successMessage, "ok");
      onClose();
      if (redirectTo) router.push(redirectTo.replace("{id}", data.id ?? ""));
      router.refresh();
    } finally {
      setPending(false);
    }
  }

  return (
    <Modal title={title} onClose={onClose}>
      {description && <div className="-mt-1 mb-4 text-[13px] text-ink-soft">{description}</div>}
      <form onSubmit={submit} className="grid grid-cols-2 gap-x-4 gap-y-3.5">
        {fields.map((f, i) => {
          if (f.type === "hidden" || isConditionallyHidden(f, values)) return null;
          if (f.type === "section") {
            return (
              <p key={`s-${i}`} className="eyebrow col-span-2 mt-2 border-b border-line pb-1.5">
                {f.label}
              </p>
            );
          }
          const span = "half" in f && f.half ? "col-span-2 sm:col-span-1" : "col-span-2";
          const id = `f-${f.name}`;

          if (f.type === "checkbox") {
            return (
              <label key={f.name} className={`${span} flex items-start gap-2.5 text-[13.5px]`}>
                <input
                  type="checkbox"
                  className="mt-0.5 h-4 w-4 accent-black"
                  checked={!!values[f.name]}
                  onChange={(e) => set(f.name, e.target.checked)}
                />
                <span>
                  {f.label}
                  {f.hint && <span className="block text-[12px] text-muted">{f.hint}</span>}
                </span>
              </label>
            );
          }

          if (f.type === "checkboxes") {
            const list = (values[f.name] as string[]) ?? [];
            return (
              <fieldset key={f.name} className="col-span-2">
                <legend className="eyebrow mb-1.5">{f.label}</legend>
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {f.options.map((o) => (
                    <label key={o.value} className="flex items-start gap-2 text-[13px]">
                      <input
                        type="checkbox"
                        className="mt-0.5 h-4 w-4 accent-black"
                        checked={list.includes(o.value)}
                        onChange={(e) =>
                          set(f.name, e.target.checked ? [...list, o.value] : list.filter((v) => v !== o.value))
                        }
                      />
                      {o.label}
                    </label>
                  ))}
                </div>
                {f.hint && <p className="mt-1 text-[12px] text-muted">{f.hint}</p>}
              </fieldset>
            );
          }

          return (
            <div key={f.name} className={span}>
              <label htmlFor={id} className="eyebrow mb-1.5 block">
                {f.label}
                {"required" in f && f.required ? " *" : ""}
              </label>
              {f.type === "select" ? (
                <select
                  id={id}
                  className="field"
                  required={f.required}
                  value={String(values[f.name] ?? "")}
                  onChange={(e) => set(f.name, e.target.value)}
                >
                  {!f.required || !values[f.name] ? <option value="">{f.emptyLabel ?? "—"}</option> : null}
                  {f.options
                    .filter((o) => !f.parentField || !o.parent || o.parent === String(values[f.parentField] ?? ""))
                    .map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                </select>
              ) : f.type === "textarea" ? (
                <textarea
                  id={id}
                  className="field"
                  required={f.required}
                  placeholder={f.placeholder}
                  value={String(values[f.name] ?? "")}
                  onChange={(e) => set(f.name, e.target.value)}
                />
              ) : (
                <div className="flex gap-2">
                  <input
                    id={id}
                    className="field"
                    type={f.type === "number" ? "text" : f.type}
                    inputMode={f.type === "number" ? "decimal" : undefined}
                    autoComplete={"autoComplete" in f ? f.autoComplete : f.type === "password" ? "new-password" : undefined}
                    required={f.required}
                    placeholder={f.placeholder}
                    list={"suggestions" in f && f.suggestions?.length ? `${id}-list` : undefined}
                    value={String(values[f.name] ?? "")}
                    onChange={(e) => set(f.name, e.target.value)}
                    onKeyDown={(e) => {
                      // Enter w polu z wyszukiwaniem szuka, zamiast wysyłać formularz.
                      if ("lookup" in f && f.lookup && e.key === "Enter") {
                        e.preventDefault();
                        void runLookup(f.name, f.lookup);
                      }
                    }}
                  />
                  {"suggestions" in f && f.suggestions?.length ? (
                    <datalist id={`${id}-list`}>
                      {f.suggestions.map((v) => (
                        <option key={v} value={v} />
                      ))}
                    </datalist>
                  ) : null}
                  {"lookup" in f && f.lookup && (
                    <button
                      type="button"
                      className="btn btn-secondary shrink-0"
                      disabled={searching !== null}
                      onClick={() => f.lookup && runLookup(f.name, f.lookup)}
                    >
                      {searching === f.name ? "Szukam…" : f.lookup.label}
                    </button>
                  )}
                </div>
              )}
              {f.hint && <p className="mt-1 text-[12px] text-muted">{f.hint}</p>}
              {found && found.field === f.name && (
                <div className="mt-2 rounded-[3px] border border-ink bg-surface-2 p-3 text-[12.5px]">
                  {found.title && <p className="mb-2 font-semibold">{found.title}</p>}
                  <dl className="grid grid-cols-[max-content_1fr] gap-x-3 gap-y-1">
                    {Object.entries(found.fields).map(([k, v]) => {
                      const current = String(values[k] ?? "");
                      return (
                        <div key={k} className="contents">
                          <dt className="text-muted">{labelFor(k)}</dt>
                          <dd>
                            {found.labels[k] ?? display(k, v)}
                            {current && current !== v && <span className="ml-1.5 text-muted">(zastąpi: {display(k, current)})</span>}
                          </dd>
                        </div>
                      );
                    })}
                  </dl>
                  {found.note && <p className="mt-2 text-[11.5px] text-muted">{found.note}</p>}
                  <div className="mt-3 flex gap-2">
                    <button type="button" className="btn btn-primary btn-sm" onClick={applyFound}>
                      Wstaw do formularza
                    </button>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => setFound(null)}>
                      Nie wstawiaj
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}

        {error && (
          <p role="alert" className="col-span-2 rounded-[2px] border border-crit bg-crit-soft px-3 py-2 text-[13px]">
            <span className="mr-1.5 font-bold text-crit" aria-hidden="true">
              ✕
            </span>
            {error}
          </p>
        )}

        <div className="col-span-2 mt-2 flex justify-end gap-2 border-t border-line pt-4">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Anuluj
          </button>
          <button type="submit" className="btn btn-primary" disabled={pending}>
            {pending ? "Zapisywanie…" : submitLabel}
          </button>
        </div>
      </form>
    </Modal>
  );
}
