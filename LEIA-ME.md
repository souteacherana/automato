# Painel "Lives da semana": Trello ➜ YouTube

Painel web (Next.js, roda na Vercel) que lê os cards das lives no Trello e agenda as lives no YouTube.

## Como ele lê o card da expert

| No card                                                    | No YouTube                                    |
|------------------------------------------------------------|-----------------------------------------------|
| Nome `LIVE - 01/12` (ou `LIVE 01/12`)                       | Dia da live, sempre às 11h15 Campo Grande (12h15 Brasília) |
| Linha em negrito depois de `📌 Hoje, às 12h15, no YouTube:` | Título                                        |
| Texto inteiro da descrição (sem a formatação)               | Descrição                                     |
| Imagem anexada ao card (se tiver)                           | Thumbnail                                     |

Listas lidas: SEGUNDA-FEIRA, TERÇA-FEIRA, QUARTA-FEIRA e QUINTA-FEIRA do quadro.
Depois de agendar, o painel comenta o link no card (com a data, porque o card é reaproveitado toda semana)
e marca o card como concluído ✅.

**Nunca duplica:** antes de criar, confere o comentário da semana no card e se já existe live
com o mesmo título no canal (inclusive as que você agendou à mão).

## No dia a dia
A expert só cola o texto no card, como já faz. Você:
1. Abre o painel: ele importa as lives da semana do Trello.
2. Clica **Criar live** em cada uma, ou **Criar as prontas** de uma vez.
3. Thumb: clique **Gerar thumb com foto da Ana** embaixo do quadro da thumb. O painel monta a capa com o título da live
   e uma foto da Ana (dá para trocar a foto, as linhas e a linha em vermelho) e **Usar esta thumb** já a coloca na live:
   antes de criar, ela vai junto; numa live já agendada, troca no YouTube na hora.
   Se preferir uma imagem pronta, clique no próprio quadro da thumb e escolha o arquivo.
   Para uma live que já passou e não está mais na lista, use a aba **Lives antigas**: ela lista sozinha as lives
   transmitidas que ainda estão com a thumb automática do YouTube (e aceita o link de qualquer outra).

**Thumb de vídeo (sexta e domingo):** a aba **Vídeos** (menu do topo) abre a tela de montar a thumb dos vídeos:
escolha o fundo (azul, vermelho, amarelo, verde ou roxo), insira o PNG recortado da expert, digite o texto (uma linha por linha),
escolha a linha e a cor do destaque, ajuste a posição da expert e, em **Enviar para o vídeo**, cole o link do vídeo
(pode estar privado ou agendado) para mandar a thumb direto ao YouTube. Ali também dá para trocar o **título** do vídeo
no padrão `TEMA | título | Passos de Crescimento N` (o número do episódio vem sugerido; só o título muda,
descrição e tags ficam como estão). Os fundos ficam em `public/fundos/`
(gerados a partir de `YOUTUBE\Thumbs`, reduzidos para 1920×1080).

Live marcada **Precisa de ajuste** tem algo fora do padrão no card (ex.: sem a linha 📌): o painel diz o quê;
arrume no Trello e clique **Atualizar do Trello**.

---

## Configuração (uma vez só)

### 1. Google / YouTube
1. https://console.cloud.google.com ➜ crie um projeto ➜ **APIs e serviços ➜ Biblioteca** ➜ ative **YouTube Data API v3**.
2. **Tela de consentimento OAuth** ➜ Externo ➜ preencha ➜ adicione seu e-mail em *Usuários de teste* ➜ **Publicar app**
   (senão a conexão expira a cada 7 dias).
3. **Credenciais ➜ Criar ➜ ID do cliente OAuth ➜ Aplicativo da Web**. Em *URIs de redirecionamento autorizados* adicione:
   - `http://localhost:3000/api/oauth/callback`
   - `https://SEU-PROJETO.vercel.app/api/oauth/callback`
4. Copie o **Client ID** e o **Client Secret**.

### 2. Trello (logado na conta que vê o quadro "Henrique - Solicitações")
1. https://trello.com/power-ups/admin ➜ **Novo** ➜ crie um Power-Up (ex.: "Agendador"; é só para o Trello liberar a chave, não instala nada no quadro) ➜ **Chave de API** ➜ gerar.
2. Ao lado da chave, clique em **Token** ➜ **Permitir**. Copie a chave e o token.
3. Link do quadro: abra o quadro e copie a URL (`https://trello.com/b/XXXXXXXX/...`).

### 3. Vercel
1. Suba a pasta `painel` para um repositório no GitHub e importe em https://vercel.com/new
   (ou rode `npx vercel` dentro da pasta `painel`).
2. Em **Settings ➜ Environment Variables**, cadastre:

| Variável               | Valor                                                         |
|------------------------|---------------------------------------------------------------|
| `APP_PASSWORD`         | senha para entrar no painel                                   |
| `SESSION_SECRET`       | texto aleatório longo (ex.: gere com `openssl rand -hex 32`)  |
| `TRELLO_KEY`           | chave do Trello                                               |
| `TRELLO_TOKEN`         | token do Trello                                               |
| `TRELLO_BOARD`         | link do quadro                                                |
| `GOOGLE_CLIENT_ID`     | do passo 1                                                    |
| `GOOGLE_CLIENT_SECRET` | do passo 1                                                    |
| `CRON_SECRET`          | texto aleatório (só se for usar o modo automático)            |

3. Faça o deploy, entre no painel e clique **Conectar YouTube**. Escolha a conta e o **canal da Ana**.
   A tela seguinte mostra `YOUTUBE_CHANNEL_ID`, `YOUTUBE_REFRESH_TOKEN` e as chaves de transmissão:
   cadastre `YOUTUBE_CHANNEL_ID`, `YOUTUBE_REFRESH_TOKEN` e `YOUTUBE_STREAM_ID` na Vercel e faça **Redeploy**.

As lives são criadas com **latência ultrabaixa** (se o YouTube recusar com DVR, a live é criada sem DVR e o painel avisa)
e entram na playlist **Clube do Meio Dia**; ao trocar o título na aba Vídeos, o vídeo entra na playlist
**Passos de Crescimento**. As playlists são achadas pelo nome no canal.

Opcionais: `YOUTUBE_PLAYLIST_ID` (força outra playlist para as lives, no lugar de "Clube do Meio Dia"), `YOUTUBE_PRIVACY` (`public`/`unlisted`/`private`, padrão `public`),
`TRELLO_MARK_COMPLETE` (`false` para não marcar o card como concluído), `TRELLO_LISTS` (nomes das listas).

### 4. Fotos da Ana (Vercel Blob, para as thumbs)
1. Na Vercel, abra o projeto ➜ **Storage ➜ Create ➜ Blob** ➜ crie e conecte ao projeto (Production, Preview e
   Development), com **"Add a read-write token"** marcado. Faça **Redeploy**.
2. No computador onde estão as fotos, grave o `BLOB_READ_WRITE_TOKEN` em `gerador-capas/.env.local` e rode
   (uma vez, e de novo quando entrarem fotos novas no `fotos.json`):
   ```powershell
   cd gerador-capas
   npm install
   npm run enviar-fotos -- "C:\caminho\Dia 1 - Fotos Editadas" "C:\caminho\DIa 2 - Fotos Editadas"
   ```
   O script reduz cada foto (até 2400 px), envia a foto e uma miniatura e grava um índice. Fotos que já estão lá
   são puladas (`--forcar` reenvia todas e apaga as versões antigas). O token é uma senha: não compartilhe nem suba no git.

O Blob é **público**, mas nenhum endereço é adivinhável: cada arquivo ganha um sufixo aleatório, e os endereços
ficam num índice que só se acha com o token. O painel busca as fotos no servidor e só as entrega com login;
os endereços reais nunca aparecem no navegador. (Para um Blob privado de verdade, é preciso criar outro Blob
escolhendo **Private**: o tipo não muda depois de criado, e o código teria de voltar a usar `access: "private"`.)

### 5. Emails das lives (Mailchimp)
Cada live criada no painel (no clique ou no modo automático) agenda também 2 emails no Mailchimp, com o tema do card,
a thumb e o link da live: **07h15** ("🔴 LIVE HOJE 🔴 - tema - dd/mm") e **11h15** ("🔴 ESTAMOS AO VIVO 🔴 - …").
1. No Mailchimp: **Profile ➜ Extras ➜ API keys ➜ Create A Key**. Cadastre como `MAILCHIMP_API_KEY` na Vercel e faça **Redeploy**.
   A chave fica só na Vercel; o navegador nunca a vê.
2. No painel, na faixa **Emails**, clique **Escolher lista** e escolha o público (e, se quiser, um segmento ou tag).
3. Lives que já estavam agendadas mostram "Emails · 07h15 — · 11h15 —" e o botão **Agendar emails**.

Se a live for criada depois das 07h15 do dia, só o email das 11h15 é agendado (o painel avisa). Se o Mailchimp recusar,
a live continua criada e o aviso aparece na linha; **Agendar emails** tenta de novo, sem duplicar. O nome interno da
campanha ("Live 2026-12-02 · E1 · …") é o que o painel usa para saber o que já agendou: não renomeie essas campanhas.

### Modo automático (opcional)
Com `AUTO_SCHEDULE=true` e `CRON_SECRET` definidos, a Vercel roda todo dia às 06h de Campo Grande (07h Brasília, antes do email das 07h15) e agenda sozinha
as lives prontas dos próximos 7 dias (`AUTO_DAYS_AHEAD`). Cards fora do padrão ficam para você revisar no painel.

## Rodar no computador
```powershell
cd painel
npm install
npm run dev
```
Crie `painel/.env.local` com as mesmas variáveis. Com `DEMO_MODE=1` o painel mostra dados de exemplo
sem precisar de Trello/YouTube (só funciona local, nunca em produção). Para testar as thumbs sem o Blob,
`FOTOS_LOCAIS` aponta para as pastas com as fotos originais, separadas por `;` (também só local).

Testes (leitor de cards + fluxo completo com Trello/YouTube simulados): `npm test`.

> Enquanto agenda, o painel deixa por alguns segundos um comentário "[agendador-trava …] agendando esta live…"
> no card e apaga em seguida. É a trava que impede duas lives iguais se o cron e um clique rodarem juntos.
