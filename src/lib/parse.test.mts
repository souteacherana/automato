// node --test src/lib/parse.test.ts   (Node 24 roda TypeScript direto)
import { test } from "node:test";
import assert from "node:assert/strict";
import { dateFromName, findMarkedVideo, imageKind, marker, parseCard, sameLive, startIsoFor, titleFromDesc } from "./parse.ts";

const NOW = new Date("2026-12-01T12:00:00Z");

// Reconstruído dos prints dos cards da semana de 01/12/2026
const CARD_TERCA = `# Hey, teacher! 🥇

Dezembro chegou e, com ele, aquela velha crença de que ninguém mais quer contratar aulas de idiomas neste período.

Mas será que as pessoas realmente deixam de comprar ou são os professores que deixam de vender?

Enquanto você pensa em retomar sua divulgação em janeiro, seus potenciais alunos já estão fazendo planos para 2027.

📌 **Hoje, às 12h15, no YouTube:**

**Dezembro é realmente um mês ruim para captar alunos?**

Vou mostrar como aproveitar o comportamento do consumidor neste período, adaptar sua estratégia de divulgação e começar a preencher sua agenda de 2027 antes mesmo de o ano começar.

**Te espero às 12h15!** 🚀`;

const CARD_QUINTA = `## Hey, teacher! 🥇

Você quer faturar mais, trabalhar menos e ter um negócio mais organizado em 2027?

📌 **Hoje, às 12h15, no YouTube:**

**5 decisões que você precisa tomar em dezembro para começar 2027 na frente**

Vou mostrar quais decisões estratégicas você precisa antecipar.

**Te espero às 12h15!** 🚀`;

test("data a partir do nome do card, com variações", () => {
  assert.equal(dateFromName("LIVE - 01/12", NOW), "2026-12-01");
  assert.equal(dateFromName("LIVE 03/12", NOW), "2026-12-03");
  assert.equal(dateFromName("LIVE - 30/11", NOW), "2026-11-30");
  assert.equal(dateFromName("LIVE – 5/1", NOW), "2027-01-05"); // virada de ano
  assert.equal(dateFromName("Programação 2026", NOW), null);
});

test("horário: 11h15 Campo Grande = 15:15 UTC", () => {
  assert.equal(startIsoFor("2026-12-01"), "2026-12-01T15:15:00.000Z");
});

test("título = linha em negrito depois do 📌", () => {
  assert.equal(titleFromDesc(CARD_TERCA), "Dezembro é realmente um mês ruim para captar alunos?");
  assert.equal(titleFromDesc(CARD_QUINTA), "5 decisões que você precisa tomar em dezembro para começar 2027 na frente");
});

test("título na mesma linha do 📌 e fallback 🎯", () => {
  assert.equal(titleFromDesc("📌 Hoje, às 12h15, no YouTube: Como cobrar mais caro sem perder alunos"), "Como cobrar mais caro sem perder alunos");
  assert.equal(titleFromDesc("Texto\n\n🎯 Qual o preço certo da sua aula?\n\nMais"), "Qual o preço certo da sua aula?");
  assert.equal(titleFromDesc("só texto"), null);
});

test("descrição sem markdown e card completo", () => {
  const p = parseCard({ name: "LIVE - 01/12", desc: CARD_TERCA }, NOW);
  assert.deepEqual(p.problems, []);
  assert.equal(p.startIso, "2026-12-01T15:15:00.000Z");
  assert.ok(p.description.startsWith("Hey, teacher! 🥇\n\nDezembro chegou"));
  assert.ok(!p.description.includes("**") && !p.description.includes("#"));
  assert.ok(p.description.includes("📌 Hoje, às 12h15, no YouTube:"));
});

test("card sem título vira problema (precisa revisar)", () => {
  const p = parseCard({ name: "LIVE 02/12", desc: "Hey teacher\n\nsó texto" }, NOW);
  assert.equal(p.problems.length, 1);
});

test("data: horário e números soltos no nome não viram ano", () => {
  assert.equal(dateFromName("LIVE - 01/12 - 12h15", NOW), "2026-12-01");
  assert.equal(dateFromName("LIVE 02.12", NOW), "2026-12-02");
  assert.equal(dateFromName("LIVE - 03/12/2026", NOW), "2026-12-03");
});

test("quebra de linha forçada e escapes do Trello não vazam barras", () => {
  const t = titleFromDesc("📌 **Hoje, às 12h15, no YouTube:**\\\n**Quanto cobrar\\? 10\\% a mais\\!**");
  assert.equal(t, "Quanto cobrar? 10% a mais!");
});

test("prefere a linha 'Hoje, às 12h15, no YouTube' a outro 📌", () => {
  const d = "📌 Lembrete: inscrições abertas\n\nTexto\n\n📌 **Hoje, às 12h15, no YouTube:**\n\n**O título certo da live de hoje**";
  assert.equal(titleFromDesc(d), "O título certo da live de hoje");
});

test("título longo não é cortado: vira problema", () => {
  const p = parseCard({ name: "LIVE - 01/12", desc: `📌 Hoje, às 12h15, no YouTube:\n\n**${"palavra ".repeat(20)}**` }, NOW);
  assert.ok(p.problems.some((x) => x.includes("máximo 100")));
});

test("mesma live = mesmo título e mesmo horário", () => {
  assert.ok(sameLive({ title: "Título X", start: "2026-12-01T15:15:00Z" }, "título  x", "2026-12-01T15:15:00.000Z"));
  assert.ok(!sameLive({ title: "Título X", start: "2025-12-01T15:15:00Z" }, "Título X", "2026-12-01T15:15:00.000Z"));
});

test("tipo da imagem pelo conteúdo", () => {
  assert.equal(imageKind(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0]).buffer), "image/png");
  assert.equal(imageKind(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]).buffer), "image/jpeg");
  assert.equal(imageKind(new TextEncoder().encode("RIFF....WEBP").buffer as ArrayBuffer), null);
});

test("marcador por data: comentário da semana passada não bloqueia esta", () => {
  const old = `${marker("2026-11-24")} Live agendada: https://youtube.com/watch?v=AAAAAAAAAAA`;
  const cur = `${marker("2026-12-01")} Live agendada: https://youtube.com/watch?v=BBBBBBBBBBB`;
  assert.equal(findMarkedVideo([old], "2026-12-01"), null);
  assert.equal(findMarkedVideo([old, cur], "2026-12-01"), "BBBBBBBBBBB");
});
