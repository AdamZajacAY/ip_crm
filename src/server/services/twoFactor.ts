import QRCode from "qrcode";
import { prisma } from "@/lib/prisma";
import { ApiError } from "@/server/api";
import { audit } from "@/server/services/audit";
import { decrypt, encrypt } from "@/server/services/crypto";
import {
  generateRecoveryCodes,
  generateSecret,
  hashRecoveryCode,
  looksLikeRecoveryCode,
  otpauthUri,
  verifyCode,
} from "@/server/services/totp";

/**
 * Weryfikacja dwuetapowa: hasło + kod z aplikacji w telefonie. Włączana przez użytkownika
 * w „Moje konto”; administrator może ją zresetować (zgubiony telefon), ale nie może jej
 * włączyć za kogoś — sekret widzi wyłącznie właściciel konta.
 */

type SecondFactorUser = { id: string; totpSecret: string | null; totpLastStep: number | null; recoveryCodes: string[] };

/**
 * Sprawdza kod przy logowaniu i od razu go „zużywa”: kod TOTP przesuwa ostatni użyty krok,
 * kod awaryjny znika z listy. Oba zapisy są warunkowe w bazie, więc dwa równoległe
 * logowania tym samym kodem nie przejdą obydwa.
 */
export async function consumeSecondFactor(user: SecondFactorUser, code: string): Promise<"totp" | "recovery" | null> {
  if (!user.totpSecret || !code) return null;

  if (looksLikeRecoveryCode(code)) {
    const hash = hashRecoveryCode(code);
    if (!user.recoveryCodes.includes(hash)) return null;
    const removed = await prisma.$executeRaw`
      UPDATE "uzytkownicy" SET "recoveryCodes" = array_remove("recoveryCodes", ${hash})
      WHERE "id" = ${user.id} AND ${hash} = ANY("recoveryCodes")`;
    if (removed !== 1) return null;
    await audit(user.id, "RECOVERY_CODE_USED", "user", user.id, { left: user.recoveryCodes.length - 1 });
    return "recovery";
  }

  let secret: string;
  try {
    secret = decrypt(user.totpSecret);
  } catch {
    // Zmieniony AUTH_SECRET — sekret nie do odczytania. Administrator resetuje 2FA.
    console.error("[2fa] nie można odszyfrować sekretu użytkownika", user.id);
    return null;
  }
  const step = verifyCode(secret, code, user.totpLastStep);
  if (step === null) return null;
  const updated = await prisma.user.updateMany({
    where: { id: user.id, OR: [{ totpLastStep: null }, { totpLastStep: { lt: step } }] },
    data: { totpLastStep: step },
  });
  return updated.count === 1 ? "totp" : null;
}

/** Krok 1: nowy sekret „w zawieszeniu” + kod QR do zeskanowania. Aktywny dopiero po kroku 2. */
export async function beginSetup(userId: string, email: string) {
  const secret = generateSecret();
  await prisma.user.update({ where: { id: userId }, data: { totpPendingSecret: encrypt(secret) } });
  const uri = otpauthUri(secret, email);
  const qr = await QRCode.toDataURL(uri, { margin: 1, width: 220, errorCorrectionLevel: "M" });
  // Sekret w grupach po 4 znaki — do ręcznego wpisania, gdy skanowanie nie działa.
  return { qr, secret: secret.match(/.{1,4}/g)!.join(" ") };
}

/** Krok 2: poprawny kod potwierdza, że aplikacja ma sekret. Zwraca kody awaryjne (pokazywane raz). */
export async function confirmSetup(userId: string, code: string) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { totpPendingSecret: true } });
  if (!user.totpPendingSecret) throw new ApiError(409, "Najpierw zeskanuj kod QR");
  const secret = decrypt(user.totpPendingSecret);
  const step = verifyCode(secret, code, null);
  if (step === null) throw new ApiError(422, "Nieprawidłowy kod — sprawdź, czy zegar telefonu jest ustawiony automatycznie");

  const recovery = generateRecoveryCodes();
  await prisma.user.update({
    where: { id: userId },
    data: {
      totpSecret: user.totpPendingSecret,
      totpPendingSecret: null,
      totpEnabledAt: new Date(),
      totpLastStep: step,
      recoveryCodes: recovery.hashes,
    },
  });
  await audit(userId, "2FA_ENABLED", "user", userId);
  return recovery.plain;
}

export async function regenerateRecoveryCodes(userId: string) {
  const recovery = generateRecoveryCodes();
  await prisma.user.update({ where: { id: userId }, data: { recoveryCodes: recovery.hashes } });
  await audit(userId, "2FA_RECOVERY_REGENERATED", "user", userId);
  return recovery.plain;
}

export async function disableTwoFactor(userId: string, actorId: string) {
  await prisma.user.update({
    where: { id: userId },
    data: {
      totpSecret: null,
      totpPendingSecret: null,
      totpEnabledAt: null,
      totpLastStep: null,
      recoveryCodes: [],
      // Reset przez administratora wylogowuje osobę ze wszystkich urządzeń.
      ...(userId !== actorId ? { sessionVersion: { increment: 1 } } : {}),
    },
  });
  await audit(actorId, userId === actorId ? "2FA_DISABLED" : "2FA_RESET", "user", userId);
}
