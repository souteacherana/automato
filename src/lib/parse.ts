// Lê o card da expert (texto livre, mas com padrão) e extrai os dados da live.
// Sem dependências: usado no servidor e nos testes (node --test).

export const LIVE_HOUR_LOCAL = 11;
export const LIVE_MINUTE = 15;
export const UTC_OFFSET_HOURS = -4; // Campo Grande (America/Campo_Grande), sem horário de verão

export type ParsedCard = {
  dateKey: string | null; // "2026-12-01"
  startIso: string | null; // "2026-12-01T15:15:00.000Z"
  title: string;
  description: string;
  problems: string[]; // impedem agendar automático (precisa revisão)
};

// dd/mm ou dd.mm, ano opcional só com / ou . (e não seguido de dígito/"h", p/ não confundir com horário).
const DATE_IN_NAME = /(?<!\d)(\d{1,2})\s*[\/.]\s*(\d{1,2})(?:[\/.](\d{4}|\d{2})(?![\dh]))?(?![\d])/gi;

/** Data da live a partir do nome do card ("LIVE - 01/12"). Ano: o mais próximo de `now`. */
export function dateFromName(name: string, now: Date): string | null {
  const all = [...name.matchAll(DATE_IN_NAME)];
  const m = all.at(-1);
  if (!m) return null;
  const day = Number(m[1]);
  const month = Number(m[2]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  let years: number[];
  if (m[3]) {
    const y = Number(m[3]);
    years = [y < 100 ? 2000 + y : y];
  } else {
    const y = now.getUTCFullYear();
    years = [y - 1, y, y + 1];
  }
  let best: { key: string; dist: number } | null = null;
  for (const y of years) {
    const t = Date.UTC(y, month - 1, day);
    const d = new Date(t);
    if (d.getUTCMonth() !== month - 1) continue; // 31/02 etc.
    // Preferimos datas futuras: passado conta em dobro na distância.
    const diff = t - now.getTime();
    const dist = diff >= -2 * 86400e3 ? Math.abs(diff) : Math.abs(diff) * 2;
    const key = `${y}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    if (!best || dist < best.dist) best = { key, dist };
  }
  return best?.key ?? null;
}

export function startIsoFor(dateKey: string): string {
  const [y, mo, d] = dateKey.split("-").map(Number);
  return new Date(Date.UTC(y, mo - 1, d, LIVE_HOUR_LOCAL - UTC_OFFSET_HOURS, LIVE_MINUTE)).toISOString();
}

/** Markdown do Trello -> texto puro para a descrição do YouTube. */
export function markdownToPlain(md: string): string {
  return md
    .replace(/\r\n/g, "\n")
    .replace(/\\\n/g, "\n") // quebra de linha forçada (Shift+Enter)
    .replace(/ {2,}\n/g, "\n")
    .replace(/&nbsp;/g, " ")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/^\s{0,3}#{1,6}\s+/gm, "") // títulos
    .replace(/\[([^\]]+)\]\((https?:[^)\s]+)(?:\s+"[^"]*")?\)/g, (_, t, u) => (t === u ? u : `${t} ${u}`)) // links
    .replace(/(\*\*|__)(.+?)\1/g, "$2") // negrito
    .replace(/(^|[\s(])[*_]([^*_\n]+)[*_](?=[\s).,!?:;]|$)/gm, "$1$2") // itálico
    .replace(/^\s*[-*]\s+/gm, "• ") // listas
    .replace(/^\s*>\s?/gm, "") // citação
    .replace(/\\([!-\/:-@\[-`{-~])/g, "$1") // escapes do markdown (CommonMark)
    .replace(/[<>]/g, "") // YouTube não aceita < >
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Limpa o título. NÃO corta: título > 100 caracteres vira problema para revisar. */
export function cleanTitle(s: string): string {
  return markdownToPlain(s).replace(/\s+/g, " ").trim().replace(/^[🎯📌\s]+/u, "").trim();
}

export const titleLength = (t: string) => Array.from(t).length;

/** Título = linha logo depois de "📌 Hoje, às 12h15, no YouTube:". */
export function titleFromDesc(desc: string): string | null {
  const lines = markdownToPlain(desc).split("\n").map((l) => l.trim());
  const isNoise = (l: string) => !l || /^te espero/i.test(l) || /^hey,?\s*teacher/i.test(l);

  // Preferência: a linha "Hoje, às 12h15, no YouTube"; só depois qualquer linha com 📌.
  let idx = lines.findIndex((l) => /hoje,?\s*às\s*\d{1,2}h\d{0,2}.*youtube/i.test(l));
  if (idx < 0) idx = lines.findIndex((l) => /📌/u.test(l));
  if (idx >= 0) {
    // A própria linha pode ter o título depois dos dois-pontos ("📌 Hoje, às 12h15, no YouTube: Título").
    const after = lines[idx].split(/youtube\s*[:!]/i)[1]?.trim();
    if (after && after.length > 8) return cleanTitle(after);
    for (let i = idx + 1; i < lines.length; i++) {
      if (isNoise(lines[i])) continue;
      return cleanTitle(lines[i]);
    }
  }
  const target = lines.find((l) => /^🎯/u.test(l));
  if (target) return cleanTitle(target);
  return null;
}

export function parseCard(card: { name: string; desc: string }, now: Date): ParsedCard {
  const problems: string[] = [];
  const dateKey = dateFromName(card.name, now);
  if (!dateKey) problems.push("não achei a data no nome do card (ex.: LIVE - 01/12)");
  const title = titleFromDesc(card.desc ?? "");
  if (!title) problems.push("não achei o título (linha depois de \"📌 Hoje, às 12h15, no YouTube:\")");
  else if (titleLength(title) > 100) problems.push(`título com ${titleLength(title)} caracteres (máximo 100): encurte`);
  else if (titleLength(title) < 12) problems.push("título muito curto: confira se foi lido certo");
  const description = markdownToPlain(card.desc ?? "");
  if (!description) problems.push("card sem descrição");
  if (new TextEncoder().encode(description).length > 5000) problems.push("descrição passa de 5000 bytes");
  return {
    dateKey,
    startIso: dateKey ? startIsoFor(dateKey) : null,
    title: title ?? "",
    description,
    problems,
  };
}

/** Marcador gravado no comentário do card. Inclui a data: o mesmo card é reaproveitado toda semana. */
export function marker(dateKey: string): string {
  return `[agendador ${dateKey}]`;
}

const VIDEO_RE = /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/live\/)([\w-]{11})/;
const MARK_RE = /\[agendador (\d{4}-\d{2}-\d{2})\]/;

export function findMarkedVideo(comments: string[], dateKey: string): string | null {
  const mk = marker(dateKey);
  for (const c of comments) {
    if (!c.includes(mk)) continue;
    const m = c.match(VIDEO_RE);
    if (m) return m[1];
  }
  return null;
}

const CARD_KEY_RE = /\(card (\d{4}-\d{2}-\d{2})\)/;

/**
 * Agendamentos registrados no card: data da live + data que estava no nome do card naquele momento
 * (diferem quando a data foi trocada no painel).
 */
export function allMarks(comments: string[]): { dateKey: string; cardKey: string; videoId: string }[] {
  const out: { dateKey: string; cardKey: string; videoId: string }[] = [];
  for (const c of comments) {
    const d = c.match(MARK_RE);
    const v = c.match(VIDEO_RE);
    if (d && v) out.push({ dateKey: d[1], cardKey: c.match(CARD_KEY_RE)?.[1] ?? d[1], videoId: v[1] });
  }
  return out;
}

/** A live registrada para ESTA versão do card (data do nome atual). Nada de "qualquer data futura". */
export function markFor(comments: string[], cardDateKey: string | null): string | null {
  if (!cardDateKey) return null;
  return allMarks(comments).find((m) => m.cardKey === cardDateKey || m.dateKey === cardDateKey)?.videoId ?? null;
}

export function sameTitle(a: string, b: string): boolean {
  const n = (s: string) => s.normalize("NFC").replace(/\s+/g, " ").trim().toLocaleLowerCase("pt-BR");
  return n(a) === n(b);
}

/** Mesma live = mesmo título E mesmo horário (±2h). Título igual em outra data NÃO é a mesma live. */
export function sameLive(u: { title: string; start: string }, title: string, startIso: string): boolean {
  return sameTitle(u.title, title) && !!u.start && Math.abs(Date.parse(u.start) - Date.parse(startIso)) < 2 * 3600e3;
}

/** Só JPEG/PNG são aceitos pelo YouTube; detecta pelo conteúdo, não pelo nome/cabeçalho. */
export function imageKind(bytes: ArrayBuffer): "image/jpeg" | "image/png" | null {
  const b = new Uint8Array(bytes.slice(0, 8));
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  return null;
}
