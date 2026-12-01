# AUTOMATO

Gerador de capas (thumbnails 1280x720) para o YouTube, em Next.js e React.
Digite o título: o app quebra o texto, escolhe a foto, enquadra e monta a capa.

## Abrir
Dê dois cliques em `Abrir AUTOMATO.bat` e use http://localhost:3210.
Para fechar, feche a janela preta.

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
Precisam de tags para entrar na escolha automática. Coloque em `fotos/` e peça ao Claude para marcar.
`fotos-conferir/` tem as fotos duvidosas, que o app não usa.

## IA paga (opcional)
Sem chave nada é cobrado. Com `.env.local` (veja `.env.example`), o app passa a usar a API da Anthropic,
que é cobrada. Deixe sem chave para o uso gratuito.

## Testes
`npm run testar`
