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
  type Stream = { id: string; snippet: { title: string }; status: { streamStatus: string }; cdn?: { ingestionInfo?: { streamName?: string } } };
  const streams: Stream[] = [];
  let pageToken = "";
  do {
    const st = await fetch(
      `https://www.googleapis.com/youtube/v3/liveStreams?part=id,snippet,status,cdn&mine=true&maxResults=50${pageToken ? `&pageToken=${pageToken}` : ""}`,
      auth,
    ).then((r) => r.json());
    streams.push(...(st.items ?? []));
    pageToken = st.nextPageToken ?? "";
  } while (pageToken && streams.length < 200);

  // Qual chave foi usada nas lives recentes do canal (a mais usada é a do OBS/StreamYard).
  const usage = new Map<string, { count: number; last: string; lastTitle: string }>();
  for (const status of ["completed", "upcoming", "active"]) {
    const b = await fetch(
      `https://www.googleapis.com/youtube/v3/liveBroadcasts?part=snippet,contentDetails&broadcastStatus=${status}&broadcastType=all&maxResults=50`,
      auth,
    ).then((r) => r.json());
    for (const it of b.items ?? []) {
      const sid: string | undefined = it.contentDetails?.boundStreamId;
      if (!sid) continue;
      const when: string = it.snippet?.actualStartTime ?? it.snippet?.scheduledStartTime ?? it.snippet?.publishedAt ?? "";
      const u = usage.get(sid) ?? { count: 0, last: "", lastTitle: "" };
      u.count++;
      if (when > u.last) {
        u.last = when;
        u.lastTitle = it.snippet?.title ?? "";
      }
      usage.set(sid, u);
    }
  }
  streams.sort((a, b) => (usage.get(b.id)?.count ?? 0) - (usage.get(a.id)?.count ?? 0) || (usage.get(b.id)?.last ?? "").localeCompare(usage.get(a.id)?.last ?? ""));
  const best = streams.find((s) => usage.has(s.id));
  const fmt = (iso: string) => (iso ? new Date(iso).toLocaleDateString("pt-BR", { timeZone: "America/Campo_Grande" }) : "");
  const keyEnd = (s: Stream) => {
    const k = s.cdn?.ingestionInfo?.streamName ?? "";
    return k ? `…${k.slice(-4)}` : "";
  };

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
<div class="box"><p><b>Chave de transmissão</b> (<code>YOUTUBE_STREAM_ID</code>)</p>
${
  best
    ? `<p style="background:#ecfdf5;border:1px solid #6ee7b7;border-radius:8px;padding:10px 12px">
        <b>Use esta:</b> <code>${esc(best.id)}</code><br/>
        Foi usada em ${usage.get(best.id)!.count} live(s) recente(s), a última em ${esc(fmt(usage.get(best.id)!.last))}
        (“${esc(usage.get(best.id)!.lastTitle)}”). Final da chave no OBS: <code>${esc(keyEnd(best))}</code></p>`
    : `<p>Nenhuma live recente com chave vinculada. Compare o <b>final da chave</b> abaixo com a chave configurada no OBS/StreamYard.</p>`
}
<table>
<tr><td><b>id (copie este)</b></td><td><b>nome</b></td><td><b>final da chave</b></td><td><b>lives recentes</b></td></tr>
${
  streams
    .map((s) => {
      const u = usage.get(s.id);
      const mark = s.id === best?.id ? ' style="background:#ecfdf5"' : "";
      return `<tr${mark}><td><code>${esc(s.id)}</code></td><td>${esc(s.snippet.title)}</td><td><code>${esc(keyEnd(s))}</code></td><td>${
        u ? `${u.count} (última ${esc(fmt(u.last))})` : "—"
      }</td></tr>`;
    })
    .join("") || "<tr><td>Nenhuma chave encontrada.</td></tr>"
}
</table>
</div>
<p><a href="/">Voltar ao painel</a></p>`);
}
