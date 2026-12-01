# AUTOMATO

Gerador de capas (thumbnails 1280x720) para o YouTube, em Next.js e React.
Digite o título: o app quebra o texto, escolhe a foto, enquadra e monta a capa.

## Abrir
Precisa do Node.js 22.18 ou mais novo (https://nodejs.org).
Dê dois cliques em `Abrir AUTOMATO.bat` (na primeira vez ele instala as dependências) e use http://localhost:3210.
Para fechar, feche a janela preta.

## Fotos da Ana
O jeito principal de gerar thumbs agora é o **painel** (botão "Gerar thumb com foto da Ana" em cada live), que lê as
fotos do Vercel Blob (por trás do login do painel). Para enviar as fotos ao Blob, veja "Fotos da Ana" no `LEIA-ME.md` da raiz
(`npm run enviar-fotos`). Este app local continua funcionando com as fotos na pasta `fotos/`.

As fotos **não ficam no git** (só as tags, em `fotos/fotos.json`): num clone novo a biblioteca começa vazia.
Copie para `fotos/` os arquivos listados em `fotos/fotos.json` (os mesmos nomes, ex.: `DSC00005.jpg`),
a partir da pasta de fotos da Ana no Drive. Fotos fora da lista aparecem na galeria, mas sem tags.

## Como a foto é escolhida
Pelas tags em `fotos/fotos.json`, sem IA e sem custo:
- `tons` (o primeiro é o principal): `alerta`, `positivo`, `explicativo`;
- `gesto` combina com palavras do título; fotos com `placa` só entram em temas de premiação;
- `nota` (1 a 3) é a qualidade para capa;
- `grupo` marca fotos quase iguais;
- fotos das últimas capas **baixadas** perdem pontos, para não repetir.

`focoX`, `focoY` e `rostoAltura` (de 0 a 1) definem o enquadramento.
O app não analisa o conteúdo das imagens: ele usa só as tags.

## Fotos novas
Precisam de tags para entrar na escolha automática. Envie pelo botão "Adicionar fotos" (ou coloque em `fotos/`) e peça ao Claude para marcar.
Só entram JPG, PNG ou WEBP de verdade: foto do iPhone em HEIC precisa ser convertida para JPG antes.
`fotos-conferir/` tem as fotos duvidosas, que o app não usa.

## IA paga (opcional)
Sem chave nada é cobrado. Com `.env.local` (veja `.env.example`), o app passa a usar a API da Anthropic,
que é cobrada. Deixe sem chave para o uso gratuito.

## Testes
`npm run testar`
