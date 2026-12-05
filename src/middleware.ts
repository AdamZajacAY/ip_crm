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

  // Strony publiczne: logowanie i informacja o przetwarzaniu danych (RODO).
  // Zalogowanego użytkownika z /login przekierowuje sama strona — po sprawdzeniu w bazie,
  // że sesja jest wciąż ważna. Middleware widzi tylko JWT, a unieważniona sesja
  // (zmiana hasła, dezaktywacja) dawałaby tu pętlę /login ⇄ /dashboard.
  if (pathname === "/login" || pathname === "/rodo") return;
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
  matcher: ["/((?!api/auth|_next/static|_next/image|favicon.ico|icon.svg|robots.txt).*)"],
};
