import { missingEnv } from "@/lib/env";
import { buildPlan } from "@/lib/planner";
import { EmailsConfig } from "./emails-config";
import { LivesBoard } from "./lives-board";
import { ThumbAvulsa } from "./thumb-avulsa";
import { Cinzel, Forum } from "next/font/google";

// Fontes da thumb (as mesmas do gerador de capas).
const cinzel = Cinzel({ subsets: ["latin", "latin-ext"], weight: ["700", "900"] });
const forum = Forum({ subsets: ["latin", "latin-ext"], weight: "400" });
const fontes = { titulo: cinzel.style.fontFamily, arroba: forum.style.fontFamily };

export const dynamic = "force-dynamic";

export default async function Home() {
  if (process.env.DEMO_MODE === "1" && process.env.NODE_ENV !== "production") {
    const { demoItems } = await import("@/lib/demo");
    return (
      <Shell channel="Ana Paula de Araújo">
        <Notice title="Modo demonstração">Dados de exemplo. Nada é enviado ao YouTube.</Notice>
        <EmailsConfig ativo config={{ listId: "demo", listName: "Teacher Ana (demo)" }} erro={null} fixo orfas={[]} />
        <LivesBoard fontes={fontes} items={demoItems()} ytReady={false} emailsAtivos />
        <ThumbAvulsa fontes={fontes} ytReady={false} />
      </Shell>
    );
  }

  const missing = missingEnv();
  if (missing.length) {
    return (
      <Shell>
        <Notice title="Falta configurar">
          Cadastre na Vercel (Settings ➜ Environment Variables): <code className="font-mono text-[13px]">{missing.join(", ")}</code>
        </Notice>
      </Shell>
    );
  }

  let plan: Awaited<ReturnType<typeof buildPlan>> | null = null;
  let error: string | null = null;
  try {
    plan = await buildPlan();
  } catch (e) {
    error = (e as Error).message;
  }

  return (
    <Shell channel={plan?.channel ?? null}>
      {error && <Notice title="Não consegui ler o Trello">{error}</Notice>}
      {plan?.ytError && (
        <Notice title="Conecte o YouTube">
          {plan.ytError}{" "}
          <a href="/api/oauth/start" className="font-semibold text-navy underline underline-offset-4">
            Conectar canal
          </a>
        </Notice>
      )}
      {plan && (
        <EmailsConfig
          ativo={plan.mailchimp.ativo}
          config={plan.mailchimp.config}
          erro={plan.mailchimp.erro}
          fixo={!!process.env.MAILCHIMP_LIST_ID}
          orfas={plan.mailchimp.orfas}
        />
      )}
      {plan && (
        // key: se um card mudar no Trello (data/título), o painel recomeça com os dados novos.
        // O status fica fora: criar uma live não pode apagar as thumbs prontas das outras.
        <LivesBoard
          key={plan.items.map((i) => `${i.cardId}|${i.dateKey}|${i.title}`).join(";")}
          items={plan.items}
          ytReady={!plan.ytError}
          fontes={fontes}
          emailsAtivos={plan.mailchimp.ativo && !!plan.mailchimp.config}
        />
      )}
      {plan && <ThumbAvulsa fontes={fontes} ytReady={!plan.ytError} />}
    </Shell>
  );
}

function Shell({ children, channel }: { children: React.ReactNode; channel?: string | null }) {
  return (
    <main className="mx-auto w-full max-w-[920px] flex-1 px-6 pt-14 pb-24">
      <header className="mb-12 flex flex-wrap items-end justify-between gap-6">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-brand">@souteacherana · YouTube</p>
          <h1 className="mt-3 font-serif text-5xl leading-[1.05] font-extrabold tracking-tight text-navy text-balance">Lives da semana</h1>
          <p className="mt-3 text-[15px] text-muted">Importadas do Trello. Segunda a quinta, às 11h15.</p>
        </div>
        <div className="flex flex-col items-start gap-3 md:items-end">
          <a href="/videos" className="rounded-full border border-navy/30 px-4 py-2 text-[13px] font-semibold text-navy transition hover:border-navy">
            Thumb de vídeo →
          </a>
        {channel && (
          <p className="text-[13px] leading-relaxed text-muted md:text-right">
            Canal
            <br />
            <span className="font-semibold text-navy">{channel}</span>
          </p>
        )}
        </div>
      </header>
      {children}
    </main>
  );
}

function Notice({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mb-8 border-l-2 border-brand bg-card px-5 py-4 text-[14px]">
      <p className="font-semibold text-navy">{title}</p>
      <div className="mt-1 text-muted">{children}</div>
    </div>
  );
}
