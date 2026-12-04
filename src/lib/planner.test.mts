// Teste ponta a ponta do agendamento com Trello e YouTube FALSOS (intercepta fetch). Sem internet.
// npm test
import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";

Object.assign(process.env, {
  APP_PASSWORD: "x", SESSION_SECRET: "x", TRELLO_KEY: "k", TRELLO_TOKEN: "t", TRELLO_BOARD: "https://trello.com/b/BOARD1/x",
  GOOGLE_CLIENT_ID: "g", GOOGLE_CLIENT_SECRET: "s", YOUTUBE_REFRESH_TOKEN: "r", YOUTUBE_CHANNEL_ID: "UC_ANA", YOUTUBE_STREAM_ID: "STREAM1",
});

const PNG =new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]).buffer;
const NOW = new Date("2026-11-30T20:00:00Z"); // segunda à noite

type Card = { id: string; name: string; desc: string; idList: string; dueComplete: boolean; attachments: unknown[] };
let S: {
  channel: string;
  cards: Card[];
  comments: { id: string; card: string; text: string; date: string }[];
  bcasts: Map<string, { title: string; start: string; stream?: string; thumb?: boolean; category?: string; latency?: string; dvr?: boolean }>;
  playlists: Map<string, { title: string; videos: string[] }>;
  recusarDvrUltra: boolean;
  clock: number;
  seq: number;
  loseNextInsert: boolean;
  inserts: number;
  passadas: Map<string, { title: string; quando: string; custom: boolean; description: string; tags?: string[] }>;
  mc: {
    chamadas: number;
    falharAgendamento: boolean;
    campanhas: { id: string; status: string; settings: Record<string, string>; recipients: Record<string, unknown>; html?: string; quando?: string }[];
  };
};

const desc = (title: string) => `# Hey, teacher! 🥇\n\nTexto.\n\n📌 **Hoje, às 12h15, no YouTube:**\n\n**${title}**\n\n**Te espero às 12h15!** 🚀`;
const id24 = (n: number) => n.toString(16).padStart(24, "a");

beforeEach(() => beforeEachReset());

function beforeEachReset() {
  S = {
    channel: "UC_ANA",
    cards: [
      { id: id24(1), name: "LIVE - 01/12", desc: desc("Dezembro é realmente um mês ruim para captar alunos?"), idList: "L_TER", dueComplete: false, attachments: [{ id: "a1", name: "0112.png", url: "https://trello.com/1/cards/x/attachments/a1/download/0112.png", mimeType: "image/png", date: "2026-11-29T10:00:00Z", isUpload: true }] },
      { id: id24(2), name: "LIVE - 02/12", desc: desc("Quanto dinheiro você precisa ter em caixa para tirar férias?"), idList: "L_QUA", dueComplete: false, attachments: [{ id: "a2", name: "x.webp", url: "https://trello.com/x.webp", mimeType: "image/webp", date: "2026-11-29T10:00:00Z", isUpload: true }] },
      { id: id24(3), name: "LIVE 03/12", desc: desc("5 decisões que você precisa tomar em dezembro para começar 2027 na frente"), idList: "L_QUI", dueComplete: false, attachments: [] },
    ],
    comments: [],
    bcasts: new Map(),
    clock: 0,
    seq: 0,
    loseNextInsert: false,
    inserts: 0,
    passadas: new Map(),
    playlists: new Map([
      ["PL_CLUBE", { title: "Clube do Meio Dia", videos: [] }],
      ["PL_PASSOS", { title: "Passos de Crescimento", videos: [] }],
    ]),
    recusarDvrUltra: false,
    mc: { chamadas: 0, falharAgendamento: false, campanhas: [] },
  };
  for (const k of ["MAILCHIMP_API_KEY", "MAILCHIMP_LIST_ID", "MAILCHIMP_SEGMENT_ID"]) delete process.env[k];
}

// Chave FALSA montada aqui (escrita inteira, o GitHub a confunde com uma chave real do Mailchimp).
const MC_KEY = ["0123456789abcdef".repeat(2), "us14"].join("-");
const ligarMailchimp = () => Object.assign(process.env, { MAILCHIMP_API_KEY: MC_KEY, MAILCHIMP_LIST_ID: "LISTA1", MAILCHIMP_SEGMENT_ID: "77" });

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const tick = () => new Promise((r) => setTimeout(r, 1));

globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
  await tick(); // deixa execuções concorrentes se intercalarem
  const u = new URL(String(input instanceof Request ? input.url : input));
  const m = (init?.method ?? "GET").toUpperCase();
  const q = u.searchParams;
  const p = u.pathname;

  if (u.hostname === "oauth2.googleapis.com") return json({ access_token: "AT", expires_in: 3600 });

  if (u.hostname === "api.trello.com" || u.hostname === "trello.com") {
    if (p.includes("/download/")) return new Response(PNG);
    if (p === "/1/boards/BOARD1" && q.get("fields") === "id") return json({ id: "BID" });
    if (p === "/1/boards/BOARD1/lists")
      return json([["L_SEG", "SEGUNDA-FEIRA"], ["L_TER", "TERÇA-FEIRA"], ["L_QUA", "QUARTA-FEIRA"], ["L_QUI", "QUINTA-FEIRA"], ["L_X", "PROGRAMAR"]].map(([id, name]) => ({ id, name })));
    let r = p.match(/^\/1\/lists\/(\w+)\/cards$/);
    if (r) return json(S.cards.filter((c) => c.idList === r![1]).map((c) => ({ ...c, closed: false, shortUrl: "https://trello.com/c/" + c.id })));
    r = p.match(/^\/1\/cards\/(\w+)\/actions(\/comments)?$/);
    if (r && m === "GET") return json(S.comments.filter((c) => c.card === r![1]).reverse().map((c) => ({ id: c.id, date: c.date, data: { text: c.text } })));
    if (r && m === "POST") {
      const c = { id: `act${++S.seq}`, card: r[1], text: q.get("text")!, date: new Date(NOW.getTime() + ++S.clock).toISOString() };
      S.comments.push(c);
      return json({ id: c.id, date: c.date });
    }
    r = p.match(/^\/1\/actions\/(\w+)$/);
    if (r && m === "DELETE") {
      S.comments = S.comments.filter((c) => c.id !== r![1]);
      return json({});
    }
    r = p.match(/^\/1\/cards\/(\w+)$/);
    if (r && m === "GET") {
      const c = S.cards.find((c) => c.id === r![1]);
      return c ? json({ ...c, closed: false, shortUrl: "x", idBoard: (c as Card & { idBoard?: string }).idBoard ?? "BID" }) : json({}, 404);
    }
    if (r && m === "PUT") {
      S.cards.find((c) => c.id === r![1])!.dueComplete = q.get("dueComplete") === "true";
      return json({});
    }
  }

  if (u.hostname === "www.googleapis.com") {
    if (p.endsWith("/channels")) return json({ items: [{ id: S.channel, snippet: { title: "Ana Paula de Araújo" } }] });
    if (p.endsWith("/liveBroadcasts") && m === "GET") {
      if (q.get("broadcastStatus") === "completed")
        return json({ items: [...S.passadas].map(([id, v]) => ({ id, snippet: { actualStartTime: v.quando } })) });
      if (q.get("broadcastStatus") === "upcoming")
        return json({ items: [...S.bcasts].map(([id, b]) => ({ id, snippet: { title: b.title, scheduledStartTime: b.start } })) });
      const ids = q.get("id")!.split(",");
      return json({ items: ids.filter((i) => S.bcasts.has(i)).map((i) => ({ id: i, contentDetails: { boundStreamId: S.bcasts.get(i)!.stream } })) });
    }
    if (p.endsWith("/playlists") && m === "GET") return json({ items: [...S.playlists].map(([id, pl]) => ({ id, snippet: { title: pl.title } })) });
    if (p.includes("/playlistItems") && !S.playlists.has(q.get("playlistId") ?? JSON.parse(String(init?.body ?? "{}")).snippet?.playlistId))
      return json({ error: { message: "Playlist not found" } }, 404);
    if (p.endsWith("/playlistItems") && m === "GET" && q.get("videoId")) {
      const pl = S.playlists.get(q.get("playlistId")!);
      return json({ items: pl?.videos.includes(q.get("videoId")!) ? [{ id: "x" }] : [] });
    }
    if (p.endsWith("/playlistItems") && m === "POST") {
      const b = JSON.parse(String(init!.body));
      S.playlists.get(b.snippet.playlistId)!.videos.push(b.snippet.resourceId.videoId);
      return json({});
    }
    if (p.endsWith("/liveBroadcasts") && m === "POST" && S.recusarDvrUltra) {
      const b = JSON.parse(String(init!.body));
      if (b.contentDetails.latencyPreference === "ultraLow" && b.contentDetails.enableDvr)
        return json({ error: { message: "Invalid latency preference: DVR is not supported with ultraLow latency" } }, 400);
    }
    if (p.endsWith("/liveBroadcasts") && m === "POST") {
      const b = JSON.parse(String(init!.body));
      const vid = `vid${String(++S.inserts).padStart(8, "0")}`;
      S.bcasts.set(vid, { title: b.snippet.title, start: b.snippet.scheduledStartTime, latency: b.contentDetails.latencyPreference, dvr: b.contentDetails.enableDvr });
      if (S.loseNextInsert) {
        S.loseNextInsert = false;
        throw new TypeError("fetch failed (resposta perdida)");
      }
      return json({ id: vid });
    }
    if (p.endsWith("/liveBroadcasts/bind")) {
      S.bcasts.get(q.get("id")!)!.stream = q.get("streamId")!;
      return json({});
    }
    if (p.endsWith("/videos") && m === "GET") {
      const ids = q.get("id")!.split(",");
      return json({
        items: ids
          .filter((i) => S.passadas.has(i))
          .map((i) => {
            const v = S.passadas.get(i)!;
            return {
              id: i,
              snippet: { title: v.title, description: v.description, tags: v.tags, categoryId: "27", channelId: S.channel, thumbnails: { medium: { url: `https://i.ytimg.com/vi/${i}/mqdefault.jpg` } } },
              contentDetails: { hasCustomThumbnail: v.custom },
            };
          }),
      });
    }
    if (p.endsWith("/videos") && m === "PUT" && S.passadas.has(JSON.parse(String(init!.body)).id)) {
      const b = JSON.parse(String(init!.body));
      Object.assign(S.passadas.get(b.id)!, { title: b.snippet.title, description: b.snippet.description, tags: b.snippet.tags });
      return json({});
    }
    if (p.endsWith("/videos") && m === "PUT") {
      const b = JSON.parse(String(init!.body));
      S.bcasts.get(b.id)!.category = b.snippet.categoryId;
      return json({});
    }
    if (p.endsWith("/thumbnails/set")) {
      assert.match(String((init!.headers as Record<string, string>)["Content-Type"]), /^image\/(png|jpeg)$/);
      S.bcasts.get(q.get("videoId")!)!.thumb = true;
      return json({});
    }
  }
  if (u.hostname === "i.ytimg.com") return new Response(null, { status: p.includes("maxresdefault") ? 200 : 404 });

  if (u.hostname === "us14.api.mailchimp.com") {
    S.mc.chamadas++;
    assert.equal((init?.headers as Record<string, string>).Authorization, `Basic ${btoa(`painel:${MC_KEY}`)}`);
    const corpo = init?.body ? JSON.parse(String(init.body)) : null;
    const achar = (id: string) => S.mc.campanhas.find((c) => c.id === id)!;
    if (p === "/3.0/campaigns" && m === "GET") {
      const so = q.get("status");
      return json({
        campaigns: S.mc.campanhas
          .filter((c) => !so || c.status === so)
          .map(({ id, status, settings, recipients }) => ({ id, status, settings: { title: settings.title }, recipients })),
      });
    }
    if (p === "/3.0/campaigns" && m === "POST") {
      const c = { id: `mc${S.mc.campanhas.length + 1}`, status: "save", settings: corpo.settings, recipients: corpo.recipients };
      S.mc.campanhas.push(c);
      return json({ id: c.id });
    }
    let r = p.match(/^\/3\.0\/campaigns\/(\w+)$/);
    if (r && m === "PATCH") {
      Object.assign(achar(r[1]), { settings: corpo.settings, recipients: corpo.recipients });
      return json({});
    }
    r = p.match(/^\/3\.0\/campaigns\/(\w+)\/content$/);
    if (r && m === "PUT") {
      achar(r[1]).html = corpo.html;
      return json({});
    }
    r = p.match(/^\/3\.0\/campaigns\/(\w+)\/actions\/(schedule|unschedule)$/);
    if (r && r[2] === "schedule") {
      if (S.mc.falharAgendamento) return json({ title: "Invalid Resource", detail: "Agendamento recusado (teste)" }, 400);
      Object.assign(achar(r[1]), { status: "schedule", quando: corpo.schedule_time });
      return new Response(null, { status: 204 });
    }
    if (r && r[2] === "unschedule") {
      Object.assign(achar(r[1]), { status: "save", quando: undefined });
      return new Response(null, { status: 204 });
    }
  }
  throw new Error(`fetch não simulado: ${m} ${u}`);
}) as typeof fetch;

const { buildPlan, scheduleCard, autoSchedule, scheduleEmailsForCard, cancelOrphanEmails } = await import("./planner.ts");
const itemOf = async (cardId: string, now: Date) => (await buildPlan(now)).items.find((i) => i.cardId === cardId)!;

test("card renomeado para a semana seguinte NO DIA da live: cria a live nova", async () => {
  const morning = new Date("2026-12-01T12:00:00Z"); // terça 08h em Campo Grande, antes da live de 11h15
  await scheduleCard({ cardId: id24(1) }, new Date("2026-11-30T20:00:00Z"));
  S.cards[0].name = "LIVE - 08/12";
  S.cards[0].desc = desc("Como fechar o ano com a agenda cheia de alunos");
  const it = await itemOf(id24(1), morning);
  assert.equal(it.status, "pendente");
  assert.equal(it.videoId, null);
  await scheduleCard({ cardId: id24(1) }, morning);
  assert.equal(S.inserts, 2);
});

test("card reaproveitado SEM trocar a data: aparece 'já passou', não a live velha", async () => {
  await scheduleCard({ cardId: id24(1) }, NOW);
  const nextWeek = new Date("2026-12-07T20:00:00Z");
  S.cards[0].desc = desc("Texto novo colado, mas o nome do card ficou com a data antiga");
  assert.equal((await itemOf(id24(1), nextWeek)).status, "passou");
  await assert.rejects(scheduleCard({ cardId: id24(1) }, nextWeek), /já passou/);
  assert.equal(S.inserts, 1);
});

test("card de outro quadro é recusado", async () => {
  (S.cards[0] as Card & { idBoard?: string }).idBoard = "OUTRO";
  await assert.rejects(scheduleCard({ cardId: id24(1) }, NOW), /não é do quadro/);
  assert.equal(S.inserts, 0);
});

test("agenda as 3 lives da semana: horário, chave, categoria, thumb, comentário e card concluído", async () => {
  const r = await autoSchedule(NOW);
  assert.equal(r.errors.length, 0, r.errors.join());
  assert.equal(S.bcasts.size, 3);
  const b1 = [...S.bcasts.values()].find((b) => b.title.startsWith("Dezembro"))!;
  assert.equal(b1.start, "2026-12-01T15:15:00.000Z");
  assert.equal(b1.stream, "STREAM1");
  assert.equal(b1.category, "27");
  assert.equal(b1.thumb, true, "thumb PNG do card enviada");
  const b2 = [...S.bcasts.values()].find((b) => b.title.startsWith("Quanto"))!;
  assert.equal(b2.thumb, undefined, "anexo .webp ignorado");
  assert.ok(S.cards.every((c) => c.dueComplete));
  assert.equal(S.comments.filter((c) => c.text.includes("[agendador-trava")).length, 0, "travas removidas");
  assert.equal(S.comments.filter((c) => c.text.startsWith("[agendador 2026-12-0")).length, 3);
});

test("rodar de novo não duplica", async () => {
  await autoSchedule(NOW);
  const r = await autoSchedule(NOW);
  assert.equal(r.done.length, 0);
  assert.equal(S.inserts, 3);
  const plan = await buildPlan(NOW);
  assert.ok(plan.items.every((i) => i.status === "agendada"));
});

test("card reaproveitado na semana seguinte agenda a live nova", async () => {
  await autoSchedule(NOW);
  const c = S.cards[0];
  c.name = "LIVE - 08/12";
  c.desc = desc("Como fechar o ano com a agenda cheia de alunos");
  c.dueComplete = false;
  const next = new Date("2026-12-07T20:00:00Z");
  const plan = await buildPlan(next);
  const it = plan.items.find((i) => i.cardId === c.id)!;
  assert.equal(it.status, "pendente");
  await scheduleCard({ cardId: c.id }, next);
  assert.equal(S.inserts, 4);
});

test("live antiga com o MESMO título em outra data não é adotada", async () => {
  S.bcasts.set("velha000001", { title: "Dezembro é realmente um mês ruim para captar alunos?", start: "2025-12-02T15:15:00.000Z" });
  const plan = await buildPlan(NOW);
  assert.equal(plan.items.find((i) => i.cardId === id24(1))!.status, "pendente");
  const r = await scheduleCard({ cardId: id24(1) }, NOW);
  assert.notEqual(r.videoId, "velha000001");
});

test("live agendada à mão (mesmo título e horário) é adotada sem duplicar", async () => {
  S.bcasts.set("manual00001", { title: "Dezembro é realmente um mês ruim para captar alunos?", start: "2026-12-01T15:15:00.000Z" });
  const r = await scheduleCard({ cardId: id24(1) }, NOW);
  assert.equal(r.videoId, "manual00001");
  assert.equal(r.adopted, true);
  assert.equal(S.inserts, 0);
  assert.equal(S.bcasts.get("manual00001")!.stream, "STREAM1", "garante a chave de stream");
});

test("duas execuções ao mesmo tempo (cron duplicado / clique + cron) criam UMA live", async () => {
  for (let round = 0; round < 20; round++) {
    beforeEachReset();
    const rs = await Promise.allSettled([scheduleCard({ cardId: id24(1) }, NOW), scheduleCard({ cardId: id24(1) }, NOW), scheduleCard({ cardId: id24(1) }, NOW)]);
    assert.equal(S.inserts, 1, `rodada ${round}: ${S.inserts} lives criadas`);
    // quem não ganhou a trava ou desiste com aviso, ou encontra a live já criada (mesmo id)
    const ids = new Set(rs.flatMap((r) => (r.status === "fulfilled" ? [r.value.videoId] : [])));
    assert.equal(ids.size, 1);
    for (const r of rs) if (r.status === "rejected") assert.match(String(r.reason), /sendo criada neste momento/);
  }
});

test("resposta do YouTube perdida: não duplica e completa a live", async () => {
  S.loseNextInsert = true;
  const r = await scheduleCard({ cardId: id24(1) }, NOW);
  assert.equal(S.inserts, 1);
  assert.equal(S.bcasts.get(r.videoId)!.stream, "STREAM1");
  await autoSchedule(NOW);
  assert.equal(S.inserts, 3);
});

test("data trocada no painel não gera duplicata depois", async () => {
  await scheduleCard({ cardId: id24(1), startIso: "2026-12-04T15:15:00.000Z" }, NOW);
  const plan = await buildPlan(NOW);
  assert.equal(plan.items.find((i) => i.cardId === id24(1))!.status, "agendada");
  await autoSchedule(NOW);
  assert.equal(S.inserts, 3);
});

test("live apagada do YouTube volta a ficar pendente", async () => {
  await autoSchedule(NOW);
  const [vid] = [...S.bcasts.keys()];
  S.bcasts.delete(vid);
  const plan = await buildPlan(NOW);
  const it = plan.items.find((i) => i.problems.some((p) => p.includes("apagada")))!;
  assert.equal(it.status, "pendente");
});

test("canal errado: não cria nada", async () => {
  S.channel = "UC_OUTRO";
  await assert.rejects(scheduleCard({ cardId: id24(1) }, NOW), /esperado/);
  await assert.rejects(autoSchedule(NOW));
  assert.equal(S.inserts, 0);
  assert.equal(S.comments.length, 0);
});

test("card fora do padrão fica para revisar e o cron não agenda", async () => {
  S.cards[2].desc = "Hey teacher\n\nSó texto, sem a linha do YouTube.";
  const r = await autoSchedule(NOW);
  assert.equal(S.inserts, 2);
  assert.equal(r.skipped.length, 1);
});

// ── Emails do Mailchimp ──

test("sem chave do Mailchimp: a live é criada e nenhum email é tocado", async () => {
  const r = await scheduleCard({ cardId: id24(1) }, NOW);
  assert.deepEqual(r.problems, []);
  assert.equal(S.mc.chamadas, 0);
  assert.equal((await itemOf(id24(1), NOW)).emails, null);
});

test("criar a live agenda os 2 emails: horário, assunto, link, thumb e destinatários", async () => {
  ligarMailchimp();
  const r = await scheduleCard({ cardId: id24(1) }, NOW);
  assert.deepEqual(r.problems, []);
  const [e1, e2] = S.mc.campanhas;
  assert.equal(S.mc.campanhas.length, 2);
  assert.equal(e1.quando, "2026-12-01T11:15:00.000Z", "07h15 em Campo Grande");
  assert.equal(e2.quando, "2026-12-01T15:15:00.000Z", "11h15 em Campo Grande");
  assert.equal(e1.status, "schedule");
  assert.equal(e1.settings.title, `Live 2026-12-01 · E1 · ${r.videoId} · v2`);
  assert.equal(e1.settings.subject_line, "🔴 LIVE HOJE 🔴 - Dezembro é realmente um mês ruim para captar alunos? - 01/12");
  assert.equal(e2.settings.subject_line, "🔴 ESTAMOS AO VIVO 🔴 - Dezembro é realmente um mês ruim para captar alunos? - 01/12");
  assert.deepEqual(e1.recipients, { list_id: "LISTA1", segment_opts: { saved_segment_id: 77 } });
  assert.ok(e1.html!.includes(`https://www.youtube.com/watch?v=${r.videoId}`));
  assert.ok(e1.html!.includes(`https://i.ytimg.com/vi/${r.videoId}/maxresdefault.jpg`));
  assert.ok(e1.html!.includes("Tema de hoje: Dezembro é realmente um mês ruim para captar alunos?"));
  assert.ok(e1.html!.includes("Às 12h15 (horário de Brasília)"));
  assert.ok(!/11h15|GMT-4/.test(e1.html!), "nenhum horário de Campo Grande no texto");
  assert.ok(e1.html!.includes("*|UNSUB|*"));
  const it = await itemOf(id24(1), NOW);
  assert.deepEqual(it.emails, { 1: "agendado", 2: "agendado", falta: false });
});

test("rodar de novo não duplica os emails", async () => {
  ligarMailchimp();
  await autoSchedule(NOW);
  await autoSchedule(NOW);
  assert.equal(S.mc.campanhas.length, 6);
  assert.ok(S.mc.campanhas.every((c) => c.status === "schedule"));
});

test("live criada depois das 07h15 do dia: só o email das 11h15, com aviso", async () => {
  ligarMailchimp();
  const manha = new Date("2026-12-01T12:00:00Z"); // 08h em Campo Grande
  const r = await scheduleCard({ cardId: id24(1) }, manha);
  assert.equal(S.mc.campanhas.length, 1);
  assert.equal(S.mc.campanhas[0].quando, "2026-12-01T15:15:00.000Z");
  assert.ok(r.problems.some((x) => /Email 1 \(07h15\) não agendado/.test(x)), r.problems.join());
});

test("live criada antes de ligar o Mailchimp: 'Agendar emails' agenda depois", async () => {
  const r = await scheduleCard({ cardId: id24(2) }, NOW);
  ligarMailchimp();
  assert.equal((await itemOf(id24(2), NOW)).emails?.falta, true);
  const e = await scheduleEmailsForCard(id24(2), NOW);
  assert.equal(e.videoId, r.videoId);
  assert.deepEqual(e.problems, []);
  assert.equal(S.mc.campanhas.length, 2);
  assert.deepEqual((await itemOf(id24(2), NOW)).emails, { 1: "agendado", 2: "agendado", falta: false });
});

test("Mailchimp recusa: a live fica criada, o aviso aparece e a nova tentativa reaproveita o rascunho", async () => {
  ligarMailchimp();
  S.mc.falharAgendamento = true;
  const r = await scheduleCard({ cardId: id24(1) }, NOW);
  assert.ok(S.bcasts.has(r.videoId));
  assert.ok(r.problems.some((x) => x.includes("Agendamento recusado")), r.problems.join());
  assert.equal((await itemOf(id24(1), NOW)).emails?.falta, true);
  S.mc.falharAgendamento = false;
  await scheduleEmailsForCard(id24(1), NOW);
  assert.equal(S.mc.campanhas.length, 2, "não criou campanhas novas");
  assert.ok(S.mc.campanhas.every((c) => c.status === "schedule"));
});

test("live recriada (vídeo novo): o email agendado é corrigido para o link novo", async () => {
  ligarMailchimp();
  const r1 = await scheduleCard({ cardId: id24(1) }, NOW);
  S.bcasts.delete(r1.videoId); // apagaram a live no YouTube
  S.comments = S.comments.filter((c) => !c.text.startsWith("[agendador"));
  S.cards[0].dueComplete = false;
  const r2 = await scheduleCard({ cardId: id24(1) }, NOW);
  assert.notEqual(r1.videoId, r2.videoId);
  assert.equal(S.mc.campanhas.length, 2, "reaproveitou as campanhas do dia");
  assert.ok(S.mc.campanhas.every((c) => c.status === "schedule" && c.settings.title.includes(r2.videoId) && c.html!.includes(r2.videoId)));
});

test("live apagada no YouTube: os emails dela aparecem como órfãos e são cancelados", async () => {
  ligarMailchimp();
  const r = await scheduleCard({ cardId: id24(1) }, NOW);
  S.bcasts.delete(r.videoId);
  const plano = await buildPlan(NOW);
  assert.equal(plano.mailchimp.orfas.length, 2);
  const c = await cancelOrphanEmails(NOW);
  assert.equal(c.canceladas, 2);
  assert.ok(S.mc.campanhas.every((x) => x.status === "save"), "desagendadas (ficam como rascunho)");
  assert.equal((await buildPlan(NOW)).mailchimp.orfas.length, 0);
});

test("trocar a lista: emails já agendados viram 'desatualizado' e a correção reaproveita as campanhas", async () => {
  ligarMailchimp();
  await scheduleCard({ cardId: id24(1) }, NOW);
  process.env.MAILCHIMP_SEGMENT_ID = "88";
  const it = await itemOf(id24(1), NOW);
  assert.deepEqual(it.emails, { 1: "desatualizado", 2: "desatualizado", falta: true });
  await scheduleEmailsForCard(id24(1), NOW);
  assert.equal(S.mc.campanhas.length, 2);
  assert.ok(S.mc.campanhas.every((c) => c.status === "schedule" && (c.recipients.segment_opts as { saved_segment_id: number }).saved_segment_id === 88));
});

test("modo automático completa os emails de lives já criadas", async () => {
  await autoSchedule(NOW); // sem Mailchimp: só as lives
  ligarMailchimp();
  const r = await autoSchedule(NOW);
  assert.equal(r.errors.length, 0, r.errors.join());
  assert.equal(S.mc.campanhas.filter((c) => c.status === "schedule").length, 6);
});

test("dentro da margem: email com link antigo é cancelado em vez de sair errado", async () => {
  ligarMailchimp();
  const r1 = await scheduleCard({ cardId: id24(1) }, NOW);
  S.bcasts.delete(r1.videoId);
  S.comments = S.comments.filter((c) => !c.text.startsWith("[agendador"));
  S.cards[0].dueComplete = false;
  const quase = new Date("2026-12-01T11:10:00Z"); // 07h10: email 1 sairia em 5 min com o link morto
  const r2 = await scheduleCard({ cardId: id24(1) }, quase);
  assert.ok(r2.problems.some((x) => /Email 1 \(07h15\) cancelado/.test(x)), r2.problems.join());
  const e1 = S.mc.campanhas.find((c) => c.settings.title.includes("· E1 ·"))!;
  assert.equal(e1.status, "save");
});

test("duas lives na mesma data: cada uma fica com os seus emails", async () => {
  ligarMailchimp();
  S.cards[1].name = "LIVE - 01/12"; // card 2 também no dia 01/12, com outro título
  const a = await scheduleCard({ cardId: id24(1) }, NOW);
  const b = await scheduleCard({ cardId: id24(2) }, NOW);
  assert.notEqual(a.videoId, b.videoId);
  const agendadas = S.mc.campanhas.filter((c) => c.status === "schedule");
  assert.equal(agendadas.length, 4);
  assert.equal(agendadas.filter((c) => c.settings.title.includes(a.videoId)).length, 2);
  assert.equal(agendadas.filter((c) => c.settings.title.includes(b.videoId)).length, 2);
});

test("card mudou de data e a live antiga continua no canal: emails dela aparecem como 'fora' e o cron não cancela", async () => {
  ligarMailchimp();
  const r1 = await scheduleCard({ cardId: id24(1) }, NOW);
  S.cards[0].name = "LIVE - 08/12";
  S.cards[0].dueComplete = false;
  await scheduleCard({ cardId: id24(1) }, NOW);
  const plano = await buildPlan(NOW);
  const fora = plano.mailchimp.orfas.filter((o) => o.titulo.includes(r1.videoId));
  assert.equal(fora.length, 2);
  assert.ok(fora.every((o) => o.motivo === "fora"));
  await autoSchedule(NOW);
  assert.ok(S.mc.campanhas.filter((c) => c.settings.title.includes(r1.videoId)).every((c) => c.status === "schedule"), "cron não mexe");
  await cancelOrphanEmails(NOW, true); // botão do painel
  assert.ok(S.mc.campanhas.filter((c) => c.settings.title.includes(r1.videoId)).every((c) => c.status === "save"));
});

test("texto do email mudou de versão: campanhas já agendadas aparecem para corrigir e são refeitas", async () => {
  ligarMailchimp();
  const r = await scheduleCard({ cardId: id24(1) }, NOW);
  for (const c of S.mc.campanhas) c.settings.title = c.settings.title.replace(/ · v\d+$/, ""); // como as do modelo antigo
  assert.deepEqual((await itemOf(id24(1), NOW)).emails, { 1: "desatualizado", 2: "desatualizado", falta: true });
  await scheduleEmailsForCard(id24(1), NOW);
  assert.equal(S.mc.campanhas.length, 2, "reaproveitou");
  assert.ok(S.mc.campanhas.every((c) => c.status === "schedule" && c.settings.title === c.settings.title.replace(/ · v\d+$/, "") + " · v2"));
  assert.ok(S.mc.campanhas.every((c) => c.settings.title.includes(r.videoId)));
});

test("faltando menos de 10 min: email do modelo antigo (mesmo link) não é cancelado", async () => {
  ligarMailchimp();
  await scheduleCard({ cardId: id24(1) }, NOW);
  for (const c of S.mc.campanhas) c.settings.title = c.settings.title.replace(/ · v\d+$/, "");
  const quase = new Date("2026-12-01T11:10:00Z"); // 07h10 em Campo Grande
  const r = await scheduleEmailsForCard(id24(1), quase);
  const e1 = S.mc.campanhas.find((c) => c.settings.title.includes("· E1 ·"))!;
  assert.equal(e1.status, "schedule", "segue agendado");
  assert.ok(!r.problems.some((x) => /cancelado|não agendado/.test(x)), r.problems.join());
  const e2 = S.mc.campanhas.find((c) => c.settings.title.includes("· E2 ·"))!;
  assert.ok(e2.settings.title.endsWith(" · v2"), "o das 11h15 ainda dá tempo: foi refeito");
});

test("faltando menos de 10 min com a campanha nova E a antiga agendadas: só uma sai", async () => {
  ligarMailchimp();
  await scheduleCard({ cardId: id24(1) }, NOW);
  const e1 = S.mc.campanhas.find((c) => c.settings.title.includes("· E1 ·"))!;
  // sobra do modelo antigo, mesmo vídeo e lista, que um cancelamento anterior não conseguiu tirar
  S.mc.campanhas.push({ ...e1, id: "mcVelha", settings: { ...e1.settings, title: e1.settings.title.replace(/ · v\d+$/, "") } });
  await scheduleEmailsForCard(id24(1), new Date("2026-12-01T11:10:00Z"));
  assert.equal(S.mc.campanhas.filter((c) => c.settings.title.includes("· E1 ·") && c.status === "schedule").length, 1);
});

test("refazer o texto falha no meio: o email volta a ficar agendado como estava", async () => {
  ligarMailchimp();
  await scheduleCard({ cardId: id24(1) }, NOW);
  for (const c of S.mc.campanhas) c.settings.title = c.settings.title.replace(/ · v\d+$/, "");
  S.mc.falharAgendamento = true; // o schedule falha; a nova tentativa de voltar também
  const r = await scheduleEmailsForCard(id24(1), NOW);
  assert.ok(r.problems.every((x) => /DESAGENDADO/.test(x)), r.problems.join());
  S.mc.falharAgendamento = false;
});

// ── Lives antigas e título dos vídeos ──
const yt = await import("./youtube.ts");

test("lives antigas: lista só as que estão sem thumb personalizada, da mais recente para a mais antiga", async () => {
  S.passadas.set("aaaaaaaaaaa", { title: "Live com thumb", quando: "2026-11-20T15:15:00Z", custom: true, description: "" });
  S.passadas.set("bbbbbbbbbbb", { title: "Live sem thumb antiga", quando: "2026-11-10T15:15:00Z", custom: false, description: "" });
  S.passadas.set("ccccccccccc", { title: "Live sem thumb recente", quando: "2026-11-25T15:15:00Z", custom: false, description: "" });
  const { lives: l, truncado } = await yt.livesSemThumb();
  assert.deepEqual(l.map((x) => x.id), ["ccccccccccc", "bbbbbbbbbbb"]);
  assert.equal(l[0].title, "Live sem thumb recente");
  assert.equal(truncado, false);
});

test("trocar o título do vídeo mantém a descrição e as tags", async () => {
  S.passadas.set("ddddddddddd", { title: "rascunho", quando: "", custom: false, description: "Descrição longa do episódio", tags: ["inglês", "escola"] });
  await yt.atualizarTitulo("ddddddddddd", "AGENDA | 5 formas | Passos de Crescimento 66");
  const v = S.passadas.get("ddddddddddd")!;
  assert.equal(v.title, "AGENDA | 5 formas | Passos de Crescimento 66");
  assert.equal(v.description, "Descrição longa do episódio");
  assert.deepEqual(v.tags, ["inglês", "escola"]);
});

// ── Latência e playlists ──

test("live criada com latência ultrabaixa e na playlist Clube do Meio Dia (sem duplicar)", async () => {
  const r = await scheduleCard({ cardId: id24(1) }, NOW);
  assert.deepEqual(r.problems, []);
  assert.equal(S.bcasts.get(r.videoId)!.latency, "ultraLow");
  assert.equal(S.bcasts.get(r.videoId)!.dvr, true);
  assert.deepEqual(S.playlists.get("PL_CLUBE")!.videos, [r.videoId]);
  await yt.colocarNaPlaylist("clube do meio dia", r.videoId); // de novo, e sem acento/maiúscula
  assert.deepEqual(S.playlists.get("PL_CLUBE")!.videos, [r.videoId]);
});

test("YouTube recusa DVR com latência ultrabaixa: cria sem DVR e avisa", async () => {
  S.recusarDvrUltra = true;
  const r = await scheduleCard({ cardId: id24(1) }, NOW);
  assert.equal(S.inserts, 1, "só a tentativa aceita criou live");
  assert.equal(S.bcasts.get(r.videoId)!.latency, "ultraLow");
  assert.equal(S.bcasts.get(r.videoId)!.dvr, false);
  assert.ok(r.problems.some((x) => x.includes("sem DVR")), r.problems.join());
});

test("playlist que não existe no canal vira aviso, não erro", async () => {
  S.playlists.delete("PL_CLUBE");
  const r = await scheduleCard({ cardId: id24(1) }, NOW);
  assert.ok(S.bcasts.has(r.videoId));
  assert.ok(r.problems.some((x) => x.includes('playlist "Clube do Meio Dia" não encontrada')), r.problems.join());
});

test("vídeo vai para a playlist Passos de Crescimento", async () => {
  assert.equal(await yt.colocarNaPlaylist(yt.PLAYLIST_VIDEOS, "eeeeeeeeeee"), null);
  assert.deepEqual(S.playlists.get("PL_PASSOS")!.videos, ["eeeeeeeeeee"]);
});
