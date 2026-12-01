import { NextResponse } from "next/server";
import { env } from "@/lib/env";
import { YT_SCOPE } from "@/lib/youtube";

export async function GET(request: Request) {
  const origin = new URL(request.url).origin;
  const state = crypto.randomUUID();
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.search = new URLSearchParams({
    client_id: env().GOOGLE_CLIENT_ID,
    redirect_uri: `${origin}/api/oauth/callback`,
    response_type: "code",
    scope: YT_SCOPE,
    access_type: "offline",
    prompt: "select_account consent", // sempre deixa escolher conta/canal
    include_granted_scopes: "true",
    state,
  }).toString();
  const res = NextResponse.redirect(url);
  res.cookies.set("oauth_state", state, { httpOnly: true, sameSite: "lax", secure: origin.startsWith("https"), path: "/", maxAge: 600 });
  return res;
}
