import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { prisma } from "@/lib/prisma";
import { authConfig } from "@/lib/auth.config";
import { checkLoginRateLimit, recordLoginAttempt, clientIp } from "@/server/services/loginGuard";
import { verifyPassword } from "@/server/services/password";
import { consumeSecondFactor } from "@/server/services/twoFactor";

/** Hasło poprawne, konto ma weryfikację dwuetapową — formularz pokazuje pole na kod. */
class TwoFactorRequired extends CredentialsSignin {
  code = "2fa_required";
}
/** Zły albo zużyty kod — liczy się jako nieudana próba logowania. */
class TwoFactorInvalid extends CredentialsSignin {
  code = "2fa_invalid";
}

/**
 * Logowanie hasłem z blokadą prób i opcjonalną weryfikacją dwuetapową (TOTP).
 * Rola, status konta i wersja sesji są czytane świeżo z bazy przy każdym żądaniu
 * w `getCurrentUser()`.
 */
export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      credentials: { email: {}, password: {}, code: {} },
      async authorize(credentials, request) {
        const email = String(credentials?.email ?? "").trim().toLowerCase();
        const password = String(credentials?.password ?? "");
        const code = String(credentials?.code ?? "").trim();
        if (!email || !password || email.length > 254 || password.length > 200 || code.length > 20) return null;

        const ip = clientIp(request?.headers);
        if (!(await checkLoginRateLimit(email, ip))) return null;

        const user = await prisma.user.findUnique({ where: { email } });
        // Porównanie hasła zawsze — także dla nieistniejącego konta (stały czas odpowiedzi).
        const passwordOk = await verifyPassword(password, user?.passwordHash);
        const ok = passwordOk && !!user && user.isActive && !user.anonymizedAt;

        if (!ok || !user) {
          await recordLoginAttempt(email, ip, false);
          return null;
        }

        if (user.totpSecret) {
          if (!code) throw new TwoFactorRequired();
          const factor = await consumeSecondFactor(user, code);
          if (!factor) {
            await recordLoginAttempt(email, ip, false);
            throw new TwoFactorInvalid();
          }
        }

        await recordLoginAttempt(email, ip, true);
        await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
        return { id: user.id, email: user.email, name: user.fullName, role: user.role, sessionVersion: user.sessionVersion };
      },
    }),
  ],
});
