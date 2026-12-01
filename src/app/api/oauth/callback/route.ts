import { cookies } from "next/headers";
import { env } from "@/lib/env";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

function page(body: string) {
  return new Response(
    `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Conectar YouTube</title>
<style>body{font:15px/1.5 system-ui,sans-serif;max-width:760px;margin:40px auto;padding:0 20px;color:#1c1917}
code,textarea{font:13px ui-monospace,monospace}textarea{width:100%;height:5.5em;padding:8px;border:1px solid #d6d3d1;border-radius:8px}
.box{background:#fafaf9;border:1px solid #e7e5e4;border-radius:12px;padding:16px 20px;margin:16px 0}h1{font-size:22px}
a{color:#b91c1c}table{border-collapse:collapse}td{padding:4px 12px 4px 0;vertical-align:top}</style>${body}</html>`,
    { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } },
  );
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const jar = await cookies();
  const expected = jar.get("oauth_state")?.value;
  jar.delete("oauth_state");
  if (url.searchParams.get("error")) return page(`<h1>Autorização cancelada</h1><p><a href="/">Voltar</a></p>`);
  if (!expected || url.searchParams.get("state") !== expected) return page(`<h1>Link expirado</h1><p><a href="/api/oauth/start">Tentar de novo</a></p>`);

  const e = env();
  const tok = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code: url.searchParams.get("code") ?? "",
      client_id: e.GOOGLE_CLIENT_ID,
      client_secret: e.GOOGLE_CLIENT_SECRET,
      redirect_uri: `${url.origin}/api/oauth/callback`,
      grant_type: "authorization_code",
    }),
    cache: "no-store",
  }).then((r) => r.json());
  if (!tok.access_token) return page(`<h1>Falhou</h1><p>${esc(JSON.stringify(tok))}</p><p><a href="/api/oauth/start">Tentar de novo</a></p>`);
  if (!tok.refresh_token) {
    return page(`<h1>Faltou o refresh token</h1><p>O Google não devolveu o token permanente. Remova o acesso do app em
      <a href="https://myaccount.google.com/permissions" target="_blank">myaccount.google.com/permissions</a> e <a href="/api/oauth/start">conecte de novo</a>.</p>`);
  }

  const auth = { headers: { Authorization: `Bearer ${tok.access_token}` }, cache: "no-store" as const };
  const ch = await fetch("https://www.googleapis.com/youtube/v3/channels?part=id,snippet&mine=true", auth).then((r) => r.json());
  const channel = ch.items?.[0];
  if (!channel) return page(`<h1>Essa conta não tem canal</h1><p>Escolha a conta/canal das lives. <a href="/api/oauth/start">Tentar de novo</a></p>`);
  const st = await fetch("https://www.googleapis.com/youtube/v3/liveStreams?part=id,snippet,status&mine=true&maxResults=50", auth).then((r) => r.json());
  const streams: { id: string; snippet: { title: string }; status: { streamStatus: string } }[] = st.items ?? [];

  return page(`
<h1>Conectado no canal: ${esc(channel.snippet.title)}</h1>
<p><b>É esse o canal das lives?</b> Se não for, <a href="/api/oauth/start">conecte de novo</a> escolhendo o canal certo.</p>
<div class="box">
<p>Na Vercel, abra o projeto ➜ <b>Settings ➜ Environment Variables</b> e cadastre (depois faça <b>Redeploy</b>):</p>
<table>
<tr><td><code>YOUTUBE_CHANNEL_ID</code></td><td><code>${esc(channel.id)}</code></td></tr>
<tr><td><code>YOUTUBE_REFRESH_TOKEN</code></td><td><textarea readonly onclick="this.select()">${esc(tok.refresh_token)}</textarea></td></tr>
</table>
<p style="color:#78716c">O refresh token é uma senha do canal: não mande por WhatsApp/e-mail, só cole na Vercel (ou no .env.local para testar).</p>
</div>
<div class="box"><p><b>Chave de transmissão</b> (<code>YOUTUBE_STREAM_ID</code>): escolha a que vocês usam no OBS/StreamYard.</p>
<table>${streams.map((s) => `<tr><td><code>${esc(s.id)}</code></td><td>${esc(s.snippet.title)}</td><td>${esc(s.status.streamStatus)}</td></tr>`).join("") || "<tr><td>Nenhuma chave encontrada.</td></tr>"}</table>
</div>
<p><a href="/">Voltar ao painel</a></p>`);
}
