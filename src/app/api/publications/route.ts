import { prisma } from "@/lib/prisma";
import { dateOnlyUtc, dayKey } from "@/lib/format";
import { ok, parseBody, withAuth } from "@/server/api";
import { requireSalesWrite } from "@/server/access";
import { audit } from "@/server/services/audit";
import { publicationCreateSchema } from "@/server/validators/schemas";

export const POST = withAuth("sources", async (user, req) => {
  requireSalesWrite(user);
  const input = await parseBody(req, publicationCreateSchema);
  const pub = await prisma.publication.create({
    data: {
      ...input,
      authorId: input.authorId ?? user.id,
      publishedAt:
        input.status === "OPUBLIKOWANA" ? (input.publishedAt ?? dateOnlyUtc(dayKey(new Date()))) : input.publishedAt,
    },
  });
  await audit(user.id, "CREATE", "publication", pub.id, { title: pub.title });
  return ok({ id: pub.id }, 201);
});
