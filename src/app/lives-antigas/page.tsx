import { Cinzel, Forum } from "next/font/google";
import { missingEnv } from "@/lib/env";
import { assertChannel } from "@/lib/youtube";
import { Menu } from "../menu";
import { ThumbAvulsa } from "../thumb-avulsa";
import { LivesSemThumb } from "./sem-thumb";

// Fontes da thumb das lives (as mesmas do gerador de capas).
const cinzel = Cinzel({ subsets: ["latin", "latin-ext"], weight: ["700", "900"] });
const forum = Forum({ subsets: ["latin", "latin-ext"], weight: "400" });
const fontes = { titulo: cinzel.style.fontFamily, arroba: forum.style.fontFamily };

export const dynamic = "force-dynamic";
export const metadata = { title: "Lives antigas · Agendador" };

export default async function LivesAntigas() {
  const demo = process.env.DEMO_MODE === "1" && process.env.NODE_ENV !== "production";
  const ytReady = !demo && !missingEnv().length && (await assertChannel().then(() => true, () => false));

  return (
    <>
      <Menu />
      <main className="mx-auto w-full max-w-[920px] flex-1 px-6 pt-12 pb-24">
        <header className="mb-10">
          <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-brand">@souteacherana · YouTube</p>
          <h1 className="mt-3 font-serif text-5xl leading-[1.05] font-extrabold tracking-tight text-navy text-balance">Lives antigas</h1>
          <p className="mt-3 text-[15px] text-muted">As lives que ainda estão com a thumb automática do YouTube aparecem aqui. Ou cole o link de qualquer live do canal.</p>
        </header>
        {!ytReady && (
          <p className="mb-6 border-l-2 border-brand bg-card px-5 py-3 text-[14px] text-muted">
            {demo ? "Modo demonstração: dá para ver a tela, mas não buscar vídeos no YouTube." : "Conecte o YouTube no painel (aba Lives) para buscar os vídeos."}
          </p>
        )}
        <LivesSemThumb fontes={fontes} ytReady={ytReady} />
        <h2 className="mb-1 font-serif text-2xl font-extrabold text-navy">Pelo link</h2>
        <p className="mb-4 text-[14px] text-muted">Para qualquer outra live ou vídeo do canal (inclusive para trocar uma thumb que já existe).</p>
        <ThumbAvulsa fontes={fontes} ytReady={ytReady} />
      </main>
    </>
  );
}
