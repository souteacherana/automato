import "server-only";
import { env } from "./env";
import { imageKind } from "./parse";

const API = "https://api.trello.com/1";

export type TrelloAttachment = { id: string; name: string; url: string; mimeType: string | null; date: string; isUpload: boolean };
export type TrelloCard = {
  id: string;
  name: string;
  desc: string;
  dueComplete: boolean;
  closed: boolean;
  shortUrl: string;
  idList: string;
  attachments: TrelloAttachment[];
};

function authHeader() {
  const { TRELLO_KEY, TRELLO_TOKEN } = env();
  return `OAuth oauth_consumer_key="${TRELLO_KEY}", oauth_token="${TRELLO_TOKEN}"`;
}

async function call<T>(method: string, path: string, params: Record<string, string> = {}): Promise<T> {
  const url = new URL(API + path);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const r = await fetch(url, { method, headers: { Authorization: authHeader() }, cache: "no-store" });
  if (!r.ok) throw new Error(`Trello ${method} ${path} -> ${r.status}: ${(await r.text()).slice(0, 200)}`);
  const text = await r.text();
  return (text ? JSON.parse(text) : null) as T;
}

export function boardRef(board: string): string {
  return board.match(/trello\.com\/b\/([A-Za-z0-9]+)/)?.[1] ?? board.trim();
}

const norm = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").trim().toUpperCase();

/** Cards das listas de dias (SEGUNDA-FEIRA ... QUINTA-FEIRA), em ordem. */
export async function liveCards(): Promise<{ list: string; card: TrelloCard }[]> {
  const { TRELLO_BOARD, TRELLO_LISTS } = env();
  const lists = await call<{ id: string; name: string }[]>("GET", `/boards/${boardRef(TRELLO_BOARD)}/lists`, { fields: "name", filter: "open" });
  const wanted = TRELLO_LISTS.split(",").map(norm);
  const chosen = lists.filter((l) => wanted.includes(norm(l.name)));
  if (!chosen.length) {
    throw new Error(`Nenhuma lista encontrada com os nomes ${TRELLO_LISTS}. Listas do quadro: ${lists.map((l) => l.name).join(", ")}`);
  }
  const out: { list: string; card: TrelloCard }[] = [];
  for (const l of chosen) {
    const cards = await call<TrelloCard[]>("GET", `/lists/${l.id}/cards`, {
      fields: "name,desc,dueComplete,closed,shortUrl,idList",
      attachments: "true",
      attachment_fields: "name,url,mimeType,date,isUpload",
    });
    for (const c of cards) if (!c.closed && /live/i.test(c.name)) out.push({ list: l.name, card: c });
  }
  return out;
}

let boardIdCache: string | null = null;

/** ID longo do quadro configurado em TRELLO_BOARD. */
export async function boardId(): Promise<string> {
  if (!boardIdCache) boardIdCache = (await call<{ id: string }>("GET", `/boards/${boardRef(env().TRELLO_BOARD)}`, { fields: "id" })).id;
  return boardIdCache;
}

export async function getCard(id: string): Promise<TrelloCard & { idBoard: string }> {
  return call<TrelloCard & { idBoard: string }>("GET", `/cards/${id}`, {
    fields: "name,desc,dueComplete,closed,shortUrl,idList,idBoard",
    attachments: "true",
    attachment_fields: "name,url,mimeType,date,isUpload",
  });
}

export type TrelloComment = { id: string; text: string; date: string };

export async function commentsFull(cardId: string): Promise<TrelloComment[]> {
  const acts = await call<{ id: string; date: string; data: { text: string } }[]>("GET", `/cards/${cardId}/actions`, {
    filter: "commentCard",
    fields: "data,date",
    limit: "1000",
  });
  return acts.map((a) => ({ id: a.id, text: a.data.text, date: a.date }));
}

export async function comments(cardId: string): Promise<string[]> {
  return (await commentsFull(cardId)).map((c) => c.text);
}

export async function addCommentFull(cardId: string, text: string): Promise<TrelloComment> {
  const a = await call<{ id: string; date: string }>("POST", `/cards/${cardId}/actions/comments`, { text });
  return { id: a.id, text, date: a.date };
}

export async function deleteComment(actionId: string): Promise<void> {
  await call("DELETE", `/actions/${actionId}`);
}

export async function addComment(cardId: string, text: string): Promise<void> {
  await call("POST", `/cards/${cardId}/actions/comments`, { text });
}

export async function markComplete(cardId: string): Promise<void> {
  await call("PUT", `/cards/${cardId}`, { dueComplete: "true" });
}

/** Imagem anexada mais recente (thumb), se houver. */
export function latestImage(card: TrelloCard): TrelloAttachment | null {
  // YouTube só aceita PNG/JPEG como thumb.
  const imgs = (card.attachments ?? []).filter(
    (a) => /^image\/(png|jpeg)$/i.test(a.mimeType ?? "") || /\.(png|jpe?g)(\?|$)/i.test(a.url),
  );
  imgs.sort((a, b) => a.date.localeCompare(b.date));
  return imgs.at(-1) ?? null;
}

export async function downloadAttachment(a: TrelloAttachment): Promise<{ bytes: ArrayBuffer; type: string }> {
  const u = new URL(a.url);
  const trusted = u.protocol === "https:" && (u.hostname === "trello.com" || u.hostname === "api.trello.com");
  const r = await fetch(u, { headers: trusted ? { Authorization: authHeader() } : {}, cache: "no-store" });
  if (!r.ok) throw new Error(`download da thumb falhou (${r.status})`);
  const bytes = await r.arrayBuffer();
  const type = imageKind(bytes);
  if (!type) throw new Error(`a imagem anexada "${a.name}" não é PNG/JPG`);
  if (bytes.byteLength > 2 * 1024 * 1024) throw new Error(`a imagem anexada "${a.name}" passa de 2 MB: envie pelo painel (ele reduz)`);
  return { bytes, type };
}
