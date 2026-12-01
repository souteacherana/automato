import "server-only";
import { env } from "./env";
import { allMarks, marker, markFor, parseCard, sameLive, titleLength } from "./parse";
import * as trello from "./trello";
import * as yt from "./youtube";

export type LiveStatus = "pendente" | "agendada" | "revisar" | "passou";

export type LiveItem = {
  cardId: string;
  cardUrl: string;
  list: string;
  cardName: string;
  completed: boolean;
  dateKey: string | null;
  startIso: string | null;
  title: string;
  description: string;
  problems: string[];
  thumb: { name: string; url: string } | null;
  status: LiveStatus;
  videoId: string | null;
};

const MIN_LEAD_MS = 10 * 60_000;
const LOCK_TTL_MS = 2 * 60_000; // um pouco mais que o tempo máximo da função (60 s)
const PAST_GRACE_MS = 3 * 3600e3; // depois de 3h do início, a live do card "já passou"

const pickMark = (comments: string[], dateKey: string | null) => markFor(comments, dateKey);

function classify(p: { startIso: string | null; problems: string[] }, videoId: string | null, now: Date): LiveStatus {
  // Card com data antiga (reaproveitado e não renomeado): nunca mostra a live da semana passada como "agendada".
  if (p.startIso && now.getTime() - Date.parse(p.startIso) > PAST_GRACE_MS) return "passou";
  if (videoId) return "agendada";
  if (p.startIso && Date.parse(p.startIso) - now.getTime() < MIN_LEAD_MS) return "passou";
  if (p.problems.length) return "revisar";
  return "pendente";
}

export async function buildPlan(now = new Date()): Promise<{ items: LiveItem[]; channel: string | null; ytError: string | null }> {
  const cards = await trello.liveCards();
  let ups: yt.Upcoming[] = [];
  let channel: string | null = null;
  let ytError: string | null = null;
  try {
    channel = (await yt.assertChannel()).title;
    ups = await yt.upcoming();
  } catch (e) {
    ytError = (e as Error).message;
  }

  const rows = await Promise.all(
    cards.map(async ({ list, card }) => {
      const p = parseCard(card, now);
      const mark = pickMark(await trello.comments(card.id), p.dateKey);
      return { list, card, p, mark };
    }),
  );

  // Confere no YouTube se as lives registradas ainda existem (apagada = agendar de novo).
  let alive = new Set<string>();
  const marked = rows.map((r) => r.mark).filter((x): x is string => !!x);
  if (!ytError && marked.length) {
    try {
      alive = await yt.existingBroadcasts(marked);
    } catch (e) {
      ytError = (e as Error).message;
    }
  }

  const items: LiveItem[] = rows.map(({ list, card, p, mark }) => {
    const img = trello.latestImage(card);
    let videoId: string | null = null;
    if (mark && (ytError || alive.has(mark))) videoId = mark;
    if (!videoId && p.title && p.startIso) videoId = ups.find((u) => sameLive(u, p.title, p.startIso!))?.id ?? null;
    const problems = [...p.problems];
    if (mark && !ytError && !alive.has(mark)) problems.push("a live registrada no card foi apagada do YouTube");

    const status = classify(p, videoId, now);

    return {
      cardId: card.id,
      cardUrl: card.shortUrl,
      list,
      cardName: card.name,
      completed: card.dueComplete,
      dateKey: p.dateKey,
      startIso: p.startIso,
      title: p.title,
      description: p.description,
      problems,
      thumb: img ? { name: img.name, url: img.url } : null,
      status,
      videoId,
    };
  });
  items.sort((a, b) => (a.startIso ?? "9").localeCompare(b.startIso ?? "9"));
  return { items, channel, ytError };
}

export type ScheduleInput = {
  cardId: string;
  title?: string;
  description?: string;
  startIso?: string;
  thumb?: { bytes: ArrayBuffer } | null;
};

export type ScheduleResult = { videoId: string; adopted: boolean; problems: string[]; startIso: string };

function fmtLocal(iso: string): string {
  const d = new Date(Date.parse(iso) - 4 * 3600e3); // Campo Grande = UTC-4
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getUTCDate())}/${p(d.getUTCMonth() + 1)}/${d.getUTCFullYear()} ${p(d.getUTCHours())}h${p(d.getUTCMinutes())}`;
}

/**
 * Trava por card+data usando um comentário no próprio Trello (não precisa de banco).
 * Quem comentou primeiro (nos últimos 10 min) segue; os outros desistem.
 */
async function acquireLock(cardId: string, dateKey: string): Promise<() => Promise<void>> {
  const tag = `[agendador-trava ${dateKey}`;
  const mine = await trello.addCommentFull(cardId, `${tag} ${crypto.randomUUID()}] agendando esta live…`);
  const release = () => trello.deleteComment(mine.id).catch(() => {});
  // Compara com a data do MEU comentário (relógio do Trello), não com o relógio do servidor.
  const myTime = Date.parse(mine.date);
  const recent = (await trello.commentsFull(cardId))
    .filter((c) => c.text.startsWith(tag) && myTime - Date.parse(c.date) < LOCK_TTL_MS)
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  if (recent[0] && recent[0].id !== mine.id) {
    await release();
    throw new Error("Esta live já está sendo criada neste momento (outro clique ou o agendamento automático). Tente de novo em 2 minutos.");
  }
  return release;
}

export async function scheduleCard(input: ScheduleInput, now = new Date()): Promise<ScheduleResult> {
  await yt.assertChannel();
  const card = await trello.getCard(input.cardId);
  if (card.idBoard !== (await trello.boardId())) throw new Error("Este card não é do quadro das lives.");
  const p = parseCard(card, now);
  const title = (input.title ?? p.title).trim();
  const description = (input.description ?? p.description).trim();
  const startIso = input.startIso ?? p.startIso;

  if (!title) throw new Error("Falta o título.");
  if (titleLength(title) > 100) throw new Error("Título passa de 100 caracteres.");
  if (/[<>]/.test(title + description)) throw new Error("O YouTube não aceita os caracteres < e >.");
  if (new TextEncoder().encode(description).length > 5000) throw new Error("Descrição passa de 5000 bytes.");
  if (!startIso || Number.isNaN(Date.parse(startIso))) throw new Error("Falta a data da live.");
  if (Date.parse(startIso) - now.getTime() < MIN_LEAD_MS) throw new Error("A data da live já passou (ou falta menos de 10 min).");

  const dateKey = new Date(Date.parse(startIso) - 4 * 3600e3).toISOString().slice(0, 10);
  const release = await acquireLock(card.id, dateKey);
  try {
    // 1) Já agendada por este robô para esta versão do card?
    const comments = await trello.comments(card.id);
    const vid = allMarks(comments).find((m) => m.dateKey === dateKey && (!p.dateKey || m.cardKey === p.dateKey))?.videoId;
    if (vid && (await yt.broadcastExists(vid))) return { videoId: vid, adopted: true, problems: [], startIso };

    // 2) Já existe live com o mesmo título E horário (agendada à mão, ou de uma execução interrompida)?
    const ups = await yt.upcoming();
    let videoId = ups.find((u) => sameLive(u, title, startIso))?.id ?? null;
    const adopted = !!videoId;
    const problems: string[] = [];

    // 3) Cria. Se a resposta se perder, confere se a live foi criada mesmo assim.
    if (!videoId) {
      try {
        videoId = await yt.createBroadcast({ title, description, startIso });
      } catch (e) {
        videoId = (await yt.upcoming().catch(() => [])).find((u) => sameLive(u, title, startIso))?.id ?? null;
        if (!videoId) throw e;
      }
    }

    // Registra no card logo após criar (antes dos passos opcionais), para nunca duplicar.
    const url = `https://youtube.com/watch?v=${videoId}`;
    try {
      const cardKey = p.dateKey && p.dateKey !== dateKey ? ` (card ${p.dateKey})` : "";
      await trello.addComment(card.id, `${marker(dateKey)}${cardKey} Live agendada para ${fmtLocal(startIso)} (Campo Grande): ${url}`);
    } catch (e) {
      problems.push(`Trello (comentário): ${(e as Error).message}`);
    }

    if (adopted) {
      const bindProblem = await yt.ensureBound(videoId); // live já existente: só garante a chave de stream
      if (bindProblem) problems.push(bindProblem);
    } else {
      problems.push(...(await yt.finishBroadcast(videoId, { title, description })));
    }

    // Thumb: a enviada no painel ou a imagem anexada ao card (live já existente só recebe se você enviar).
    try {
      let bytes = input.thumb?.bytes ?? null;
      const att = trello.latestImage(card);
      if (!bytes && att && !adopted) bytes = (await trello.downloadAttachment(att)).bytes;
      if (bytes) await yt.setThumbnail(videoId, bytes);
    } catch (e) {
      problems.push((e as Error).message);
    }

    if (env().TRELLO_MARK_COMPLETE === "true") {
      try {
        await trello.markComplete(card.id);
      } catch (e) {
        problems.push(`Trello (concluir card): ${(e as Error).message}`);
      }
    }
    return { videoId, adopted, problems, startIso };
  } finally {
    await release();
  }
}

/** Modo automático (cron): agenda o que está pronto nos próximos N dias. */
export async function autoSchedule(now = new Date()): Promise<{ done: string[]; skipped: string[]; errors: string[] }> {
  const days = Number(env().AUTO_DAYS_AHEAD) || 7;
  const { items, ytError } = await buildPlan(now);
  if (ytError) throw new Error(ytError);
  const done: string[] = [];
  const skipped: string[] = [];
  const errors: string[] = [];
  for (const it of items) {
    if (it.status === "revisar") skipped.push(`${it.cardName}: ${it.problems.join("; ")}`);
    if (it.status !== "pendente" || !it.startIso) continue;
    if (Date.parse(it.startIso) - now.getTime() > days * 86400e3) continue;
    try {
      const r = await scheduleCard({ cardId: it.cardId }, now);
      done.push(`${it.cardName} -> https://youtube.com/watch?v=${r.videoId}${r.problems.length ? ` (avisos: ${r.problems.join("; ")})` : ""}`);
    } catch (e) {
      errors.push(`${it.cardName}: ${(e as Error).message}`);
    }
  }
  return { done, skipped, errors };
}
