import { prisma } from "@/lib/prisma";
import { ok, withAuth } from "@/server/api";
import { audit } from "@/server/services/audit";

/** „Wyloguj ze wszystkich urządzeń” — np. po zgubieniu laptopa albo logowaniu na cudzym komputerze. */
export const POST = withAuth("account", async (user) => {
  await prisma.user.update({ where: { id: user.id }, data: { sessionVersion: { increment: 1 } } });
  await audit(user.id, "LOGOUT_ALL", "user", user.id);
  return ok({ relogin: true });
});
