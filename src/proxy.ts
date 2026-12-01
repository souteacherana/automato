import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, validSession } from "@/lib/session";

// Tudo exige login, menos a tela de login, a política de privacidade (pública, exigida pelo Google) e o cron (CRON_SECRET).
export async function proxy(request: NextRequest) {
  const ok = await validSession(process.env.SESSION_SECRET, request.cookies.get(SESSION_COOKIE)?.value);
  if (ok) return NextResponse.next();
  if (request.nextUrl.pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  }
  return NextResponse.redirect(new URL("/login", request.url));
}

export const config = {
  matcher: ["/((?!login|privacidade|api/login|api/cron|_next/static|_next/image|favicon.ico).*)"],
};
