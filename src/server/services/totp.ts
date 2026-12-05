import { createHmac, randomBytes, randomInt } from "node:crypto";
import { sha256 } from "@/server/services/crypto";

/**
 * Kody jednorazowe TOTP (RFC 6238): 6 cyfr, krok 30 s, HMAC-SHA1 — standard aplikacji
 * Google Authenticator, Microsoft Authenticator, 1Password, Bitwarden.
 */

const STEP_SECONDS = 30;
const DIGITS = 6;
/** Tolerancja zegara telefonu: poprzedni i następny krok (±30 s). */
const WINDOW = 1;

const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function base32Encode(buf: Buffer): string {
  let bits = 0;
  let value = 0;
  let out = "";
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += B32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}

export function base32Decode(input: string): Buffer {
  const clean = input.replace(/[\s=-]/g, "").toUpperCase();
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const ch of clean) {
    const idx = B32.indexOf(ch);
    if (idx === -1) throw new Error("Nieprawidłowy znak base32");
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

/** 160-bitowy sekret (zalecenie RFC 4226) zakodowany base32. */
export function generateSecret(): string {
  return base32Encode(randomBytes(20));
}

export function currentStep(now = Date.now()): number {
  return Math.floor(now / 1000 / STEP_SECONDS);
}

export function codeForStep(secret: string, step: number): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const hmac = createHmac("sha1", base32Decode(secret)).update(counter).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const bin = ((hmac[offset] & 0x7f) << 24) | (hmac[offset + 1] << 16) | (hmac[offset + 2] << 8) | hmac[offset + 3];
  return String(bin % 10 ** DIGITS).padStart(DIGITS, "0");
}

/**
 * Sprawdza kod i zwraca krok, w którym był ważny (albo null). Kod z kroku nie późniejszego
 * niż ostatnio użyty jest odrzucany — podsłuchany kod nie zadziała drugi raz.
 */
export function verifyCode(secret: string, code: string, lastStep: number | null, now = Date.now()): number | null {
  const clean = code.replace(/\s/g, "");
  if (!/^\d{6}$/.test(clean)) return null;
  const step = currentStep(now);
  for (let delta = -WINDOW; delta <= WINDOW; delta++) {
    const s = step + delta;
    if (lastStep !== null && s <= lastStep) continue;
    if (codeForStep(secret, s) === clean) return s;
  }
  return null;
}

export function otpauthUri(secret: string, account: string, issuer = "IP CRM"): string {
  const label = encodeURIComponent(`${issuer}:${account}`);
  const params = new URLSearchParams({ secret, issuer, algorithm: "SHA1", digits: String(DIGITS), period: String(STEP_SECONDS) });
  return `otpauth://totp/${label}?${params.toString()}`;
}

// ── Kody awaryjne ──────────────────────────────────────────────────────────

const RC_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789"; // bez 0/o, 1/l/i

/** Dziesięć kodów w formacie xxxx-xxxx. Pokazywane raz; w bazie tylko skróty. */
export function generateRecoveryCodes(count = 10): { plain: string[]; hashes: string[] } {
  const plain = Array.from({ length: count }, () => {
    const chars = Array.from({ length: 8 }, () => RC_ALPHABET[randomInt(RC_ALPHABET.length)]).join("");
    return `${chars.slice(0, 4)}-${chars.slice(4)}`;
  });
  return { plain, hashes: plain.map(hashRecoveryCode) };
}

export function normalizeRecoveryCode(code: string): string {
  return code.trim().toLowerCase().replace(/[^a-z0-9]/g, "");
}

export function hashRecoveryCode(code: string): string {
  return sha256(`ip-crm-recovery:${normalizeRecoveryCode(code)}`);
}

/** Kod TOTP ma 6 cyfr, kod awaryjny 8 znaków — długość wystarcza do rozróżnienia. */
export function looksLikeRecoveryCode(code: string): boolean {
  return normalizeRecoveryCode(code).length === 8;
}
