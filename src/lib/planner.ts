import "server-only";
import { env } from "./env";
import { allMarks, marker, markFor, parseCard, sameLive, titleLength } from "./parse";
import {
  type Campanha,
  type ConfigEmails,
  type EmailsDaLive,
  agendarEmails,
  campanhasDoPainel,
  cancelarCampanhas,
  configEmails,
  estadoEmails,
  lerTitulo,
  mailchimpAtivo,
} from "./mailchimp";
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
  /** Emails do Mailchimp desta live (null = Mailchimp não configurado ou fora do ar). */
  emails: EmailsDaLive | null;
};

export type EstadoMailchimp = {
  ativo: boolean;
  config: ConfigEmails | null;
  erro: string | null;
  /**
   * Emails agendados que não são de nenhuma live do painel: "apagada" (o vídeo não existe mais: sairia com link
   * morto) ou "fora" (a live existe, mas o card mudou de data ou saiu das listas).
   */
  orfas: { id: string; titulo: string; motivo: "apagada" | "fora" }[];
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

type Plano = { items: LiveItem[]; channel: string | null; ytError: string | null; mailchimp: EstadoMailchimp };

export async function buildPlan(now = new Date()): Promise<Plano> {
  return (await planoCompleto(now)).plano;
}

async function planoCompleto(now: Date): Promise<{ plano: Plano; orfas: (Campanha & { motivo: "apagada" | "fora" })[] }> {
  // Mailchimp em paralelo com Trello/YouTube; config e campanhas independentes (uma falha não apaga a outra).
  const ativo = mailchimpAtivo();
  const mcPromessas = ativo ? Promise.allSettled([configEmails(), campanhasDoPainel(now)]) : null;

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

  const mailchimp: EstadoMailchimp = { ativo, config: null, erro: null, orfas: [] };
  let campanhas: Campanha[] | null = null;
  if (mcPromessas) {
    const [cfg, camp] = await mcPromessas;
    if (cfg.status === "fulfilled") mailchimp.config = cfg.value;
    else mailchimp.erro = `Não consegui ler a lista escolhida: ${(cfg.reason as Error).message}`;
    if (camp.status === "fulfilled") campanhas = camp.value;
    else mailchimp.erro = (camp.reason as Error).message;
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
      emails: campanhas && p.dateKey && videoId ? estadoEmails(campanhas, { dateKey: p.dateKey, videoId }, mailchimp.config, now) : null,
    };
  });
  items.sort((a, b) => (a.startIso ?? "9").localeCompare(b.startIso ?? "9"));

  // Emails órfãos: agendados para um vídeo que não está em nenhuma live do painel.
  let orfas: (Campanha & { motivo: "apagada" | "fora" })[] = [];
  if (campanhas && !ytError) {
    const suspeitas = campanhas.filter((c) => {
      const t = lerTitulo(c.settings.title);
      return c.status === "schedule" && t && !items.some((i) => i.videoId === t.videoId);
    });
    const vids = [...new Set(suspeitas.map((c) => lerTitulo(c.settings.title)!.videoId))];
    try {
      const vivos = vids.length ? await yt.existingBroadcasts(vids) : new Set<string>();
      orfas = suspeitas.map((c) => ({ ...c, motivo: vivos.has(lerTitulo(c.settings.title)!.videoId) ? ("fora" as const) : ("apagada" as const) }));
    } catch (e) {
      mailchimp.erro ??= `Não consegui conferir as lives dos emails agendados: ${(e as Error).message}`;
    }
    mailchimp.orfas = orfas.map((c) => ({ id: c.id, titulo: c.settings.title, motivo: c.motivo }));
  }
  return { plano: { items, channel, ytError, mailchimp }, orfas };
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
        const criada = await yt.createBroadcast({ title, description, startIso });
        videoId = criada.id;
        problems.push(...criada.avisos);
      } catch (e) {
        videoId = (await yt.upcoming().catch(() => [])).find((u) => sameLive(u, title, startIso))?.id ?? null;
        if (!videoId) throw e;
        // A live foi criada, mas a resposta se perdeu: não dá para saber com que latência ela ficou.
        problems.push("a resposta do YouTube se perdeu ao criar; confira no Studio se a latência ficou ultrabaixa");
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
    let thumbUrl: string | null = null;
    try {
      let bytes = input.thumb?.bytes ?? null;
      const att = trello.latestImage(card);
      if (!bytes && att && !adopted) bytes = (await trello.downloadAttachment(att)).bytes;
      if (bytes) thumbUrl = await yt.setThumbnail(videoId, bytes);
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

    // Emails do Mailchimp (07h15 e 11h15), com a thumb da live. Falha aqui vira aviso, não desfaz a live.
    problems.push(...(await agendarEmails({ tema: title, dateKey, videoId }, now, { thumbUrl, vivos: yt.existingBroadcasts })));
    return { videoId, adopted, problems, startIso };
  } finally {
    await release();
  }
}

/** Agenda (ou corrige) só os emails de uma live que já está agendada no YouTube. */
export async function scheduleEmailsForCard(
  cardId: string,
  now = new Date(),
  opcoes: { thumbUrl?: string | null; refazerConteudo?: boolean } = {},
): Promise<{ videoId: string; problems: string[] }> {
  if (!mailchimpAtivo()) throw new Error("Cadastre MAILCHIMP_API_KEY na Vercel para enviar os emails.");
  const card = await trello.getCard(cardId);
  if (card.idBoard !== (await trello.boardId())) throw new Error("Este card não é do quadro das lives.");
  const p = parseCard(card, now);
  if (!p.dateKey || !p.startIso || !p.title) throw new Error("O card precisa de data e título.");
  const release = await acquireLock(card.id, p.dateKey);
  try {
    let videoId = pickMark(await trello.comments(card.id), p.dateKey);
    if (videoId && !(await yt.broadcastExists(videoId))) videoId = null;
    // Live criada à mão (sem o comentário do painel): acha pelo título e horário, como a lista faz.
    const startIso = p.startIso;
    videoId ??= (await yt.upcoming()).find((u) => sameLive(u, p.title, startIso))?.id ?? null;
    if (!videoId) throw new Error("Crie a live antes de agendar os emails.");
    return { videoId, problems: await agendarEmails({ tema: p.title, dateKey: p.dateKey, videoId }, now, { ...opcoes, vivos: yt.existingBroadcasts }) };
  } finally {
    await release();
  }
}

/**
 * Cancela os emails agendados que não são de nenhuma live do painel. O cron cancela só os de live apagada
 * (`todos: false`); o botão do painel cancela também os de live que saiu do painel.
 */
export async function cancelOrphanEmails(now = new Date(), todos = true): Promise<{ canceladas: number; erros: string[] }> {
  const { plano, orfas } = await planoCompleto(now);
  const alvo = orfas.filter((o) => todos || o.motivo === "apagada");
  const erros = await cancelarCampanhas(alvo);
  // Se não deu para conferir (YouTube/Mailchimp fora), avisa em vez de dizer "0 cancelados".
  if (plano.ytError) erros.push(`YouTube: ${plano.ytError}`);
  if (plano.mailchimp.erro) erros.push(plano.mailchimp.erro);
  return { canceladas: alvo.length - (erros.length - (plano.ytError ? 1 : 0) - (plano.mailchimp.erro ? 1 : 0)), erros };
}

/** Agenda/corrige os emails de todas as lives já criadas (ex.: depois de trocar a lista). */
export async function scheduleMissingEmails(now = new Date()): Promise<string[]> {
  const avisos: string[] = [];
  for (const it of (await buildPlan(now)).items) {
    if (it.status !== "agendada" || !it.emails?.falta) continue;
    try {
      const r = await scheduleEmailsForCard(it.cardId, now);
      avisos.push(...r.problems.map((x) => `${it.cardName}: ${x}`));
    } catch (e) {
      avisos.push(`${it.cardName}: ${(e as Error).message}`);
    }
  }
  return avisos;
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

  // Emails que faltam em lives já criadas (lista escolhida depois, ou Mailchimp fora do ar na hora).
  if (mailchimpAtivo()) {
    const avisos = await scheduleMissingEmails(now).catch((e) => [`emails: ${(e as Error).message}`]);
    errors.push(...avisos.map((x) => `emails: ${x}`));
  }
  // Emails de lives apagadas não podem sair com link morto (os de live que só saiu do painel ficam para você decidir).
  if (mailchimpAtivo()) {
    const r = await cancelOrphanEmails(now, false).catch((e) => ({ canceladas: 0, erros: [(e as Error).message] }));
    if (r.canceladas) done.push(`${r.canceladas} email(s) de live apagada cancelado(s)`);
    errors.push(...r.erros.map((x) => `emails órfãos: ${x}`));
  }
  return { done, skipped, errors };
}
