# Identidade visual — Auto Nunes Martins

## Composição da página

Começar pelo telemóvel. Ao criar ou alterar uma secção, ver a página completa no telemóvel e no computador.
Verificar a hierarquia, as proporções, os alinhamentos com a grelha, o enquadramento das fotografias e
o ritmo visual na passagem entre secções. Se a informação competir com o conteúdo à volta, rever também
a sua posição na página. Ao afinar o desktop, preservar a composição já aprovada para mobile.

## Estabilidade visual e carregamento

Tratar a estabilidade do layout como requisito de cada alteração, não apenas do estado final.
Reservar a mesma geometria antes e depois da hidratação: alturas de cenas, espaços da navegação,
proporções de imagens e posição inicial de elementos animados. Animações devem preferir
transform e opacity; o foco dos campos reforça a borda para dentro, sem alterar dimensões.

Verificar homepage, catálogo e ficha em desktop e mobile: entrada direta, refresh no topo,
refresh com scroll restaurado, fontes/imagens a carregar, filtros, formulário e navegação.
Não declarar CLS ou SEO aprovados apenas com svelte-check: medir num build de produção.

O site pré-carrega os pesos principais da ANM Inter. Com `font-display: swap`, o navegador mostra
o texto enquanto carrega a Inter e substitui a fonte provisória assim que a Inter estiver disponível.
Usar `var(--site-font)` para manter o ajuste de largura, ascendente e descendente por peso. Ao rever
a tipografia, comparar quebras de linha e posição dos controlos antes e depois da troca.

O DiscoverVehicles usa altura automática e linhas de grelha uniformes, sem ResizeObserver. O cabeçalho
reserva espaço antes da hidratação. As fotos da ficha já reservam proporção 4/3.
Pendente: medição de CLS em produção e testes de refresh com scroll restaurado nas diferentes
dimensões de ecrã. Não confundir regras antigas de cenas já removidas com problemas ativos.
Manter noindex nas páginas demonstrativas até à revisão de conteúdo e publicação real.

## Transições de cor nos controlos

Quando a cor ajuda a identificar uma ação, preferir uma passagem gradual entre o estado normal
e o realce, nos dois sentidos. No fundo das setas das viaturas, a referência é
`420ms cubic-bezier(.22,.1,.25,1)`. Para ícones pequenos, como as setas dos serviços, preferir uma
resposta de cor quase imediata, mantendo o movimento suave. O botão «Planear a visita» mantém os 220ms.
Escolher os elementos em que o detalhe acrescenta clareza.
Manter o foco de teclado visível e testar saídas e reentradas rápidas, bem como a redução de movimento.

## Brilho das linhas vermelhas

O brilho das linhas é uma assinatura visual do site: núcleo vermelho definido,
halo curto rosado e duas camadas difusas vermelhas. Não equivale à iluminação
ambiente do canto nem a uma sombra vermelha genérica em cartões.

Fonte reutilizável: `--site-line-glow`, definido em
`apps/website/src/lib/features/layout/siteSpacing.css`, no âmbito `.design.site`.

```css
color: var(--red); /* #e30613 */
opacity: 0.95;
filter: var(--site-line-glow);

/* Composição exata do token */
filter:
  drop-shadow(0 0 2.5px rgb(255 51 76 / 90%))
  drop-shadow(0 0 5px #e3061366)
  drop-shadow(0 0 12px #e3061399)
  drop-shadow(0 0 26px #e3061359);
```

As linhas do hero usam traço de 2.5 e extremidades arredondadas. O acordeão
usa traço de 1.75 no estado expandido. Preservar a espessura própria de cada
ícone: partilhar o brilho não significa engrossar todos os traços.

Referências: `Perspective.svelte` e
`Accordion.svelte`. Ao aplicar o «glow das nossas linhas», usar este token
e estas referências, sem inventar outra cor ou intensidade.

No cartão `DiscoverVehicles`, a seta é vermelha e diagonal em repouso;
no hover/foco aponta à direita e recebe este brilho. O contorno do cartão
mantém-se neutro. O efeito não altera a área clicável nem a legibilidade.
Movimento deve respeitar `prefers-reduced-motion`; o estado visual pode
continuar presente sem animação.
