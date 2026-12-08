import { ORG_TYPE_SEGMENT } from "@/lib/domain";
import { prisma } from "@/lib/prisma";
import { plural } from "@/lib/text";
import { requireSalesWrite } from "@/server/access";
import { ApiError, ok, withAuth } from "@/server/api";
import {
  clientCsvTemplate,
  clientNameKey,
  MAX_CLIENT_CSV_BYTES,
  parseClientsCsv,
  type ClientImportRow,
} from "@/server/clients/import";
import { CsvError, csvResponse, decodeCsv } from "@/server/csv";
import { audit } from "@/server/services/audit";

/** Szablon CSV z nagłówkami i przykładowym wierszem. */
export const GET = withAuth("clients", async () => csvResponse(clientCsvTemplate(), "klienci-szablon.csv"));

/**
 * Import firm (leadów albo klientów) z CSV. Formularz multipart: file, mode, defaultStatus.
 * mode=check — tylko podgląd (co zostanie dodane, co już jest, co ma błąd);
 * mode=import — dodaje wiersze z wynikiem „DODAJ”.
 */
export const POST = withAuth("clients", async (user, req) => {
  requireSalesWrite(user);
  const declared = Number(req.headers.get("content-length") ?? 0);
  if (declared > MAX_CLIENT_CSV_BYTES + 64 * 1024) throw new ApiError(413, "Plik jest za duży (limit 1 MB).");
  const form = await req.formData().catch(() => {
    throw new ApiError(400, "Nieprawidłowy formularz — wybierz plik jeszcze raz.");
  });
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) throw new ApiError(422, "Wybierz plik CSV.");
  if (file.size > MAX_CLIENT_CSV_BYTES) throw new ApiError(413, "Plik jest za duży (limit 1 MB).");
  const mode = form.get("mode") === "import" ? "import" : "check";
  // Wiersz bez statusu: import z „Klientów” zakłada klienta, z „Leadów” — firmę na liście docelowej.
  const fallbackStatus = form.get("defaultStatus") === "KLIENT" ? "KLIENT" : "CEL";
  const fileName = file.name.slice(0, 200) || "plik.csv";

  let rows: ClientImportRow[];
  try {
    rows = parseClientsCsv(decodeCsv(new Uint8Array(await file.arrayBuffer())));
  } catch (err) {
    if (err instanceof CsvError) throw new ApiError(422, err.message);
    throw err;
  }

  // Duplikaty: klient o tej nazwie już jest w CRM albo nazwa powtarza się w pliku.
  const existing = new Set((await prisma.client.findMany({ select: { name: true } })).map((c) => clientNameKey(c.name)));
  const seen = new Map<string, number>();
  for (const r of rows) {
    if (r.result !== "DODAJ") continue;
    const key = clientNameKey(r.name);
    if (existing.has(key)) Object.assign(r, { result: "JEST", message: "jest już w CRM — pominięty", data: null });
    else if (seen.has(key)) Object.assign(r, { result: "JEST", message: `powtórzony w pliku (wiersz ${seen.get(key)})`, data: null });
    else seen.set(key, r.line);
  }

  const toAdd = rows.filter((r) => r.result === "DODAJ" && r.data);
  const summary = {
    toAdd: toAdd.length,
    existing: rows.filter((r) => r.result === "JEST").length,
    errors: rows.filter((r) => r.result === "BLAD").length,
  };
  // Do przeglądarki bez danych roboczych — tylko to, co pokazuje podgląd.
  const view = rows.map((r) => ({
    line: r.line,
    name: r.name,
    segment: r.segment,
    orgType: r.orgType,
    status: r.status,
    city: r.city,
    result: r.result,
    message: r.message,
  }));

  if (mode === "check") return ok({ rows: view, summary });

  if (toAdd.length === 0) throw new ApiError(422, "W pliku nie ma nowych firm do dodania.");
  const created = await prisma.$transaction(
    toAdd.map((r) =>
      prisma.client.create({
        data: {
          ...r.data!,
          segment: r.data!.segment ?? ORG_TYPE_SEGMENT[r.data!.orgType ?? "INNY"],
          status: r.data!.status ?? fallbackStatus,
          ownerId: r.data!.ownerId ?? user.id,
        },
        select: { id: true, name: true, segment: true },
      }),
    ),
  );
  for (const c of created) await audit(user.id, "CREATE", "client", c.id, { name: c.name, segment: c.segment, source: "CSV" });
  await audit(user.id, "IMPORT", "client", "csv", { file: fileName, created: created.length, skipped: summary.existing, errors: summary.errors });

  return ok({
    created: created.length,
    summary,
    message: `Dodano ${created.length} ${plural(created.length, "firmę", "firmy", "firm")}${
      summary.existing ? `, pominięto ${summary.existing} (już są)` : ""
    }${summary.errors ? `, ${summary.errors} ${plural(summary.errors, "wiersz", "wiersze", "wierszy")} z błędem` : ""}.`,
  });
});
