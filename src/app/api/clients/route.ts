import { ORG_TYPE_SEGMENT } from "@/lib/domain";
import { prisma } from "@/lib/prisma";
import { ok, parseBody, withAuth } from "@/server/api";
import { requireSalesWrite } from "@/server/access";
import { audit } from "@/server/services/audit";
import { addInlinePerson } from "@/server/services/company";
import { assertNotSuppressed } from "@/server/services/privacy";
import { clientCreateWithPersonSchema } from "@/server/validators/schemas";

/** Nowa firma; opcjonalnie od razu z osobą kontaktową (zostaje kontaktem głównym). */
export const POST = withAuth("clients", async (user, req) => {
  requireSalesWrite(user);
  const { personName, personRole, personPhone, personEmail, ...input } = await parseBody(req, clientCreateWithPersonSchema);
  // Osoba, która wniosła sprzeciw albo zażądała usunięcia danych, nie wraca do bazy.
  if (personName?.trim()) await assertNotSuppressed(personEmail);
  const orgType = input.orgType ?? "INNY";
  const { client, person } = await prisma.$transaction(async (tx) => {
    const client = await tx.client.create({
      data: { ...input, orgType, segment: input.segment ?? ORG_TYPE_SEGMENT[orgType], ownerId: input.ownerId ?? user.id },
    });
    const person = await addInlinePerson(tx, client.id, { personName, personRole, personPhone, personEmail }, { primary: true });
    return { client, person };
  });
  await audit(user.id, "CREATE", "client", client.id, { name: client.name, segment: client.segment });
  if (person) await audit(user.id, "CREATE", "contact", person.id, { clientId: client.id, via: "client" });
  return ok({ id: client.id }, 201);
});
