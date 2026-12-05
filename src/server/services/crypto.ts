import { createCipheriv, createDecipheriv, createHash, hkdfSync, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * Szyfrowanie sekretów w spoczynku (wzorzec ELEVATE OS): AES-256-GCM, klucz wyprowadzony
 * z AUTH_SECRET przez HKDF z osobną etykietą. GCM szyfruje i uwierzytelnia — podmiana
 * szyfrogramu w bazie kończy się błędem, a nie cichym zwróceniem śmieci.
 *
 * Wyciek bazy albo kopii zapasowej nie oddaje sekretów weryfikacji dwuetapowej.
 * Uwaga: zmiana AUTH_SECRET unieważnia zaszyfrowane sekrety — użytkownicy z włączoną
 * weryfikacją dwuetapową muszą ją wtedy włączyć ponownie (administrator ją resetuje).
 */

const VERSION = "v1";

function key(): Buffer {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 32) throw new Error("AUTH_SECRET musi mieć co najmniej 32 znaki");
  return Buffer.from(hkdfSync("sha256", secret, "ip-crm", "ip-crm:secrets-at-rest:v1", 32));
}

export function encrypt(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [VERSION, iv.toString("base64url"), tag.toString("base64url"), data.toString("base64url")].join(".");
}

export function decrypt(payload: string): string {
  const [version, iv, tag, data] = payload.split(".");
  if (version !== VERSION || !iv || !tag || !data) throw new Error("Nieznany format szyfrogramu");
  const decipher = createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64url"));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(data, "base64url")), decipher.final()]).toString("utf8");
}

export function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

/** Porównanie stałoczasowe — długość nie zdradza zawartości. */
export function safeEqual(a: string, b: string): boolean {
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}
