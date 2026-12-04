// Título dos vídeos de sexta e domingo: "TEMA | título | Passos de Crescimento 65".
// Funções puras (usadas pela tela e pelos testes).

export const SERIE = "Passos de Crescimento";
export const LIMITE_TITULO = 100; // o YouTube não aceita mais que isso

export type PartesTitulo = { tema: string; titulo: string; episodio: string };

export function montarTitulo(p: PartesTitulo): string {
  const tema = p.tema.trim().toLocaleUpperCase("pt-BR");
  const titulo = p.titulo.trim().replace(/\s+/g, " ");
  const ep = p.episodio.trim();
  return [tema, titulo, ep ? `${SERIE} ${ep}` : SERIE].filter(Boolean).join(" | ");
}

/** Separa um título que já segue o padrão (para editar um vídeo que já tem título). Null se não seguir. */
export function lerTituloVideo(t: string): PartesTitulo | null {
  const m = t.match(/^\s*([^|]+?)\s*\|\s*(.+?)\s*\|\s*Passos de Crescimento\s*(\d+)?\s*$/i);
  return m ? { tema: m[1], titulo: m[2], episodio: m[3] ?? "" } : null;
}

/** Próximo episódio da série, a partir dos títulos dos últimos vídeos do canal. */
export function proximoEpisodio(titulos: string[]): number | null {
  const nums = titulos.map((t) => t.match(/Passos de Crescimento\s*(\d+)/i)?.[1]).filter((n): n is string => !!n).map(Number);
  return nums.length ? Math.max(...nums) + 1 : null;
}

/** Problemas que o YouTube recusaria. */
export function problemasTitulo(t: string): string[] {
  const p: string[] = [];
  if ([...t].length > LIMITE_TITULO) p.push(`passa de ${LIMITE_TITULO} caracteres`);
  if (/[<>]/.test(t)) p.push("o YouTube não aceita < e >");
  return p;
}
