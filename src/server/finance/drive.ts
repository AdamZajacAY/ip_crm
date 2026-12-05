import { createSign } from "node:crypto";
import { MAX_XLSX_BYTES } from "@/server/finance/xlsx";

/**
 * Dysk Google — odczyt pliku budżetu kontem usługi (service account), tylko do odczytu
 * (zakres drive.readonly). Bez dodatkowych bibliotek: token JWT podpisany node:crypto.
 *
 * Konfiguracja: zmienna GOOGLE_SERVICE_ACCOUNT_JSON — zawartość pliku klucza JSON
 * albo ta sama zawartość zakodowana base64 (wygodniej wkleić w panelu Render).
 * Klucz żyje wyłącznie w zmiennych środowiskowych: nie trafia do bazy ani do logów.
 *
 * Synchronizacja działa w jedną stronę: Dysk → CRM. Arkusz zostaje źródłem prawdy,
 * CRM liczy z niego budżet i niczego w nim nie zmienia.
 */

const SCOPE = "https://www.googleapis.com/auth/drive.readonly";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const API = "https://www.googleapis.com/drive/v3/files";
const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const SHEETS_MIME = "application/vnd.google-apps.spreadsheet";
const TIMEOUT_MS = 20_000;

export class DriveError extends Error {}

type ServiceAccount = { client_email: string; private_key: string };

export function serviceAccount(): ServiceAccount | null {
  const raw = process.env.GOOGLE_SERVICE_ACCOUNT_JSON?.trim();
  if (!raw) return null;
  try {
    const json = raw.startsWith("{") ? raw : Buffer.from(raw, "base64").toString("utf8");
    const parsed = JSON.parse(json) as Partial<ServiceAccount>;
    if (!parsed.client_email || !parsed.private_key) return null;
    return { client_email: parsed.client_email, private_key: parsed.private_key };
  } catch {
    return null;
  }
}

/** Adres konta usługi — pokazujemy go, bo plik trzeba mu udostępnić. Bez klucza. */
export function serviceAccountEmail(): string | null {
  return serviceAccount()?.client_email ?? null;
}

let cached: { token: string; expiresAt: number } | null = null;

const b64url = (v: string | Buffer) => Buffer.from(v).toString("base64url");

async function accessToken(): Promise<string> {
  if (cached && cached.expiresAt > Date.now() + 60_000) return cached.token;
  const sa = serviceAccount();
  if (!sa) throw new DriveError("Połączenie z Dyskiem Google nie jest skonfigurowane (brak GOOGLE_SERVICE_ACCOUNT_JSON).");
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = b64url(JSON.stringify({ iss: sa.client_email, scope: SCOPE, aud: TOKEN_URL, iat: now, exp: now + 3600 }));
  let signature: string;
  try {
    signature = createSign("RSA-SHA256").update(`${header}.${claims}`).sign(sa.private_key, "base64url");
  } catch {
    throw new DriveError("Klucz konta usługi Google jest nieprawidłowy — wklej ponownie cały plik JSON.");
  }
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: `${header}.${claims}.${signature}`,
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  }).catch(() => {
    throw new DriveError("Brak połączenia z Google — spróbuj ponownie za chwilę.");
  });
  if (!res.ok) throw new DriveError("Google odrzucił klucz konta usługi. Sprawdź, czy klucz nie został usunięty w Google Cloud.");
  const data = (await res.json()) as { access_token: string; expires_in: number };
  cached = { token: data.access_token, expiresAt: Date.now() + data.expires_in * 1000 };
  return data.access_token;
}

/** Link z Dysku albo samo ID → ID pliku. */
export function extractFileId(input: string): string | null {
  const s = input.trim();
  const fromPath = s.match(/\/d\/([A-Za-z0-9_-]{20,})/);
  if (fromPath) return fromPath[1];
  const fromQuery = s.match(/[?&]id=([A-Za-z0-9_-]{20,})/);
  if (fromQuery) return fromQuery[1];
  return /^[A-Za-z0-9_-]{20,}$/.test(s) ? s : null;
}

export type DriveFile = { id: string; name: string; mimeType: string; modifiedTime: Date; size: number | null };

async function driveFetch(url: string): Promise<Response> {
  const token = await accessToken();
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  }).catch(() => {
    throw new DriveError("Brak połączenia z Dyskiem Google — spróbuj ponownie za chwilę.");
  });
  if (res.status === 404 || res.status === 403) {
    throw new DriveError(
      `Konto usługi nie widzi tego pliku. Udostępnij plik (albo cały dysk współdzielony) adresowi ${serviceAccountEmail()} z rolą „Przeglądający”.`,
    );
  }
  if (!res.ok) throw new DriveError(`Dysk Google zwrócił błąd ${res.status}.`);
  return res;
}

export async function fileInfo(fileId: string): Promise<DriveFile> {
  const res = await driveFetch(
    `${API}/${encodeURIComponent(fileId)}?fields=id,name,mimeType,modifiedTime,size&supportsAllDrives=true`,
  );
  const f = (await res.json()) as { id: string; name: string; mimeType: string; modifiedTime: string; size?: string };
  return { id: f.id, name: f.name, mimeType: f.mimeType, modifiedTime: new Date(f.modifiedTime), size: f.size ? Number(f.size) : null };
}

/** Plik jako .xlsx: arkusz Google eksportujemy, plik Excela pobieramy wprost. */
export async function downloadXlsx(file: DriveFile): Promise<Buffer> {
  let url: string;
  if (file.mimeType === SHEETS_MIME) {
    url = `${API}/${encodeURIComponent(file.id)}/export?mimeType=${encodeURIComponent(XLSX_MIME)}`;
  } else if (file.mimeType === XLSX_MIME) {
    if (file.size !== null && file.size > MAX_XLSX_BYTES) throw new DriveError("Plik na Dysku jest za duży (limit 10 MB).");
    url = `${API}/${encodeURIComponent(file.id)}?alt=media&supportsAllDrives=true`;
  } else {
    throw new DriveError(
      `„${file.name}” to nie jest arkusz (typ ${file.mimeType}). Synchronizacja obsługuje Arkusze Google i pliki .xlsx; pojedynczą tabelę CSV wczytaj ręcznie.`,
    );
  }
  const res = await driveFetch(url);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > MAX_XLSX_BYTES) throw new DriveError("Plik na Dysku jest za duży (limit 10 MB).");
  return buf;
}
