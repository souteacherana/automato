import { NextResponse } from "next/server";
import { SESSION_COOKIE, makeSession, samePassword } from "@/lib/session";

export async function POST(request: Request) {
  const form = await request.formData();
  const pass = String(form.get("senha") ?? "");
  const { APP_PASSWORD, SESSION_SECRET } = process.env;
  const back = (q: string) => NextResponse.redirect(new URL(`/login${q}`, request.url), 303);
  if (!APP_PASSWORD || !SESSION_SECRET) return back("?erro=config");
  if (!(await samePassword(SESSION_SECRET, pass, APP_PASSWORD))) return back("?erro=senha");
  const res = NextResponse.redirect(new URL("/", request.url), 303);
  res.cookies.set(SESSION_COOKIE, await makeSession(SESSION_SECRET), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 30 * 86400,
  });
  return res;
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(SESSION_COOKIE);
  return res;
}
