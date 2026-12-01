import assert from "node:assert/strict";
import { test } from "node:test";
import { marcar, mesDe, usadasNoMes } from "./mes.ts";

test("o mês vira à meia-noite de Campo Grande (UTC-4)", () => {
  assert.equal(mesDe(new Date("2026-12-01T03:59:00Z")), "2026-11", "23h59 de 30/11 em Campo Grande");
  assert.equal(mesDe(new Date("2026-12-01T04:00:00Z")), "2026-12", "00h00 de 01/12 em Campo Grande");
});

test("fotos usadas valem só no mês: no dia 1º os X somem", () => {
  const nov = marcar(null, "a.jpg", new Date("2026-11-20T15:00:00Z"));
  assert.deepEqual(Object.keys(usadasNoMes(nov, new Date("2026-11-30T20:00:00Z"))), ["a.jpg"]);
  assert.deepEqual(usadasNoMes(nov, new Date("2026-12-01T12:00:00Z")), {});
  const dez = marcar(nov, "b.jpg", new Date("2026-12-02T15:00:00Z"));
  assert.deepEqual(Object.keys(dez.fotos), ["b.jpg"], "registro do mês anterior é descartado");
  assert.equal(dez.mes, "2026-12");
});

test("marcar de novo atualiza a data", () => {
  const r1 = marcar(null, "a.jpg", new Date("2026-12-02T15:00:00Z"));
  const r2 = marcar(r1, "a.jpg", new Date("2026-12-05T15:00:00Z"));
  assert.equal(r2.fotos["a.jpg"], "2026-12-05T15:00:00.000Z");
});
