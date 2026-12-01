import assert from "node:assert/strict";
import { test } from "node:test";
import { assunto, horarioIso, htmlDoEmail, tituloCampanha } from "./email-live.ts";

const d = { tema: 'Preço <b>"caro"</b> & desconto', dateKey: "2026-12-03", videoId: "abc123XYZ_-", thumbUrl: "https://i.ytimg.com/vi/abc123XYZ_-/hqdefault.jpg" };

test("horários em Campo Grande (UTC-4)", () => {
  assert.equal(horarioIso("2026-12-03", 1), "2026-12-03T11:15:00.000Z");
  assert.equal(horarioIso("2026-12-03", 2), "2026-12-03T15:15:00.000Z");
});

test("assunto e nome interno", () => {
  assert.equal(assunto(d, 1), '🔴 LIVE HOJE 🔴 - Preço <b>"caro"</b> & desconto - 03/12');
  assert.equal(tituloCampanha(d, 2), "Live 2026-12-03 · E2 · abc123XYZ_- · v2");
});

test("HTML escapa o tema e traz data, link e descadastro", () => {
  const h = htmlDoEmail(d, 1);
  assert.ok(!h.includes("<b>"), "tema escapado");
  assert.ok(h.includes("Preço &lt;b&gt;&quot;caro&quot;&lt;/b&gt; &amp; desconto"));
  assert.ok(h.includes("Qui, 3 de dez de 2026<"));
  assert.ok(h.includes("Às 12h15 (horário de Brasília)"));
  assert.ok(h.includes("Ao vivo às 12h15 (horário de Brasília)"));
  assert.ok(!/11h15|07h15|GMT-4/.test(h), "sem horário de Campo Grande");
  assert.ok(h.includes('href="https://www.youtube.com/watch?v=abc123XYZ_-"'));
  assert.ok(h.includes("*|UNSUB|*"));
  assert.ok(htmlDoEmail(d, 2).includes("A live começou"));
});
