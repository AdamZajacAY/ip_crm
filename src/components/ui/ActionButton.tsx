"use client";

import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { readError, toast } from "@/components/ui/Toaster";

/** Przycisk szybkiej akcji: jedno żądanie do API, potem odświeżenie danych strony. */
export function ActionButton({
  url,
  method = "PATCH",
  body,
  children,
  variant = "secondary",
  size = "sm",
  confirm,
  success,
  redirectTo,
  title,
}: {
  url: string;
  method?: "POST" | "PATCH" | "PUT" | "DELETE";
  body?: unknown;
  children: ReactNode;
  variant?: "primary" | "secondary" | "ghost";
  size?: "sm" | "md";
  confirm?: string;
  success?: string;
  /** Adres po sukcesie; `{pole}` zastępowane wartością z odpowiedzi, np. `{id}`, `{opportunityId}` */
  redirectTo?: string;
  title?: string;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function run() {
    if (confirm && !window.confirm(confirm)) return;
    setPending(true);
    try {
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      if (!res.ok) {
        toast(await readError(res));
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (success) toast(success, "ok");
      if (redirectTo) router.push(redirectTo.replace(/\{(\w+)\}/g, (_, key: string) => String(data[key] ?? "")));
      router.refresh();
    } finally {
      setPending(false);
    }
  }

  return (
    <button
      type="button"
      onClick={run}
      disabled={pending}
      title={title}
      className={`btn btn-${variant} ${size === "sm" ? "btn-sm" : ""}`}
    >
      {children}
    </button>
  );
}
