export type Tom = "alerta" | "positivo" | "explicativo";

export type Foto = {
  arquivo: string;
  /** Posição do rosto na foto original, de 0 a 1. */
  focoX: number;
  focoY: number;
  /** Altura do rosto em relação à altura da foto. Define o zoom automático. */
  rostoAltura?: number;
  /** Tons com que a expressão combina; o primeiro é o principal. Vazio = sem tags. */
  tons: Tom[];
  expressao?: string;
  gesto?: string;
  /** De 1 (fraca para capa) a 3 (ótima). */
  nota?: number;
  /** Fotos quase iguais têm o mesmo grupo. */
  grupo?: string;
  roupa?: string;
};

export type Quebra = {
  linhas: string[];
  /** Índice da linha em vermelho. */
  destaque: number;
};

export type Sugestao = Quebra & {
  foto: string | null;
  focoX?: number;
  focoY?: number;
  origem: "regras" | "ia";
  aviso?: string;
};
