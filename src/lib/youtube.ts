import "server-only";
import { env } from "./env";
import { imageKind } from "./parse";

const API = "https://www.googleapis.com/youtube/v3";
const UPLOAD = "https://www.googleapis.com/upload/youtube/v3";
export const YT_SCOPE = "https://www.googleapis.com/auth/youtube";

let cached: { token: string; exp: number } | null = null;

export class YouTubeNotConnected extends Error {}

async function accessToken(): Promise<string> {
  if (cached && cached.exp > Date.now() + 60_000) return cached.token;
  const e = env();
  if (!e.YOUTUBE_REFRESH_TOKEN) throw new YouTubeNotConnected("YouTube ainda não conectado.");
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: e.GOOGLE_CLIENT_ID,
      client_secret: e.GOOGLE_CLIENT_SECRET,
      refresh_token: e.YOUTUBE_REFRESH_TOKEN,
      grant_type: "refresh_token",
    }),
    cache: "no-store",
  });
  const j = await r.json();
  if (!r.ok) throw new YouTubeNotConnected(`Autorização do YouTube inválida/expirada (${j.error ?? r.status}). Conecte de novo.`);
  cached = { token: j.access_token, exp: Date.now() + j.expires_in * 1000 };
  return cached.token;
}

async function yt<T>(method: string, path: string, params: Record<string, string>, body?: unknown, base = API): Promise<T> {
  const url = new URL(base + path);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const init: RequestInit = { method, headers: { Authorization: `Bearer ${await accessToken()}` }, cache: "no-store" };
  if (body instanceof ArrayBuffer || body instanceof Uint8Array) {
    init.body = body as BodyInit;
  } else if (body !== undefined) {
    (init.headers as Record<string, string>)["Content-Type"] = "application/json";
    init.body = JSON.stringify(body);
  }
  const r = await fetch(url, init);
  const text = await r.text();
  if (!r.ok) {
    let msg = text.slice(0, 300);
    try {
      msg = JSON.parse(text).error?.message ?? msg;
    } catch {}
    throw new Error(`YouTube ${path}: ${msg}`);
  }
  return (text ? JSON.parse(text) : null) as T;
}

export async function myChannel(): Promise<{ id: string; title: string } | null> {
  const r = await yt<{ items?: { id: string; snippet: { title: string } }[] }>("GET", "/channels", { part: "id,snippet", mine: "true" });
  const c = r.items?.[0];
  return c ? { id: c.id, title: c.snippet.title } : null;
}

/** Título e thumb atual de um vídeo, só se ele for do canal confirmado (nunca mexe em vídeo de outro canal). */
export async function videoDoCanal(id: string): Promise<{ id: string; title: string; thumb: string | null }> {
  const r = await yt<{ items?: { id: string; snippet: { title: string; channelId: string; thumbnails?: Record<string, { url: string }> } }[] }>(
    "GET",
    "/videos",
    { part: "snippet", id },
  );
  const v = r.items?.[0];
  if (!v) throw new Error("Vídeo não encontrado (confira o link).");
  if (v.snippet.channelId !== env().YOUTUBE_CHANNEL_ID) throw new Error("Esse vídeo não é do canal da Ana.");
  const t = v.snippet.thumbnails ?? {};
  return { id: v.id, title: v.snippet.title, thumb: (t.maxres ?? t.standard ?? t.high ?? t.medium)?.url ?? null };
}

export type LiveSemThumb = { id: string; title: string; quando: string; thumb: string | null };

/**
 * Lives já transmitidas que ainda estão com a thumb automática do YouTube (sem thumb personalizada).
 * `hasCustomThumbnail` só aparece para o dono do canal, que é a conta conectada.
 */
export async function livesSemThumb(maximo = 1000): Promise<{ lives: LiveSemThumb[]; truncado: boolean }> {
  const lives: { id: string; quando: string }[] = [];
  let pageToken = "";
  do {
    const r = await yt<{ items?: { id: string; snippet: { actualStartTime?: string; scheduledStartTime?: string } }[]; nextPageToken?: string }>(
      "GET",
      "/liveBroadcasts",
      { part: "id,snippet", broadcastStatus: "completed", broadcastType: "all", maxResults: "50", ...(pageToken ? { pageToken } : {}) },
    );
    for (const b of r.items ?? []) lives.push({ id: b.id, quando: b.snippet.actualStartTime ?? b.snippet.scheduledStartTime ?? "" });
    pageToken = r.nextPageToken ?? "";
  } while (pageToken && lives.length < maximo);
  // Passou do teto (mais de ~5 anos de lives): avisa na tela em vez de dizer que acabou.
  const truncado = !!pageToken;

  const out: LiveSemThumb[] = [];
  for (let i = 0; i < lives.length; i += 50) {
    const lote = lives.slice(i, i + 50);
    const r = await yt<{
      items?: { id: string; snippet: { title: string; thumbnails?: Record<string, { url: string }> }; contentDetails?: { hasCustomThumbnail?: boolean } }[];
    }>("GET", "/videos", { part: "snippet,contentDetails", id: lote.map((l) => l.id).join(",") });
    for (const v of r.items ?? []) {
      if (v.contentDetails?.hasCustomThumbnail) continue;
      const t = v.snippet.thumbnails ?? {};
      out.push({ id: v.id, title: v.snippet.title, quando: lote.find((l) => l.id === v.id)?.quando ?? "", thumb: (t.medium ?? t.high ?? t.default)?.url ?? null });
    }
  }
  return { lives: out.sort((a, b) => b.quando.localeCompare(a.quando)), truncado };
}

/** Títulos dos últimos vídeos enviados ao canal (para sugerir o próximo episódio da série). */
export async function titulosRecentes(): Promise<string[]> {
  const ch = await yt<{ items?: { contentDetails: { relatedPlaylists: { uploads: string } } }[] }>("GET", "/channels", { part: "contentDetails", mine: "true" });
  const uploads = ch.items?.[0]?.contentDetails.relatedPlaylists.uploads;
  if (!uploads) return [];
  const r = await yt<{ items?: { snippet: { title: string } }[] }>("GET", "/playlistItems", { part: "snippet", playlistId: uploads, maxResults: "50" });
  return (r.items ?? []).map((i) => i.snippet.title);
}

/**
 * Troca só o título do vídeo. O videos.update substitui o snippet inteiro, então lê o atual e devolve
 * descrição, tags, categoria e idioma como estavam (senão a descrição seria apagada).
 */
export async function atualizarTitulo(id: string, titulo: string): Promise<void> {
  const r = await yt<{
    items?: { snippet: { title: string; description?: string; tags?: string[]; categoryId: string; defaultLanguage?: string; defaultAudioLanguage?: string } }[];
  }>("GET", "/videos", { part: "snippet", id });
  const s = r.items?.[0]?.snippet;
  if (!s) throw new Error("Vídeo não encontrado.");
  await yt("PUT", "/videos", { part: "snippet" }, {
    id,
    snippet: {
      title: titulo,
      description: s.description ?? "",
      categoryId: s.categoryId,
      ...(s.tags ? { tags: s.tags } : {}),
      ...(s.defaultLanguage ? { defaultLanguage: s.defaultLanguage } : {}),
      ...(s.defaultAudioLanguage ? { defaultAudioLanguage: s.defaultAudioLanguage } : {}),
    },
  });
}

/** Trava de segurança: só opera no canal confirmado em YOUTUBE_CHANNEL_ID. */
export async function assertChannel(): Promise<{ id: string; title: string }> {
  const ch = await myChannel();
  const expected = env().YOUTUBE_CHANNEL_ID;
  if (!ch) throw new Error("A conta conectada não tem canal no YouTube.");
  if (!expected) throw new Error("YOUTUBE_CHANNEL_ID não configurado.");
  if (ch.id !== expected) throw new Error(`Conectado no canal "${ch.title}" (${ch.id}), mas o esperado é ${expected}. Conecte o canal certo.`);
  return ch;
}

export type Upcoming = { id: string; title: string; start: string };

export async function upcoming(): Promise<Upcoming[]> {
  const out: Upcoming[] = [];
  let pageToken = "";
  do {
    const r = await yt<{ items: { id: string; snippet: { title: string; scheduledStartTime?: string } }[]; nextPageToken?: string }>(
      "GET",
      "/liveBroadcasts",
      { part: "id,snippet", broadcastStatus: "upcoming", broadcastType: "all", maxResults: "50", ...(pageToken ? { pageToken } : {}) },
    );
    for (const b of r.items ?? []) out.push({ id: b.id, title: b.snippet.title, start: b.snippet.scheduledStartTime ?? "" });
    pageToken = r.nextPageToken ?? "";
  } while (pageToken);
  return out;
}

export async function broadcastExists(id: string): Promise<boolean> {
  return (await existingBroadcasts([id])).has(id);
}

/** Quais destes ids ainda existem no canal (uma chamada, até 50 ids). */
export async function existingBroadcasts(ids: string[]): Promise<Set<string>> {
  const out = new Set<string>();
  for (let i = 0; i < ids.length; i += 50) {
    const chunk = ids.slice(i, i + 50);
    const r = await yt<{ items?: { id: string }[] }>("GET", "/liveBroadcasts", { part: "id", id: chunk.join(","), maxResults: "50" });
    for (const b of r.items ?? []) out.add(b.id);
  }
  return out;
}

/** Garante a live vinculada à chave de stream (para lives encontradas/recuperadas). */
export async function ensureBound(id: string): Promise<string | null> {
  const streamId = env().YOUTUBE_STREAM_ID;
  if (!streamId) return null;
  try {
    const r = await yt<{ items?: { contentDetails?: { boundStreamId?: string } }[] }>("GET", "/liveBroadcasts", { part: "contentDetails", id });
    if (r.items?.[0]?.contentDetails?.boundStreamId) return null;
    await yt("POST", "/liveBroadcasts/bind", { part: "id", id, streamId });
    return null;
  } catch (err) {
    return `chave de stream: ${(err as Error).message}`;
  }
}

/**
 * Cria a live com latência ULTRA BAIXA. Se o YouTube recusar a combinação (ex.: ultrabaixa com DVR), tenta de novo
 * sem o DVR; se ainda assim recusar a latência, cria com a latência normal. Nada é criado numa tentativa recusada.
 */
export async function createBroadcast(p: { title: string; description: string; startIso: string }): Promise<{ id: string; avisos: string[] }> {
  const e = env();
  const criar = (latencyPreference: string, enableDvr: boolean) =>
    yt<{ id: string }>("POST", "/liveBroadcasts", { part: "snippet,status,contentDetails" }, {
      snippet: { title: p.title, description: p.description, scheduledStartTime: p.startIso },
      status: { privacyStatus: e.YOUTUBE_PRIVACY, selfDeclaredMadeForKids: false },
      contentDetails: {
        enableAutoStart: false,
        enableAutoStop: true,
        enableDvr,
        recordFromStart: true,
        latencyPreference,
        monitorStream: { enableMonitorStream: false },
      },
    });
  const recusaDeLatencia = (err: unknown) => /latenc|dvr/i.test((err as Error).message);
  try {
    return { id: (await criar("ultraLow", true)).id, avisos: [] };
  } catch (err) {
    if (!recusaDeLatencia(err)) throw err;
  }
  try {
    return { id: (await criar("ultraLow", false)).id, avisos: ["latência ultrabaixa: o YouTube não aceita DVR junto, a live foi criada sem DVR"] };
  } catch (err) {
    if (!recusaDeLatencia(err)) throw err;
    return { id: (await criar("normal", true)).id, avisos: [`latência ultrabaixa recusada pelo YouTube (${(err as Error).message}); criada com latência normal`] };
  }
}

const PLAYLIST_LIVES = "Clube do Meio Dia";
export const PLAYLIST_VIDEOS = "Passos de Crescimento";
const normaliza = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\s+/g, " ").trim();
const playlistsCache = new Map<string, string>();

/** Id da playlist do canal com este nome (sem diferenciar maiúsculas e acentos), ou null. */
export async function playlistPorNome(nome: string): Promise<string | null> {
  const chave = normaliza(nome);
  if (playlistsCache.has(chave)) return playlistsCache.get(chave)!;
  let pageToken = "";
  do {
    const r = await yt<{ items?: { id: string; snippet: { title: string } }[]; nextPageToken?: string }>("GET", "/playlists", {
      part: "snippet",
      mine: "true",
      maxResults: "50",
      ...(pageToken ? { pageToken } : {}),
    });
    for (const pl of r.items ?? []) playlistsCache.set(normaliza(pl.snippet.title), pl.id);
    pageToken = r.nextPageToken ?? "";
  } while (pageToken && !playlistsCache.has(chave));
  return playlistsCache.get(chave) ?? null;
}

/** Põe o vídeo na playlist, se ainda não estiver nela. */
export async function adicionarNaPlaylist(playlistId: string, videoId: string): Promise<"adicionado" | "ja-estava"> {
  const r = await yt<{ items?: unknown[] }>("GET", "/playlistItems", { part: "id", playlistId, videoId, maxResults: "1" });
  if (r.items?.length) return "ja-estava";
  await yt("POST", "/playlistItems", { part: "snippet" }, { snippet: { playlistId, resourceId: { kind: "youtube#video", videoId } } });
  return "adicionado";
}

/** Põe o vídeo na playlist com este nome do canal; devolve um aviso se não der. */
export async function colocarNaPlaylist(nome: string, videoId: string, idFixo?: string): Promise<string | null> {
  for (let tentativa = 0; tentativa < 2; tentativa++) {
    try {
      const id = idFixo || (await playlistPorNome(nome));
      if (!id) return `playlist "${nome}" não encontrada no canal`;
      await adicionarNaPlaylist(id, videoId);
      return null;
    } catch (err) {
      // A playlist guardada pode ter sido apagada ou renomeada: procura de novo pelo nome (uma vez).
      if (tentativa === 0 && !idFixo) {
        playlistsCache.clear();
        continue;
      }
      return `playlist "${nome}": ${(err as Error).message}`;
    }
  }
  return null;
}

/** Passos depois de criar. Falha em um não derruba os outros: vira aviso. */
export async function finishBroadcast(id: string, p: { title: string; description: string }): Promise<string[]> {
  const e = env();
  const problems: string[] = [];
  if (e.YOUTUBE_STREAM_ID) {
    try {
      await yt("POST", "/liveBroadcasts/bind", { part: "id", id, streamId: e.YOUTUBE_STREAM_ID });
    } catch (err) {
      problems.push(`chave de stream: ${(err as Error).message}`);
    }
  }
  try {
    await yt("PUT", "/videos", { part: "snippet" }, {
      id,
      snippet: { title: p.title, description: p.description, categoryId: e.YOUTUBE_CATEGORY_ID, defaultLanguage: "pt-BR", defaultAudioLanguage: "pt-BR" },
    });
  } catch (err) {
    problems.push(`categoria: ${(err as Error).message}`);
  }
  // Toda live entra na playlist "Clube do Meio Dia" (ou na de YOUTUBE_PLAYLIST_ID, se estiver configurada).
  const pl = await colocarNaPlaylist(PLAYLIST_LIVES, id, e.YOUTUBE_PLAYLIST_ID);
  if (pl) problems.push(pl);
  return problems;
}

/** Envia a thumb e devolve o endereço público dela (a maior que o YouTube informar), ou null. */
export async function setThumbnail(videoId: string, bytes: ArrayBuffer): Promise<string | null> {
  const type = imageKind(bytes);
  if (!type) throw new Error("a thumbnail precisa ser PNG ou JPG");
  if (bytes.byteLength > 2 * 1024 * 1024) throw new Error("thumbnail maior que 2 MB");
  const url = new URL(UPLOAD + "/thumbnails/set");
  url.searchParams.set("videoId", videoId);
  url.searchParams.set("uploadType", "media");
  const r = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${await accessToken()}`, "Content-Type": type },
    body: bytes,
    cache: "no-store",
  });
  if (!r.ok) {
    const t = await r.text();
    let msg = t.slice(0, 300);
    try {
      msg = JSON.parse(t).error?.message ?? msg;
    } catch {}
    throw new Error(`thumbnail: ${msg}`);
  }
  try {
    const t = (await r.json())?.items?.[0] ?? {};
    return (t.maxres ?? t.standard ?? t.high)?.url ?? null;
  } catch {
    return null;
  }
}

export async function listStreams(): Promise<{ id: string; title: string; status: string }[]> {
  const r = await yt<{ items?: { id: string; snippet: { title: string }; status: { streamStatus: string } }[] }>(
    "GET",
    "/liveStreams",
    { part: "id,snippet,status", mine: "true", maxResults: "50" },
  );
  return (r.items ?? []).map((s) => ({ id: s.id, title: s.snippet.title, status: s.status.streamStatus }));
}
