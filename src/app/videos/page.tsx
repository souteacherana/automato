import {
  Anton,
  Bebas_Neue,
  Cinzel,
  Forum,
  Montserrat,
  Oswald,
  Playfair_Display,
} from "next/font/google";
import { Menu } from "../menu";
import { missingEnv } from "@/lib/env";
import { assertChannel } from "@/lib/youtube";
import { EditorVideo, type OpcaoFonte } from "./editor-video";

// Fontes do texto da thumb de vídeo. Anton é a do modelo "podcast"; Cinzel e Forum são as das thumbs das lives.
const anton = Anton({ subsets: ["latin", "latin-ext"], weight: "400" });
const bebas = Bebas_Neue({ subsets: ["latin", "latin-ext"], weight: "400" });
const montserrat = Montserrat({
  subsets: ["latin", "latin-ext"],
  weight: ["900"],
});
const oswald = Oswald({ subsets: ["latin", "latin-ext"], weight: ["700"] });
const cinzel = Cinzel({ subsets: ["latin", "latin-ext"], weight: ["900"] });
const playfair = Playfair_Display({
  subsets: ["latin", "latin-ext"],
  weight: ["900"],
});
const forum = Forum({ subsets: ["latin", "latin-ext"], weight: "400" });

const FONTES: OpcaoFonte[] = [
  {
    id: "anton",
    nome: "Anton",
    familia: anton.style.fontFamily,
    peso: 400,
    linha: 1.02,
  },
  {
    id: "bebas",
    nome: "Bebas Neue",
    familia: bebas.style.fontFamily,
    peso: 400,
    linha: 0.98,
  },
  {
    id: "montserrat",
    nome: "Montserrat",
    familia: montserrat.style.fontFamily,
    peso: 900,
    linha: 1.1,
  },
  {
    id: "oswald",
    nome: "Oswald",
    familia: oswald.style.fontFamily,
    peso: 700,
    linha: 1.08,
  },
  {
    id: "cinzel",
    nome: "Cinzel",
    familia: cinzel.style.fontFamily,
    peso: 900,
    linha: 1.12,
  },
  {
    id: "playfair",
    nome: "Playfair",
    familia: playfair.style.fontFamily,
    peso: 900,
    linha: 1.12,
  },
  {
    id: "forum",
    nome: "Forum",
    familia: forum.style.fontFamily,
    peso: 400,
    linha: 1.12,
  },
];

export const dynamic = "force-dynamic";
export const metadata = { title: "Thumb de vídeo · Agendador" };

export default async function Videos() {
  const demo =
    process.env.DEMO_MODE === "1" && process.env.NODE_ENV !== "production";
  let ytReady = false;
  if (!demo && !missingEnv().length) {
    ytReady = await assertChannel().then(
      () => true,
      () => false,
    );
  }

  return (
    <>
      <Menu />
      <main className="mx-auto w-full max-w-[1180px] flex-1 px-6 pt-12 pb-24">
        <header className="mb-10 flex flex-wrap items-end justify-between gap-6">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-brand">
              @souteacherana · YouTube
            </p>
            <h1 className="mt-3 font-serif text-5xl leading-[1.05] font-extrabold tracking-tight text-navy text-balance">
              Thumb de vídeo
            </h1>
            <p className="mt-3 text-[15px] text-muted">
              Vídeos de sexta e domingo: fundo, foto recortada da expert e o
              texto.
            </p>
          </div>
        </header>
        {!ytReady && (
          <p className="mb-6 border-l-2 border-brand bg-card px-5 py-3 text-[14px] text-muted">
            {demo
              ? "Modo demonstração: dá para montar a thumb, mas não enviar ao YouTube."
              : "Conecte o YouTube no painel para enviar a thumb ao vídeo."}
          </p>
        )}
        <EditorVideo
          fontes={FONTES}
          fonteArroba={forum.style.fontFamily}
          ytReady={ytReady}
        />
      </main>
    </>
  );
}
