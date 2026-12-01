import type { Metadata } from "next";

export const metadata: Metadata = { title: "Política de Privacidade · automato" };

const CONTATO = "henryccost@gmail.com";

export default function Privacidade() {
  return (
    <main className="mx-auto w-full max-w-[680px] flex-1 px-6 pt-14 pb-24 text-[15px] leading-relaxed text-pretty">
      <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-brand">automato · hekz.dev</p>
      <h1 className="mt-3 font-serif text-4xl font-extrabold tracking-tight text-navy">Política de Privacidade</h1>
      <p className="mt-2 text-[13px] text-muted">Atualizada em 1º de dezembro de 2026</p>

      <Section title="O que é este app">
        O <b>automato</b> é uma ferramenta interna, de uso exclusivo da equipe do canal @souteacherana, que lê os cards das
        lives em um quadro do Trello e cria/agenda as transmissões ao vivo correspondentes no YouTube. Não é um serviço
        aberto ao público.
      </Section>

      <Section title="Dados do Google/YouTube que acessamos">
        Com a sua autorização (escopo <code>youtube</code>), o app acessa somente o canal autorizado para: identificar o canal,
        listar as chaves de transmissão, criar e agendar transmissões ao vivo, definir título, descrição, categoria,
        thumbnail e playlist dessas transmissões. Não lemos comentários, inscritos, mensagens, dados de faturamento nem
        qualquer outro dado da conta.
      </Section>

      <Section title="Como os dados são usados e guardados">
        Os dados são usados apenas para agendar as lives do próprio canal. O token de acesso fica guardado como variável
        de ambiente protegida no servidor (Vercel) e não é exibido no painel. Não vendemos, compartilhamos nem
        transferimos dados do Google para terceiros, e não os usamos para publicidade ou treinamento de modelos.
        O uso de dados obtidos das APIs do Google segue a{" "}
        <a className="underline" href="https://developers.google.com/terms/api-services-user-data-policy" target="_blank" rel="noopener">
          Política de Dados do Usuário dos Serviços de API do Google
        </a>
        , incluindo os requisitos de Uso Limitado.
      </Section>

      <Section title="Trello">
        O app lê o nome, a descrição e os anexos de imagem dos cards das listas de lives, comenta o link da live no card e
        pode marcá-lo como concluído. Nenhum outro dado do Trello é usado.
      </Section>

      <Section title="Como revogar o acesso">
        A qualquer momento em{" "}
        <a className="underline" href="https://myaccount.google.com/permissions" target="_blank" rel="noopener">
          myaccount.google.com/permissions
        </a>{" "}
        (Google) e nas configurações de aplicativos da sua conta do Trello. Ao revogar, o app deixa de funcionar e nenhum
        dado é mantido além do token, que deixa de ser válido.
      </Section>

      <Section title="Contato">
        Dúvidas sobre esta política: <a className="underline" href={`mailto:${CONTATO}`}>{CONTATO}</a>.
      </Section>
    </main>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-8">
      <h2 className="font-semibold text-navy">{title}</h2>
      <p className="mt-2 text-foreground/90">{children}</p>
    </section>
  );
}
