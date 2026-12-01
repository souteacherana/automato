/**
 * Tira o ID de um vídeo do YouTube de um link colado (ou do próprio ID). Aceita:
 * youtube.com/watch?v=ID, youtu.be/ID, youtube.com/live/ID, /shorts/ID, /embed/ID,
 * studio.youtube.com/video/ID/... e o ID sozinho (11 caracteres).
 */
export function idDoVideo(texto: string): string | null {
  const t = texto.trim();
  if (/^[\w-]{11}$/.test(t)) return t;
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(t) ? t : `https://${t}`);
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^(www|m|music)\./, "");
  let id: string | null = null;
  if (host === "youtu.be") id = url.pathname.split("/")[1] ?? null;
  else if (host === "youtube.com" || host === "studio.youtube.com") {
    id = url.searchParams.get("v") ?? url.pathname.match(/^\/(?:live|shorts|embed|video|v)\/([\w-]{11})/)?.[1] ?? null;
  }
  return id && /^[\w-]{11}$/.test(id) ? id : null;
}
