// A raiz do repositório é o painel: fixa a raiz do gerador nesta pasta, senão o Next
// usa o package-lock de cima e tenta compilar o proxy.ts do painel (erro 500 em tudo).
export default { devIndicators: false, turbopack: { root: import.meta.dirname } };
