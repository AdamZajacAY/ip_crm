import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { authConfig } from "@/lib/auth.config";
import { checkLoginRateLimit, recordLoginAttempt, clientIp } from "@/server/services/loginGuard";

/**
 * Logowanie hasłem z blokadą prób (wzorzec ELEVATE OS). Rola i status konta
 * są czytane świeżo z bazy przy każdym żądaniu w `getCurrentUser()`.
 */
export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      credentials: { email: {}, password: {} },
      async authorize(credentials, request) {
        const email = String(credentials?.email ?? "").trim().toLowerCase();
        const password = String(credentials?.password ?? "");
        if (!email || !password) return null;

        const ip = clientIp(request?.headers);
        if (!(await checkLoginRateLimit(email, ip))) return null;

        const user = await prisma.user.findUnique({ where: { email } });
        const ok =
          !!user?.passwordHash && user.isActive && (await bcrypt.compare(password, user.passwordHash));

        await recordLoginAttempt(email, ip, ok);
        if (!ok || !user) return null;

        await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
        return { id: user.id, email: user.email, name: user.fullName, role: user.role };
      },
    }),
  ],
});
