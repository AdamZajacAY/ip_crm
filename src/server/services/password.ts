import bcrypt from "bcryptjs";

/**
 * Polityka haseł (zgodnie z NIST SP 800-63B): długość zamiast wymuszania znaków
 * specjalnych, odrzucanie haseł oczywistych, bez okresowej wymiany na siłę.
 */

export const PASSWORD_MIN = 12;
const BCRYPT_COST = 12;

/** Hasła z czołówki list wycieków i oczywiste dla polskiego biura projektowego. */
const COMMON = new Set([
  "123456789012",
  "1234567890ab",
  "qwertyuiop12",
  "qwertyuiopas",
  "password1234",
  "passwordpassword",
  "haslo1234567",
  "haslohaslo12",
  "zaq12wsxcde3",
  "1qaz2wsx3edc",
  "inicjatywaprojektowa",
  "inicjatywa123",
  "projektowa123",
  "architekt1234",
  "architektura1",
  "demo-ip-2027",
  "warszawa1234",
  "administrator",
  "administrator1",
]);

/** Małe litery bez polskich znaków: „Zieliński” i „zielinski” to dla nas to samo. */
function fold(value: string): string {
  return value
    .toLowerCase()
    .replace(/ł/g, "l")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

/** Zwraca opis problemu albo null, gdy hasło jest w porządku. */
export function passwordProblem(password: string, context: { email?: string; fullName?: string } = {}): string | null {
  if (password.length < PASSWORD_MIN) return `Hasło musi mieć minimum ${PASSWORD_MIN} znaków`;
  if (password.length > 200) return "Hasło może mieć najwyżej 200 znaków";
  const folded = fold(password);
  if (COMMON.has(folded)) return "To hasło jest zbyt popularne — wybierz inne";
  if (/^(.)\1+$/.test(password)) return "Hasło nie może składać się z jednego powtórzonego znaku";
  const local = context.email ? fold(context.email.split("@")[0]) : "";
  if (local.length >= 4 && folded.includes(local)) return "Hasło nie może zawierać adresu e-mail";
  for (const part of (context.fullName ?? "").trim().split(/\s+/)) {
    const name = fold(part);
    if (name.length >= 4 && folded.includes(name)) return "Hasło nie może zawierać imienia ani nazwiska";
  }
  return null;
}

export function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, BCRYPT_COST);
}

/**
 * Hash do porównania, gdy konto nie istnieje — logowanie trwa tyle samo niezależnie
 * od tego, czy adres jest w systemie, więc czas odpowiedzi nie zdradza kont.
 */
const DUMMY_HASH = "$2b$12$FKcy5Bqa5ia4xjb/DiI//.jYudAi/eJIOGGLdqQn5qLghSQRpgKZW"; // hash losowego, nieznanego nikomu ciągu

export async function verifyPassword(password: string, hash: string | null | undefined): Promise<boolean> {
  if (!hash) {
    await bcrypt.compare(password, DUMMY_HASH);
    return false;
  }
  return bcrypt.compare(password, hash);
}
