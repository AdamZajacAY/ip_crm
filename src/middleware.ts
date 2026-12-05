import NextAuth from "next-auth";
import { authConfig } from "@/lib/auth.config";

const { auth } = NextAuth(authConfig);

/**
 * Middleware sprawdza wyłącznie obecność sesji (edge, bez bazy). Rola i status
 * konta są czytane świeżo z bazy w `requireUser()` — dezaktywacja działa od razu.
 */
export default auth((req) => {
  const isLoggedIn = !!req.auth;
  const { pathname } = req.nextUrl;

  if (pathname === "/login") {
    if (isLoggedIn) return Response.redirect(new URL("/dashboard", req.nextUrl));
    return;
  }
  if (!isLoggedIn) {
    if (pathname.startsWith("/api/")) {
      return Response.json({ error: "Wymagane logowanie" }, { status: 401 });
    }
    const url = new URL("/login", req.nextUrl);
    url.searchParams.set("callbackUrl", pathname);
    return Response.redirect(url);
  }
});

export const config = {
  matcher: ["/((?!api/auth|_next/static|_next/image|favicon.ico|icon.svg|.*\\.svg$|.*\\.png$).*)"],
};
