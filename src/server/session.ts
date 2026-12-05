import { cache } from "react";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import type { Role } from "@/lib/domain";
import { canRead, type ModuleKey } from "@/lib/rbac";

export type CurrentUser = {
  id: string;
  email: string;
  fullName: string;
  role: Role;
  position: string | null;
};

/**
 * Uprawnienia czytane świeżo z bazy przy każdym żądaniu — dezaktywacja konta,
 * zmiana roli albo hasła działa natychmiast, bez czekania na wygaśnięcie sesji.
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const session = await auth();
  const id = session?.user?.id;
  if (!id) return null;

  const user = await prisma.user.findUnique({
    where: { id },
    select: { id: true, email: true, fullName: true, role: true, isActive: true, position: true, sessionVersion: true },
  });
  if (!user || !user.isActive) return null;
  // Zmiana hasła, dezaktywacja albo „wyloguj wszędzie” podbija wersję — stare tokeny
  // przestają działać od razu, mimo że JWT formalnie jest jeszcze ważny.
  if ((session.user.sv ?? 0) !== user.sessionVersion) return null;

  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    role: user.role as Role,
    position: user.position,
  };
});

export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

export async function requireModule(module: ModuleKey): Promise<CurrentUser> {
  const user = await requireUser();
  if (!canRead(user.role, module)) redirect("/dashboard?brak-dostepu=" + module);
  return user;
}
