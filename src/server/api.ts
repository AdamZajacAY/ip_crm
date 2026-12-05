import { NextResponse } from "next/server";
import { ZodError, type ZodType } from "zod";
import { getCurrentUser, type CurrentUser } from "@/server/session";
import { canRead, type ModuleKey } from "@/lib/rbac";

/** Błąd domenowy z kodem HTTP — rzucany z usług, łapany w `withAuth`. */
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export function fail(status: number, message: string, details?: unknown) {
  return NextResponse.json({ error: message, details }, { status });
}

export function ok<T>(data: T, status = 200) {
  return NextResponse.json(data, { status });
}

/**
 * Brama API (wzorzec ELEVATE OS): świeży użytkownik z bazy, dostęp do modułu,
 * jednolite błędy 401 / 403 / 404 / 409 / 422 / 500.
 */
export function withAuth<T>(
  module: ModuleKey,
  handler: (user: CurrentUser, req: Request, ctx: T) => Promise<Response>,
) {
  return async (req: Request, ctx: T): Promise<Response> => {
    const user = await getCurrentUser();
    if (!user) return fail(401, "Wymagane logowanie");
    if (!canRead(user.role, module)) return fail(403, "Brak uprawnień do modułu");
    try {
      return await handler(user, req, ctx);
    } catch (err) {
      if (err instanceof ApiError) return fail(err.status, err.message);
      if (err instanceof ZodError) return fail(422, "Nieprawidłowe dane", err.issues);
      if (isPrismaNotFound(err)) return fail(404, "Nie znaleziono rekordu");
      console.error(`[API ${module}]`, err);
      return fail(500, "Błąd serwera");
    }
  };
}

function isPrismaNotFound(err: unknown): boolean {
  return typeof err === "object" && err !== null && (err as { code?: string }).code === "P2025";
}

/** Parsuje i waliduje ciało żądania; błąd walidacji łapie `withAuth` (422). */
export async function parseBody<S extends ZodType>(req: Request, schema: S): Promise<S["_output"]> {
  const json = await req.json().catch(() => ({}));
  return schema.parse(json) as S["_output"];
}

export type IdContext = { params: Promise<{ id: string }> };
