import assert from "node:assert/strict";
import { test } from "node:test";
import { lerTituloVideo, montarTitulo, problemasTitulo, proximoEpisodio } from "./titulo-video.ts";

test("monta o título nas 3 partes", () => {
  assert.equal(
    montarTitulo({ tema: "agenda", titulo: "5 formas de gerenciar sua agenda  sem perder suas férias", episodio: "65" }),
    "AGENDA | 5 formas de gerenciar sua agenda sem perder suas férias | Passos de Crescimento 65",
  );
});

test("lê um título no padrão (e recusa o que não segue)", () => {
  assert.deepEqual(lerTituloVideo("AGENDA | 5 formas de gerenciar sua agenda sem perder suas férias | Passos de Crescimento 65"), {
    tema: "AGENDA",
    titulo: "5 formas de gerenciar sua agenda sem perder suas férias",
    episodio: "65",
  });
  assert.equal(lerTituloVideo("Live de hoje"), null);
});

test("próximo episódio pelos últimos títulos", () => {
  assert.equal(proximoEpisodio(["A | x | Passos de Crescimento 64", "B | y | Passos de Crescimento 65", "Live qualquer"]), 66);
  assert.equal(proximoEpisodio(["Live qualquer"]), null);
});

test("limite de 100 caracteres do YouTube", () => {
  assert.deepEqual(problemasTitulo("a".repeat(100)), []);
  assert.equal(problemasTitulo("a".repeat(101)).length, 1);
});
