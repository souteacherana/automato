export const LARGURA = 1280;
export const ALTURA = 720;

/** Onde o rosto deve ficar na capa e com que altura, como na D8. */
const ROSTO_X = 400;
const ROSTO_Y = 168;
const ROSTO_ALTURA = 190;
/** A foto real precisa passar do início da caixa de texto (x = 652). */
const BORDA_DIREITA_MINIMA = 700;

export type Ajuste = { zoom: number; deslocX: number; deslocY: number };
export type Rosto = { focoX: number; focoY: number; rostoAltura?: number };

const limitar = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/** Calcula posição e tamanho da foto na capa a partir das tags do rosto. */
export function enquadrar(larguraFoto: number, alturaFoto: number, rosto: Rosto, ajuste: Ajuste) {
  const proporcao = larguraFoto / alturaFoto;
  const alturaMinima = Math.max(ALTURA, BORDA_DIREITA_MINIMA / proporcao);
  const desejada = rosto.rostoAltura ? ROSTO_ALTURA / rosto.rostoAltura : 1000;
  // O teto evita ampliar demais fotos em que a pessoa está distante.
  const h = limitar(desejada, alturaMinima, Math.max(alturaMinima, 1500)) * ajuste.zoom;
  const w = h * proporcao;
  // O rosto tem prioridade: se a foto precisar ir para a esquerda, o lado direito é completado.
  const minimoX = BORDA_DIREITA_MINIMA - w;
  const x = limitar(ROSTO_X - rosto.focoX * w + ajuste.deslocX, Math.min(minimoX, 0), 0);
  const y = limitar(ROSTO_Y - rosto.focoY * h + ajuste.deslocY, ALTURA - h, 0);
  return { x, y, w, h };
}
