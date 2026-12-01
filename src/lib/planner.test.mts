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
  bcasts: Map<string, { title: string; start: string; stream?: string; thumb?: boolean; category?: string }>;
  clock: number;
  seq: number;
  loseNextInsert: boolean;
  inserts: number;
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
  };
}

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
      if (q.get("broadcastStatus") === "upcoming")
        return json({ items: [...S.bcasts].map(([id, b]) => ({ id, snippet: { title: b.title, scheduledStartTime: b.start } })) });
      const ids = q.get("id")!.split(",");
      return json({ items: ids.filter((i) => S.bcasts.has(i)).map((i) => ({ id: i, contentDetails: { boundStreamId: S.bcasts.get(i)!.stream } })) });
    }
    if (p.endsWith("/liveBroadcasts") && m === "POST") {
      const b = JSON.parse(String(init!.body));
      const vid = `vid${String(++S.inserts).padStart(8, "0")}`;
      S.bcasts.set(vid, { title: b.snippet.title, start: b.snippet.scheduledStartTime });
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
  throw new Error(`fetch não simulado: ${m} ${u}`);
}) as typeof fetch;

const { buildPlan, scheduleCard, autoSchedule } = await import("./planner.ts");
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
