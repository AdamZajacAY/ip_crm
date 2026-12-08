import { ok, parseBody, withAuth } from "@/server/api";
import { createNote } from "@/server/services/notes";
import { noteCreateSchema } from "@/server/validators/schemas";

export const POST = withAuth("activities", async (user, req) => {
  const input = await parseBody(req, noteCreateSchema);
  const note = await createNote(user, input);
  return ok({ id: note.id }, 201);
});
