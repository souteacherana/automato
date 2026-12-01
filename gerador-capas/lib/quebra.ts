import type { Quebra } from "./tipos.ts";

/** Palavras que não devem ficar sozinhas no fim de uma linha. */
const LIGACOES = new Set(
  "A O AS OS UM UMA DE DA DO DAS DOS EM NA NO NAS NOS E OU QUE SE COM SEM POR PRA PARA SEU SUA MAIS NÃO".split(" "),
);

const limpa = (p: string) => p.replace(/[^\p{L}\p{N}]/gu, "");

/** Palavra que fecha frase ou oração: o destaque nunca passa dela. */
const FECHA = /[.!?:,;—–-]$/;
/** "5", "10K", "R$", "3X": não ficam sozinhos longe da palavra que contam. */
const NUMERO = /^(R\$|US\$|\d+(?:[.,]\d+)*%?[KX]?)$/;

/** Escolhe o trecho [inicio, fim) que vai em vermelho. */
function acharDestaque(palavras: string[]): [number, number] {
  const p = palavras.map(limpa);

  // "NÃO DEVE", "NUNCA FAÇA", "PARE DE FAZER", "SEM GASTAR"
  // (a primeira ocorrência que não termina a frase: "NÃO, ..." passa para a próxima)
  const i = p.findIndex(
    (w, k) => ["NÃO", "NUNCA", "PARE", "SEM", "JAMAIS"].includes(w) && k + 1 < p.length && !FECHA.test(palavras[k]) && p[k + 1] !== "",
  );
  if (i >= 0) {
    let fim = i + 2;
    while (fim < p.length && LIGACOES.has(p[fim - 1]) && !FECHA.test(palavras[fim - 1])) fim++;
    return [i, fim];
  }

  // Pergunta: a última palavra costuma ser o ponto central.
  const ultima = p.length - 1;
  if (palavras[ultima].endsWith("?") && p[ultima].length >= 6) return [ultima, ultima + 1];

  // Senão, a palavra mais longa (com o número que a acompanha: "5 PASSOS", "R$ 500").
  let maior = 0;
  p.forEach((w, k) => {
    if (w.length > p[maior].length) maior = k;
  });
  let ini = maior;
  while (ini > 0 && NUMERO.test(palavras[ini - 1]) && !FECHA.test(palavras[ini - 1]) && maior - ini < 2) ini--;
  return [ini, maior + 1];
}

/** Divide palavras em linhas equilibradas (programação dinâmica). */
function equilibrar(palavras: string[], alvo = 13, maximo = 18): string[] {
  const n = palavras.length;
  if (n === 0) return [];
  const custo = new Array<number>(n + 1).fill(Infinity);
  const corte = new Array<number>(n + 1).fill(n);
  custo[n] = 0;

  for (let i = n - 1; i >= 0; i--) {
    for (let j = i + 1; j <= n; j++) {
      const linha = palavras.slice(i, j).join(" ");
      if (linha.length > maximo && j > i + 1) break;
      let c = (linha.length - alvo) ** 2 + 20;
      if (j < n && (LIGACOES.has(limpa(palavras[j - 1])) || NUMERO.test(palavras[j - 1]))) c += 60;
      if (c + custo[j] < custo[i]) {
        custo[i] = c + custo[j];
        corte[i] = j;
      }
    }
  }

  const linhas: string[] = [];
  for (let i = 0; i < n; i = corte[i]) linhas.push(palavras.slice(i, corte[i]).join(" "));
  return linhas;
}

export function quebrarTitulo(titulo: string): Quebra {
  const palavras = titulo.trim().toLocaleUpperCase("pt-BR").split(/\s+/).filter(Boolean);
  if (palavras.length === 0) return { linhas: [], destaque: 0 };

  const [ini, fim] = acharDestaque(palavras);

  // Cada frase é quebrada separadamente, para o ponto sempre encerrar a linha.
  const porFrase = (trecho: string[]) => {
    const linhas: string[] = [];
    let frase: string[] = [];
    trecho.forEach((w, k) => {
      frase.push(w);
      if (/[.!?:]$/.test(w) || k === trecho.length - 1) {
        // Frases curtas ficam inteiras numa linha.
        if (frase.join(" ").length <= 18) linhas.push(frase.join(" "));
        else linhas.push(...equilibrar(frase));
        frase = [];
      }
    });
    return linhas;
  };

  const antes = porFrase(palavras.slice(0, ini));
  const depois = porFrase(palavras.slice(fim));
  return {
    linhas: [...antes, palavras.slice(ini, fim).join(" "), ...depois],
    destaque: antes.length,
  };
}

/** Confere se as linhas têm exatamente as palavras do título, na ordem. */
export function mesmoTexto(titulo: string, linhas: string[]): boolean {
  const normaliza = (s: string) => s.toLocaleUpperCase("pt-BR").split(/\s+/).filter(Boolean).join(" ");
  return normaliza(titulo) === normaliza(linhas.join(" "));
}
