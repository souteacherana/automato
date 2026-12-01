import "server-only";
import { lerJson, gravarJson } from "./blob-json";
import { type DadosEmail, type NumeroEmail, HORARIO, assunto, horarioIso, htmlDoEmail, prefixoCampanha, tituloCampanha } from "./email-live";

/**
 * Emails da live no Mailchimp: para cada live, 2 campanhas agendadas (07h15 aviso, 11h15 "estamos ao vivo").
 * A chave fica só na Vercel (MAILCHIMP_API_KEY) e nunca vai para o navegador.
 * O nome interno da campanha ("Live 2026-12-02 · E1 · <vídeo>") diz de que live ela é: é por ele que o painel
 * sabe o que já agendou, o que está com link/lista antiga e o que ficou órfão (live apagada).
 */

const chave = () => process.env.MAILCHIMP_API_KEY?.trim() || "";
export const mailchimpAtivo = () => /^[0-9a-f]{32}-[a-z]+\d+$/i.test(chave());

/** Mailchimp só aceita agendar no futuro: margem para o pedido chegar a tempo. */
const MARGEM_MS = 10 * 60_000;
/** Tempo máximo do agendamento dos emails dentro de um clique (a função da Vercel tem 60 s no total). */
const PRAZO_MS = 25_000;

async function mc<T = Record<string, unknown>>(endpoint: string, method = "GET", body?: unknown, prazo?: number): Promise<T> {
  const k = chave();
  if (!mailchimpAtivo()) throw new Error("MAILCHIMP_API_KEY não configurada (ou em formato inválido).");
  const resta = prazo ? prazo - Date.now() : 10_000;
  if (resta <= 500) throw new Error("o Mailchimp demorou demais; tente de novo em \"Agendar emails\".");
  const dc = k.split("-").pop();
  const r = await fetch(`https://${dc}.api.mailchimp.com/3.0${endpoint}`, {
    method,
    headers: { Authorization: `Basic ${btoa(`painel:${k}`)}`, ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(Math.min(10_000, resta)),
  });
  const texto = await r.text();
  let dados: Record<string, unknown> & { detail?: string; title?: string; errors?: { field?: string; message: string }[] } = {};
  try {
    dados = texto ? JSON.parse(texto) : {};
  } catch {} // página de erro em HTML (502/503): fica só o status
  if (!r.ok) {
    const campo = dados.errors?.[0];
    throw new Error(`Mailchimp: ${dados.detail || dados.title || `HTTP ${r.status}`}${campo ? ` (${campo.field ? `${campo.field}: ` : ""}${campo.message})` : ""}`);
  }
  return dados as T;
}

// ── Público e segmento escolhidos no painel ──

export type ConfigEmails = { listId: string; listName: string; segmentId?: number; segmentName?: string };

/** MAILCHIMP_LIST_ID (+ MAILCHIMP_SEGMENT_ID) na Vercel têm prioridade sobre a escolha feita no painel. */
export async function configEmails(): Promise<ConfigEmails | null> {
  const fixo = process.env.MAILCHIMP_LIST_ID?.trim();
  if (fixo) {
    const seg = Number(process.env.MAILCHIMP_SEGMENT_ID);
    return { listId: fixo, listName: fixo, ...(seg ? { segmentId: seg, segmentName: String(seg) } : {}) };
  }
  return lerJson<ConfigEmails>("config/mailchimp");
}

export async function salvarConfigEmails(c: ConfigEmails) {
  await gravarJson("config/mailchimp", c);
}

export async function publicos(): Promise<{ id: string; nome: string; membros: number }[]> {
  const r = await mc<{ lists: { id: string; name: string; stats: { member_count: number } }[] }>(
    "/lists?count=100&fields=lists.id,lists.name,lists.stats.member_count",
  );
  return r.lists.map((l) => ({ id: l.id, nome: l.name, membros: l.stats.member_count }));
}

export async function segmentos(listId: string): Promise<{ id: number; nome: string; membros: number }[]> {
  const r = await mc<{ segments: { id: number; name: string; member_count: number }[] }>(
    `/lists/${encodeURIComponent(listId)}/segments?count=1000&fields=segments.id,segments.name,segments.member_count`,
  );
  return r.segments.map((s) => ({ id: s.id, nome: s.name, membros: s.member_count }));
}

// ── Campanhas ──

export type Campanha = {
  id: string;
  status: string;
  send_time?: string;
  settings: { title: string };
  recipients?: { list_id?: string; segment_opts?: { saved_segment_id?: number } };
};

const CAMPOS = "fields=campaigns.id,campaigns.status,campaigns.send_time,campaigns.settings.title,campaigns.recipients.list_id,campaigns.recipients.segment_opts.saved_segment_id";

/**
 * Campanhas do painel: TODAS as agendadas (sem janela de data: uma live marcada com muita antecedência
 * continua visível) + as criadas nos últimos 60 dias (para saber o que já foi enviado).
 */
export async function campanhasDoPainel(now = new Date(), prazo?: number): Promise<Campanha[]> {
  const desde = new Date(now.getTime() - 60 * 86400e3).toISOString();
  const [agendadas, recentes] = await Promise.all([
    mc<{ campaigns: Campanha[] }>(`/campaigns?count=1000&status=schedule&${CAMPOS}`, "GET", undefined, prazo),
    mc<{ campaigns: Campanha[] }>(`/campaigns?count=1000&since_create_time=${encodeURIComponent(desde)}&${CAMPOS}`, "GET", undefined, prazo),
  ]);
  const porId = new Map<string, Campanha>();
  for (const c of [...recentes.campaigns, ...agendadas.campaigns]) porId.set(c.id, c);
  return [...porId.values()].filter((c) => /^Live \d{4}-\d{2}-\d{2} · E[12] · /.test(c.settings?.title ?? ""));
}

/** "Live 2026-12-02 · E1 · <vídeo>" -> partes. */
export function lerTitulo(titulo: string): { dateKey: string; n: NumeroEmail; videoId: string } | null {
  const m = titulo.match(/^Live (\d{4}-\d{2}-\d{2}) · E([12]) · ([\w-]+)(?: · v\d+)?$/);
  return m ? { dateKey: m[1], n: Number(m[2]) as NumeroEmail, videoId: m[3] } : null;
}

const paraOndeVai = (c: ConfigEmails) => ({
  list_id: c.listId,
  ...(c.segmentId ? { segment_opts: { saved_segment_id: c.segmentId } } : {}),
});
const vaiPara = (c: Campanha, cfg: ConfigEmails) =>
  c.recipients?.list_id === cfg.listId && (c.recipients?.segment_opts?.saved_segment_id ?? undefined) === (cfg.segmentId ?? undefined);

export type EstadoEmail = "agendado" | "enviado" | "desatualizado" | "rascunho" | "nenhum";
export type EmailsDaLive = Record<NumeroEmail, EstadoEmail> & { /** algum email ainda dá para agendar ou corrigir */ falta: boolean };

/** Estado dos emails da live: "desatualizado" = agendado com link de outro vídeo ou para outra lista. */
export function estadoEmails(campanhas: Campanha[], live: { dateKey: string; videoId: string }, cfg: ConfigEmails | null, now = new Date()): EmailsDaLive {
  const estado = (n: NumeroEmail): EstadoEmail => {
    const c = campanhas.filter((x) => x.settings.title.startsWith(prefixoCampanha(live.dateKey, n) + " · "));
    if (c.some((x) => x.status === "sent" || x.status === "sending")) return "enviado";
    const agendadas = c.filter((x) => x.status === "schedule");
    if (agendadas.some((x) => x.settings.title === tituloCampanha(live, n) && (!cfg || vaiPara(x, cfg)))) return "agendado";
    if (agendadas.length) return "desatualizado";
    return c.length ? "rascunho" : "nenhum";
  };
  const e = { 1: estado(1), 2: estado(2) };
  const falta = ([1, 2] as const).some((n) => e[n] !== "agendado" && e[n] !== "enviado" && Date.parse(horarioIso(live.dateKey, n)) - now.getTime() > MARGEM_MS);
  return { ...e, falta };
}

/** Thumb da live no YouTube (endereço público). A maxres só existe quando há thumb própria em alta. */
async function thumbDaLive(videoId: string, prazo: number): Promise<string> {
  const maxres = `https://i.ytimg.com/vi/${videoId}/maxresdefault.jpg`;
  try {
    const r = await fetch(maxres, { method: "HEAD", cache: "no-store", signal: AbortSignal.timeout(Math.max(500, Math.min(6_000, prazo - Date.now()))) });
    if (r.ok) return maxres;
  } catch {}
  return `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
}

async function cancelar(c: Campanha, prazo?: number) {
  if (c.status === "schedule") await mc(`/campaigns/${c.id}/actions/unschedule`, "POST", undefined, prazo);
}

/**
 * Agenda (ou corrige) os 2 emails da live. Nunca lança: devolve avisos, para a live seguir criada mesmo se o
 * Mailchimp falhar. Já agendado para este vídeo e esta lista = não mexe (a menos que `refazerConteudo`, quando a
 * thumb mudou). Agendado para outro vídeo/lista = corrige, reaproveitando a campanha; sobras do mesmo email são canceladas.
 */
export async function agendarEmails(
  live: { tema: string; dateKey: string; videoId: string },
  now = new Date(),
  opcoes: {
    thumbUrl?: string | null;
    refazerConteudo?: boolean;
    /** Quais destes vídeos ainda existem no YouTube: campanha de OUTRA live que existe nunca é mexida. */
    vivos?: (ids: string[]) => Promise<Set<string>>;
  } = {},
): Promise<string[]> {
  if (!mailchimpAtivo()) return [];
  const prazo = Date.now() + PRAZO_MS;
  const avisos: string[] = [];
  try {
    const cfg = await configEmails();
    if (!cfg) return ["Emails não agendados: escolha a lista do Mailchimp no painel (faixa Emails)."];

    const [existentes, thumbUrl] = await Promise.all([
      campanhasDoPainel(now, prazo),
      opcoes.thumbUrl ? Promise.resolve(opcoes.thumbUrl) : thumbDaLive(live.videoId, prazo),
    ]);
    const dados: DadosEmail = { ...live, thumbUrl };

    // Campanhas desta data feitas para outro vídeo: se esse vídeo ainda existe, é de outra live (não mexe);
    // se foi apagado, é desta live recriada (reaproveita/corrige).
    const deOutroVideo = [...new Set(existentes.filter((c) => c.settings.title.startsWith(`Live ${live.dateKey} · E`)).map((c) => lerTitulo(c.settings.title)?.videoId).filter((v): v is string => !!v && v !== live.videoId))];
    const outrasLives = deOutroVideo.length && opcoes.vivos ? await opcoes.vivos(deOutroVideo) : new Set<string>();
    const settings = (n: NumeroEmail) => ({
      subject_line: assunto(dados, n),
      title: tituloCampanha(dados, n),
      from_name: process.env.MAILCHIMP_FROM_NAME?.trim() || "Teacher Ana",
      reply_to: process.env.MAILCHIMP_REPLY_TO?.trim() || "suporte@teacherana.com.br",
    });

    for (const n of [1, 2] as const) {
      const quando = horarioIso(live.dateKey, n);
      const rotulo = `Email ${n} (${HORARIO[n].rotulo})`;
      try {
        const doDia = existentes.filter(
          (c) => c.settings.title.startsWith(prefixoCampanha(live.dateKey, n) + " · ") && !outrasLives.has(lerTitulo(c.settings.title)?.videoId ?? ""),
        );
        if (doDia.some((c) => c.status === "sent" || c.status === "sending")) continue;
        const certa = doDia.find((c) => c.status === "schedule" && c.settings.title === tituloCampanha(dados, n) && vaiPara(c, cfg));
        const sobras = doDia.filter((c) => c !== certa);
        /** Agendada com o link e a lista certos (talvez com o texto de um modelo antigo): sairia certa. */
        const vale = (c: Campanha) => c.status === "schedule" && lerTitulo(c.settings.title)?.videoId === live.videoId && vaiPara(c, cfg);

        if (Date.parse(quando) - now.getTime() < MARGEM_MS) {
          // Sem tempo para reagendar: mantém UMA que sai certa (mesmo com texto antigo) e cancela as demais,
          // para nunca sair email em dobro nem com link ou lista errada.
          const manter = certa ?? sobras.find(vale);
          for (const c of sobras.filter((x) => x.status === "schedule" && x !== manter)) {
            await cancelar(c, prazo);
            if (!vale(c)) avisos.push(`${rotulo} cancelado: estava agendado com link ou lista antiga e não dá mais tempo de corrigir.`);
          }
          if (!manter) avisos.push(`${rotulo} não agendado: o horário já passou.`);
          continue;
        }

        if (certa) {
          for (const c of sobras) await cancelar(c, prazo);
          if (!opcoes.refazerConteudo) continue;
          // Thumb trocada: só refaz se o email ainda aponta para outra imagem.
          const atual = await mc<{ html?: string }>(`/campaigns/${certa.id}/content?fields=html`, "GET", undefined, prazo);
          if (atual.html?.includes(dados.thumbUrl)) continue;
        }

        // Reaproveita uma campanha do dia (a certa, um rascunho ou uma com link/lista antiga); as outras são canceladas.
        const usar = certa ?? doDia.find(vale) ?? doDia[0];
        const estavaValendo = !!usar && vale(usar);
        for (const c of doDia) if (c !== usar) await cancelar(c, prazo);
        let id = usar?.id;
        try {
          if (usar) {
            await cancelar(usar, prazo);
            await mc(`/campaigns/${usar.id}`, "PATCH", { recipients: paraOndeVai(cfg), settings: settings(n) }, prazo);
          } else {
            id = (await mc<{ id: string }>("/campaigns", "POST", { type: "regular", recipients: paraOndeVai(cfg), settings: settings(n) }, prazo)).id;
          }
          await mc(`/campaigns/${id}/content`, "PUT", { html: htmlDoEmail(dados, n) }, prazo);
          await mc(`/campaigns/${id}/actions/schedule`, "POST", { schedule_time: quando }, prazo);
        } catch (e) {
          // Já saía com o link e a lista certos (só ia trocar thumb ou texto): volta a agendar, em vez de deixar sem email.
          if (usar && estavaValendo) {
            const voltou = await mc(`/campaigns/${usar.id}/actions/schedule`, "POST", { schedule_time: quando }).then(() => true, () => false);
            throw new Error(`${(e as Error).message}${voltou ? " (continua agendado como estava)" : " — ficou DESAGENDADO, clique em Agendar emails"}`);
          }
          throw e;
        }
      } catch (e) {
        avisos.push(`${rotulo}: ${(e as Error).message}`);
      }
    }
  } catch (e) {
    avisos.push(`Emails: ${(e as Error).message}`);
  }
  return avisos;
}

/** Cancela (desagenda) campanhas. Elas ficam como rascunho no Mailchimp, para conferência. */
export async function cancelarCampanhas(campanhas: Campanha[]): Promise<string[]> {
  const erros: string[] = [];
  for (const c of campanhas) {
    try {
      await cancelar(c);
    } catch (e) {
      erros.push(`${c.settings.title}: ${(e as Error).message}`);
    }
  }
  return erros;
}
