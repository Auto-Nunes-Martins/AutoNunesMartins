# Design e interação do CRM

**Referência aprovada pelo proprietário · [Registar venda](../apps/crm/src/routes/%28app%29/viaturas/%5Bid%5D/vender/+page.svelte)**

Uma pessoa a trabalhar no stand deve reconhecer a viatura ou o cliente, perceber o que falta fazer e ver o efeito de cada ação sem perder o ponto de leitura. É este o critério para desenhar uma página, uma tabela ou um controlo novo.

Este guia orienta o CRM, incluindo as ferramentas internas de gestão do site. O [site público](site-visual-identity.md) tem identidade própria. O [guia dos protótipos](../design-system.md) fica como arquivo. Em caso de divergência visual, segue a orientação mais recente do proprietário e os padrões aprovados aqui. A página de venda é uma referência viva. Os seus pormenores de negócio pertencem à venda.

## Antes de desenhar

1. **Qual é a decisão principal?** Dá prioridade ao dado que permite tomá-la. Na venda, o saldo merece destaque quando há valores para o calcular. «Por apurar» tem o peso de uma indicação.
2. **O que precisa de ficar no mesmo sítio?** Identifica o ponto que o utilizador está a seguir, como o nome do comprador, a linha que está a editar ou o botão sob o ponteiro.
3. **Onde se vê a consequência?** Liga a ação à resposta local e aos valores que dela dependem. Ao escrever um montante, o campo, a barra, o aviso e o resumo devem contar a mesma história.
4. **Como se volta atrás?** Desenha também cancelar, corrigir, mudar de ideias a meio de uma animação e recuperar de uma falha. Decide onde ficam o foco, a seleção e o scroll.

Procura no código uma interação com o mesmo propósito. Um painel de filtros pode aprender com o menu de documentos a reservar espaço, mesmo que tenha outra forma. Reutiliza o componente quando a função e o comportamento coincidirem. Quando só o princípio for comum, desenha a solução adequada à tarefa.

## Hierarquia visual

| Decisão | Aplicação no CRM |
| --- | --- |
| Identificar antes de preencher | Título curto, objeto do trabalho logo a seguir e identificador fácil de localizar. Na venda, a fotografia, a marca, o modelo e a matrícula confirmam rapidamente a viatura. |
| Separar por importância | Agrupa campos relacionados por proximidade. Usa subtítulo e espaço para mudar de assunto dentro de uma secção. Reserva um painel próprio para uma unidade de trabalho com identidade ou ações próprias. |
| Dar profundidade com discrição | Base escura, painéis grafite, campos ligeiramente mais fundos e contornos finos. Usa luz subtil quando ajuda a distinguir estados, como no cabeçalho de Particular e Comerciante. Evita acumular moldura, sombra, gradiente e etiqueta para o mesmo fim. |
| Distinguir escolha de ação | Seleção persistente em grafite com texto claro e contorno subtil. O vermelho vivo dá prioridade à ação principal. Usa a cor de marca pontualmente, como no modelo da viatura. Um aviso, uma seleção ou um erro têm também texto ou forma reconhecível. |
| Mostrar o que interessa agora | Notas que podem impedir a venda ficam visíveis antes do preenchimento. Limites de ficheiros cabem numa ajuda junto de «Anexar ficheiros». O resumo mostra consequências, os controlos de edição vivem junto dos dados. |
| Deixar o conteúdo respirar | Alinha cabeçalhos equivalentes, campos e valores. Uma ação adicional ou uma etiqueta mais comprida deve caber sem deslocar a linha vizinha. Em regiões densas, prefere uma superfície contínua e separadores discretos a um cartão por elemento. |

### Identidade da viatura

Ao modernizar uma ficha, compara também o cabeçalho com **Registar venda**, mesmo quando a composição se mantém. Confirma as cores efetivas nos dois temas, os contornos e o estado dos botões com dados reais ou de demonstração.

| Onde | Decisão |
| --- | --- |
| Marca e modelo em destaque | Usa `--color-text` para a marca e `--color-red-soft` para o modelo, como em «Registar venda». Reserva `--color-red` para a ação principal. Confere o resultado mesmo quando o título vem de um componente genérico. |
| Matrícula | Reutiliza [VehiclePlate](../apps/crm/src/lib/components/vehicle/VehiclePlate.svelte) em todos os tamanhos. A ficha usa o tamanho normal e a venda usa `large`. O contorno, a faixa e o fundo pertencem ao componente. |
| Publicação | Usa [VehiclePublicationSummary](../apps/crm/src/lib/components/vehicle/VehiclePublicationSummary.svelte) para os canais confirmados. Uma moldura fina agrupa os ícones, com separador antes de «Destacar». «Ver ficha» só aparece com ligação pública válida. Nos destinos, separa as alterações pendentes com «A publicar» e «A retirar», mantendo os sinais de mais e menos em ecrãs pequenos. Testa vários canais em simultâneo. |
| Fotografias | Na [galeria](../apps/crm/src/lib/components/vehicle/PhotoGallery.svelte), a própria foto abre a ampliação. Usa cursor de mão e setas com haste. As setas e o botão de fechar partilham um fundo circular translúcido. Confirma o contraste sobre fotografias claras e escuras. Mantém os controlos da faixa de miniaturas distintos. |
| Pendências | Dá visibilidade ao que exige atenção com título, contagem e nomes legíveis. Uma situação regularizada ocupa menos espaço. Na área de eliminação, mantém título e ícone no tom da descrição e reforça a hierarquia pelo peso do título. |

### Medidas de partida

Consulta primeiro o [tema](../apps/crm/src/app.css), os [campos](../apps/crm/src/lib/styles/formLayout.css) e os [seletores](../apps/crm/src/lib/styles/select.css). Usa as variáveis existentes, incluindo as variantes do tema claro. Os valores seguintes descrevem a página de referência e permitem comparar proporções.

| Elemento | Referência |
| --- | --- |
| Superfícies | `--color-bg-0`, `--color-bg-1`, `--color-bg-2` e `--color-border`. Para controlos, usa `--color-control` com a base escura como alternativa. |
| Tipografia | Barlow para o [título da página](../apps/crm/src/lib/components/brand/PageTitle.svelte) e valores em destaque. Inter para leitura e controlos. Na venda, títulos de painel de 17 px, subtítulos de 14 px e legendas de campo de 13 px. Mantém a escrita natural em português de Portugal. |
| Ritmo | 8 px da legenda ao campo, 14–20 px de margem interior nos painéis e 20–24 px de espaço vertical nos grupos de detalhes. A passagem da retoma para os recebimentos tem 24 px. Usa diferenças de espaço para explicar relações. |
| Controlos | Campos de uma linha com 44 px de altura de referência, raio de 7 px e texto de 14 px, ou 16 px em dispositivos de toque com ponteiro impreciso. Dimensiona pela largura disponível no componente, inclusive dentro de diálogos. |
| Valores | Alinha montantes à direita, usa algarismos tabulares e os [formatos do CRM](../apps/crm/src/lib/utils/format.ts). Distingue zero, valor desconhecido, estimativa, erro e valor confirmado. Reserva largura para sinal, casas decimais e moeda. |

## Como deve reagir

**O primeiro sinal é imediato.** A animação explica a mudança enquanto esta acontece. A lógica da operação, a validação e a possibilidade de corrigir acompanham a ação, mesmo durante o movimento.

| Interação | O que preservar e o que mover | Referência no código |
| --- | --- | --- |
| Escolher uma pessoa | Mantém o nome e a identidade visual reconhecíveis quando a linha passa a ficha. Ao reabrir, recupera o contexto da pesquisa. | [Cliente e resumo da venda](../apps/crm/src/routes/%28app%29/viaturas/%5Bid%5D/vender/+page.svelte) |
| Trocar entre opções | Desloca o indicador entre posições fixas. A etiqueta e o tom do cabeçalho acompanham a escolha. Evita que o nome ou o NIF saltem. | `.sale-choice` e `.sheet-header` na página de venda |
| Abrir, fechar ou trocar conteúdo | Revela na direção de leitura. Move o conteúdo vizinho com a altura real do painel. Ao trocar entre Anexos e Imprimir, parte da altura atual, sem fechar tudo a meio ou tapar o resumo. | [Documentos](../apps/crm/src/lib/components/vehicle/SaleDocuments.svelte) e [transição durante o scroll](../apps/crm/src/lib/components/sale/saleDocumentDock.ts) |
| Editar um valor | Atualiza os totais enquanto se escreve. Se os algarismos mudarem depressa, converge para o último valor sem enfileirar animações. Preserva o cursor, os cêntimos e a possibilidade de apagar. | [Montantes](../apps/crm/src/lib/components/sale/SaleSummaryAmount.svelte), [campo numérico](../apps/crm/src/lib/components/common/NumericInput.svelte) e [recebimentos](../apps/crm/src/lib/components/sale/SaleOpeningReceipts.svelte) |
| Consultar uma ajuda | Faz coincidir a zona que reage com a zona clicável. O «i» recebe destaque circular. A ajuda abre por ponteiro, foco e toque. O espaço vazio junto a um seletor não o abre. | [Ajuda contextual](../apps/crm/src/lib/components/common/InfoTip.svelte) e [origem do negócio](../apps/crm/src/lib/components/sale/SaleOpportunityPicker.svelte) |
| Confirmar ou cancelar | O diálogo mantém o conteúdo até ao fim da saída. Ao cancelar, preserva dados e devolve o foco ao ponto de partida. Em ações com perda de dados, explicita a consequência no botão. | [Diálogo](../apps/crm/src/lib/components/common/ConfirmDialog.svelte) e [proteção de alterações](../apps/crm/src/lib/components/common/UnsavedChangesGuard.svelte) |
| Corrigir um erro | Valida o âmbito da ação. Adicionar um recebimento incompleto não deve acusar a falta de confirmação das notas. A mensagem identifica a correção e não desloca o controlo. | [Validação](../apps/crm/src/lib/forms/formFeedback.ts) e [notas da viatura](../apps/crm/src/lib/components/sale/SaleVehicleNotes.svelte) |

### Ritmo do movimento

Em cada criação ou revisão, verifica o ciclo completo dos controlos, incluindo os que já existiam. Observa o aparecimento, a aproximação do ponteiro, o foco, a pressão, a resposta da ação e a saída. Testa também cliques sucessivos e a inversão a meio. O alvo deve estar disponível desde o início, com posição estável e resposta imediata. Ajusta a dimensão do desenho dentro da área de toque e o contraste sobre fundos claros, escuros e fotografias. Reserva o movimento para orientar o olhar ou confirmar o gesto.

Usa o ritmo do elemento mais próximo. Para uma interação nova, começa por `--ease-brand` e ajusta à distância e à tarefa. Estes tempos podem decorrer em paralelo.

- **140–200 ms** para realce local, cor e resposta ao ponteiro.
- **240 ms** para revelar e recolher o editor de recebimentos. O scroll acompanha a expansão só até tornar as ações acessíveis e cede ao utilizador se este começar a deslocar a página.
- **320 ms** para o indicador de escolha. O texto muda logo de estado e a superfície acompanha-o.
- **Até 340 ms a entrar e 250 ms a sair** nos diálogos da venda. O fundo e o conteúdo começam juntos. Evita escalas que desfocam letras.

Se a pessoa inverter a ação a meio, retoma da posição visível. Se o movimento seguir o scroll, liga-o ao progresso real. Com movimento reduzido, apresenta diretamente o estado final, mantendo o mesmo significado, foco e acesso às ações.

## Criar algo diferente

O pedido **«faz como achares melhor»** dá liberdade para escolher a composição. Mantém a legibilidade, a precisão dos dados, a relação entre gesto e resposta e a facilidade de recuperação. Se o pedido for **«surpreende-me»**, experimenta uma forma melhor de realizar a tarefa. Pode ser uma comparação direta, uma edição no próprio lugar ou uma vista que muda de escala sem perder a seleção. Avalia se a ideia poupa procura, reduz erros ou torna uma consequência mais clara. Se só acrescentar decoração ou espera, simplifica.

Quando o proprietário pedir expressamente outra direção visual, explora essa direção dentro do âmbito pedido. Uma experiência local só passa a ser orientação geral depois de adotada. Estes dois exemplos são hipóteses de desenho para tarefas futuras.

### Exemplo 1 · Tabela de valores por receber

**Pergunta do utilizador** — De quem falta receber e quanto?

Começa por uma tabela com cliente e viatura juntos, vencimento, estado e saldo à direita. Mostra o total filtrado junto da contagem. Reserva o espaço da seta antes de ordenar e mantém os montantes alinhados quando um valor passa de três para quatro algarismos. Consulta [estilos de lista](../apps/crm/src/lib/styles/recordList.css) e [ordenação acessível](../apps/crm/src/lib/components/common/SortHeading.svelte).

Ao abrir os movimentos, mantém a linha visível e revela o detalhe por baixo. Um clique numa ação da linha executa apenas essa ação. Se o registo deixar de cumprir o filtro após uma alteração, confirma o resultado junto da linha antes de a retirar e encaminha o foco para a linha seguinte ou para o estado vazio. No telemóvel, preserva a relação cliente–saldo na primeira linha e põe os dados secundários abaixo.

**Prova** — Ordena duas vezes, abre o terceiro registo e muda o filtro. O detalhe acompanha o identificador do registo, nunca a posição que ocupava. Distingue «Não há valores por receber» de «Nenhum resultado com estes filtros» e permite limpar os filtros no segundo caso.

### Exemplo 2 · Agenda visual de entregas

**Pergunta do utilizador** — Posso mudar esta entrega para sexta-feira sem criar um conflito?

Uma grelha semanal pode ser mais útil do que um formulário. Mantém hora e matrícula visíveis durante a deslocação. Ao escolher outro horário, mostra a posição proposta e conserva a origem até haver confirmação. Identifica um conflito no destino com a hora e o motivo. Dá uma alternativa ao arrasto através de «Mudar horário», utilizável por toque e teclado.

Se a gravação falhar, repõe a posição confirmada e conserva a proposta para nova tentativa. No telemóvel, muda para uma agenda diária com o mesmo dia e a mesma entrega em foco. A continuidade aprendida na seleção de cliente aplica-se aqui a uma tarefa completamente diferente.

**Prova** — Tenta agendar num horário ocupado, cancela a meio e simula uma falha de rede. Deve ser sempre possível dizer qual é a hora guardada e qual é a proposta.

## Revisão antes de entregar

Escolhe os cenários relevantes para a alteração. Usa dados fictícios ou testes isolados. Uma imagem estática serve para avaliar a composição. Para avaliar o comportamento, percorre a interação.

| Verificação | Critério de aceitação |
| --- | --- |
| Primeira leitura | É claro o que está a ser alterado, o que falta e qual é a ação seguinte. Um estado vazio, um aviso ou um valor provisório têm o peso adequado. |
| Dados difíceis | Experimenta nomes compridos, ausência de foto, zero, cêntimos, montantes com muitos dígitos e texto que ocupa várias linhas. Nenhum dado indispensável fica cortado sem forma de o consultar. |
| Mudança de estado | Observa início, meio e fim. Abre, fecha, inverte rapidamente e repete com o ponteiro já sobre o controlo. Não há texto duplicado, números misturados, saltos de altura nem zonas invisíveis clicáveis. |
| Operações e falhas | Verifica carregamento, vazio, sucesso, rejeição, correção e repetição. Preserva a edição útil, distingue rascunho de gravação e impede submissões duplicadas. Uma resposta antiga não substitui a escolha mais recente. |
| Acesso | Testa rato, teclado, toque e movimento reduzido conforme a interação. Confirma foco visível, nome e estado acessíveis, ordem de leitura, contraste nos temas suportados e saída previsível de menus e diálogos. |
| Espaço disponível | Verifica computador, telemóvel estreito e o ponto em que as colunas mudam. Com pouco espaço vertical, testa o último campo, o teclado virtual quando aplicável, os elementos fixos e o botão flutuante de tarefas. |

### Testes de referência

Para observar como o projeto mede transições e comportamento, consulta os [testes do formulário](../apps/crm/test/sale-document-warning.browser.mjs) e os [testes no CRM completo](../apps/crm/test/crm-mobile-shell.browser.mjs). Esta seleção usa dados de demonstração e cobre recebimentos, teclado, movimento reduzido, troca de menus, diálogo de cliente e área de clique.

Executa este comando em `apps/crm`, com as dependências e o navegador de testes instalados.

```sh
node --test --test-name-pattern="new receipt expands|buyer type slider|compact sale documents switch|sale origin opens|opening receipts show|new customer dialog" test/sale-document-warning.browser.mjs
```

Para componentes novos, testa a propriedade que realmente interessa. Por exemplo, mede a posição do nome durante a abertura do detalhe e verifica se o foco volta ao controlo certo. Estes seis testes da venda servem de exemplo. Uma funcionalidade nova precisa de verificação própria.

Na entrega, indica o que mudou, o que ficou deliberadamente igual, o que foi verificado e o que ficou por confirmar. Quando uma solução for adotada como referência, regista aqui a decisão, o motivo e uma ligação à implementação ou ao teste que a demonstra.
