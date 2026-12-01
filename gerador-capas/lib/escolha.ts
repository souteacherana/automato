import type { Foto, Tom } from "./tipos.ts";

/**
 * Cada pista precisa casar no INÍCIO de uma palavra: sem isso "através" virava "trav",
 * "prepare" virava "pare" e "desmarcou" virava "marco". Use FIM para exigir a palavra inteira.
 */
const FIM = "(?![\\p{L}\\p{N}])";
const pistas = (...alternativas: string[]) =>
  new RegExp(`(?<![\\p{L}\\p{N}])(?:${alternativas.join("|")})`, "iu");

const PISTAS: Record<Exclude<Tom, "explicativo">, RegExp> = {
  alerta: pistas(
    `ca[ií](u|r|ram|ndo)?${FIM}`, "queda", "despenc", "afund", "err[aoe]", `n[ãa]o${FIM}`, "nunca", "jamais",
    `parem?${FIM}`, "crise", "medo", "perd", "preju[ií]z", "problema", "risco", "cuidado", "dif[ií]cil", "fracass",
    `sum(i|iu|iram|ir|indo|i[çc]o)${FIM}`, "cancel", "desist", `trav(o|ou|a|as|am|ar|aram|ando|ad[ao]s?)${FIM}`, "evas", "evit",
    "vazi", "ningu[ée]m", `pior(es)?${FIM}`, "armadilh", "inadimpl", `em baixa${FIM}`, "baixou", "baixaram",
  ),
  // "faturamento" e "resultado" sozinhos são neutros: só a palavra de alta dá o tom positivo.
  positivo: pistas(
    "cresc", "aument", "vend[ae]r? mais", "sucesso", "conquist", `lot(a|am|ar|aram|ou|ad[ao]s?|ando|e|em)${FIM}`, "dobr",
    "triplic", "ganh", "comemor", "melhor", "lucr", "recorde", "vit[óo]ria",
  ),
};

/** Palavras do título que pedem um gesto específico na foto. */
const GESTOS: [RegExp, string[]][] = [
  [pistas(`como${FIM}`, "passo", "aula", "ensin", "aprend", "guia", "estrat[ée]gi", "m[ée]todo"), ["explicando", "apontando"]],
  [/\?/, ["explicando", "maos-juntas"]],
  [pistas("aten[çc][ãa]o", `agora${FIM}`, `(est|ess)[ea]s?${FIM}`, `isso${FIM}`, `aqui${FIM}`), ["apontando", "braco-erguido"]],
  [pistas("comemor", "conquist", "vit[óo]ria", "sucesso", "dobr", `lot(a|am|ar|aram|ou|ad[ao]s?|ando|e|em)${FIM}`), ["comemorando", "braco-erguido"]],
];

/** Fotos com placa só fazem sentido em temas de premiação. */
const PREMIACAO = pistas(
  `pr[êe]mi(o|os|a|as|am|amos|ar|ad[ao]s?|a[çc](ão|ões|ao|oes)|ou)${FIM}`, `placas?${FIM}`, "trof[ée]u", `10 ?k${FIM}`, `marcos?${FIM}`,
  `reconhec(id[ao]s?|imento)${FIM}`, "homenag",
);

export function tomDoTitulo(titulo: string): Tom {
  if (PISTAS.alerta.test(titulo)) return "alerta";
  if (PISTAS.positivo.test(titulo)) return "positivo";
  return "explicativo";
}

function semente(texto: string) {
  let h = 2166136261;
  for (const c of texto) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  return h;
}

export function pontuar(titulo: string, foto: Foto, recentes: Foto[] = []): number {
  // Foto sem tags só entra quando não há nenhuma marcada.
  if (foto.tons.length === 0) return -1000;

  const tom = tomDoTitulo(titulo);
  let pontos = (foto.nota ?? 2) * 4;
  if (foto.tons[0] === tom) pontos += 30;
  else if (foto.tons.includes(tom)) pontos += 20;

  if (GESTOS.some(([re, gestos]) => re.test(titulo) && gestos.includes(foto.gesto ?? ""))) pontos += 8;
  if (foto.gesto === "placa") pontos += PREMIACAO.test(titulo) ? 40 : -60;

  // Evita repetir: pesa mais quanto mais recente foi o uso.
  recentes.forEach((r, i) => {
    if (r.arquivo === foto.arquivo) pontos -= Math.max(8, 40 - i * 4);
    else if (i < 4 && r.grupo && r.grupo === foto.grupo) pontos -= 10;
  });

  // Desempate que varia conforme o título, mas é sempre igual para o mesmo título.
  return pontos + (semente(titulo + foto.arquivo) % 1000) / 100;
}

/** Fotos da melhor para a pior; fotos parecidas vão para o fim da fila. */
export function ordenarFotos(titulo: string, fotos: Foto[], recentes: string[] = []): Foto[] {
  const usadas = recentes.map((nome) => fotos.find((f) => f.arquivo === nome)).filter((f): f is Foto => Boolean(f));
  const ordem = fotos.map((f) => ({ f, p: pontuar(titulo, f, usadas) })).sort((a, b) => b.p - a.p);

  const grupos = new Set<string>();
  const primeiras: Foto[] = [];
  const parecidas: Foto[] = [];
  // Foto sem tags ou com placa fora de premiação (pontos negativos) só depois de todas as boas,
  // senão o "Outra sugestão" a traz antes das parecidas bem marcadas.
  const ultimas: Foto[] = [];
  for (const { f, p } of ordem) {
    if (p < 0) {
      ultimas.push(f);
      continue;
    }
    const grupo = f.grupo ?? f.arquivo;
    (grupos.has(grupo) ? parecidas : primeiras).push(f);
    grupos.add(grupo);
  }
  return [...primeiras, ...parecidas, ...ultimas];
}

/** "variacao" passa para a próxima candidata. */
export function escolherFoto(titulo: string, fotos: Foto[], variacao = 0, recentes: string[] = []): Foto | null {
  if (fotos.length === 0) return null;
  const ordem = ordenarFotos(titulo, fotos, recentes);
  return ordem[variacao % ordem.length];
}
