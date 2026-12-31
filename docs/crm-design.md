# Design e interação do CRM

A [direção de design](../design-system.md) orienta a identidade visual de todo o CRM, incluindo as ferramentas internas de gestão do site. Este guia complementa-a com critérios de interação, usabilidade, acessibilidade e verificação. O [site público](site-visual-identity.md) tem identidade própria.

Uma pessoa a trabalhar no stand deve reconhecer a viatura ou o cliente, perceber o que falta fazer e ver o efeito de cada ação sem perder o ponto de leitura. As páginas V2, incluindo [Registar venda](../apps/crm/src/routes/%28app%29/viaturas/%5Bid%5D/vender/+page.svelte) e o [dashboard](../apps/crm/src/routes/%28app%29/dashboard/+page.svelte), ilustram soluções em evolução. A linguagem visual desenvolve-se nas páginas reais com o feedback do proprietário. Cada exemplo mantém as regras de negócio do respetivo fluxo.

Nos [cabeçalhos de lista](../apps/crm/src/lib/components/common/ListHeading.svelte) e em Oportunidades, usamos o [título partilhado](../apps/crm/src/lib/components/common/ListTitle.svelte) com `letter-spacing: -0.02em` para facilitar a leitura em Barlow 800.

## Antes de desenhar

1. **Qual é a decisão principal?** Dá prioridade ao dado que permite tomá-la. Na venda, o saldo merece destaque quando há valores para o calcular. «Por apurar» tem o peso de uma indicação.
2. **O que precisa de ficar no mesmo sítio?** Identifica o ponto que o utilizador está a seguir, como o nome do comprador, a linha que está a editar ou o botão sob o ponteiro.
3. **Onde se vê a consequência?** Liga a ação à resposta local e aos valores que dela dependem. Ao escrever um montante, o campo, a barra, o aviso e o resumo devem contar a mesma história.
4. **Como se volta atrás?** Desenha também cancelar, corrigir, mudar de ideias a meio de uma animação e recuperar de uma falha. Decide onde ficam o foco, a seleção e o scroll.

Consulta o [tema](../apps/crm/src/app.css), os [campos](../apps/crm/src/lib/styles/formLayout.css), os [seletores](../apps/crm/src/lib/styles/select.css) e as interações relevantes para compreender o comportamento atual. Reutiliza ou adapta componentes conforme a tarefa e avalia o impacto nas restantes páginas.

## Leitura e prevenção de erros

- Identifica o registo antes de pedir dados. Na venda, a fotografia, a marca, o modelo e a [matrícula](../apps/crm/src/lib/components/vehicle/VehiclePlate.svelte) ajudam a confirmar a viatura. Verifica a identificação também quando falta a fotografia.
- Torna claras as relações entre campos, ajudas e consequências. Na venda, as notas que podem impedir a operação devem ser conhecidas antes do preenchimento. Os limites de ficheiros devem estar disponíveis ao anexar.
- Distingue a ação principal, uma escolha persistente, um aviso e um erro sem depender apenas da cor. Confirma a legibilidade e os estados dos controlos nos dois temas.
- Usa português de Portugal e os [formatos do CRM](../apps/crm/src/lib/utils/format.ts). Distingue zero, valor desconhecido, estimativa, erro e valor confirmado. Garante espaço para sinal, casas decimais e moeda. Verifica a estabilidade dos valores ao mudar o número de algarismos.
- Dimensiona os controlos pelo espaço disponível, incluindo em diálogos. Testa etiquetas longas, ações adicionais e alvos de toque sem deslocações inesperadas.

### Exemplos de verificação na ficha da viatura

- Em [publicação](../apps/crm/src/lib/components/vehicle/VehiclePublicationSummary.svelte), distingue canais confirmados, «A publicar» e «A retirar». Confirma os sinais de mais e menos em ecrãs pequenos, vários canais em simultâneo e o acesso a «Destacar». «Ver ficha» só aparece com ligação pública válida.
- Na [galeria](../apps/crm/src/lib/components/vehicle/PhotoGallery.svelte), confirma que a fotografia abre a ampliação. Verifica se é fácil distinguir os controlos das miniaturas, da navegação e do fecho sobre fotografias claras e escuras.
- Nas pendências, verifica se é possível identificar a situação, a contagem e os nomes, distinguir o que já foi regularizado e compreender as consequências de eliminar a viatura.

## Como deve reagir

**O primeiro sinal é imediato.** A animação explica a mudança enquanto esta acontece. A lógica da operação, a validação e a possibilidade de corrigir acompanham a ação, mesmo durante o movimento.

| Interação | O que preservar e o que mover | Referência no código |
| --- | --- | --- |
| Escolher uma pessoa | Mantém o nome e a identidade visual reconhecíveis quando a linha passa a ficha. Ao reabrir, recupera o contexto da pesquisa. | [Cliente e resumo da venda](../apps/crm/src/routes/%28app%29/viaturas/%5Bid%5D/vender/+page.svelte) |
| Trocar entre opções | Indica imediatamente a opção ativa e atualiza os dados associados. Evita que o nome ou o NIF saltem. | `.sale-choice` e `.sheet-header` na página de venda |
| Abrir, fechar ou trocar conteúdo | Revela na direção de leitura. Move o conteúdo vizinho com a altura real do painel. Ao trocar entre Anexos e Imprimir, parte da altura atual, sem fechar tudo a meio ou tapar o resumo. | [Documentos](../apps/crm/src/lib/components/vehicle/SaleDocuments.svelte) e [transição durante o scroll](../apps/crm/src/lib/components/sale/saleDocumentDock.ts) |
| Editar um valor | Atualiza os totais enquanto se escreve. Se os algarismos mudarem depressa, converge para o último valor sem enfileirar animações. Preserva o cursor, os cêntimos e a possibilidade de apagar. | [Montantes](../apps/crm/src/lib/components/sale/SaleSummaryAmount.svelte), [campo numérico](../apps/crm/src/lib/components/common/NumericInput.svelte) e [recebimentos](../apps/crm/src/lib/components/sale/SaleOpeningReceipts.svelte) |
| Consultar uma ajuda | Faz coincidir a zona que reage com a zona clicável. A ajuda abre por ponteiro, foco e toque. O espaço vazio junto a um seletor não o abre. | [Ajuda contextual](../apps/crm/src/lib/components/common/InfoTip.svelte) e [origem do negócio](../apps/crm/src/lib/components/sale/SaleOpportunityPicker.svelte) |
| Confirmar ou cancelar | O diálogo mantém o conteúdo até ao fim da saída. Ao cancelar, preserva dados e devolve o foco ao ponto de partida. Em ações com perda de dados, explicita a consequência no botão. | [Diálogo](../apps/crm/src/lib/components/common/ConfirmDialog.svelte) e [proteção de alterações](../apps/crm/src/lib/components/common/UnsavedChangesGuard.svelte) |
| Corrigir um erro | Valida o âmbito da ação. Adicionar um recebimento incompleto não deve acusar a falta de confirmação das notas. A mensagem identifica a correção e não desloca o controlo. | [Validação](../apps/crm/src/lib/forms/formFeedback.ts) e [notas da viatura](../apps/crm/src/lib/components/sale/SaleVehicleNotes.svelte) |

### Ritmo do movimento

Em cada criação ou revisão, verifica o ciclo completo dos controlos, incluindo os que já existiam. Observa o aparecimento, a aproximação do ponteiro, o foco, a pressão, a resposta da ação e a saída. Testa também cliques sucessivos e a inversão a meio. O alvo deve estar disponível desde o início, com posição estável e resposta imediata. Ajusta a dimensão do desenho dentro da área de toque e o contraste sobre fundos claros, escuros e fotografias. Reserva o movimento para orientar o olhar ou confirmar o gesto.

Adapta o ritmo à tarefa e à distância percorrida. Ao abrir o editor de recebimentos, por exemplo, o scroll acompanha a expansão só até tornar as ações acessíveis e cede ao utilizador se este começar a deslocar a página. Nos diálogos, verifica a continuidade entre o fundo e o conteúdo e a nitidez do texto durante o movimento.

Se a pessoa inverter a ação a meio, retoma da posição visível. Se o movimento seguir o scroll, liga-o ao progresso real. Com movimento reduzido, apresenta diretamente o estado final, mantendo o mesmo significado, foco e acesso às ações.

## Exemplos de verificação no dashboard

Verifica o acesso à pesquisa e às ações comuns do CRM, a saudação, a data e os atalhos. Nos filtros, confirma que a indicação visual coincide com a opção ativa após mudanças de linha no telemóvel e inversões rápidas.

Na montra, confirma que se reconhecem os destaques do site e que o enquadramento escolhido é respeitado. Ao mudar de viatura, verifica se os controlos continuam acessíveis e estáveis.

Na [agenda de hoje](../apps/crm/src/lib/components/dashboard/TodayTasks.svelte), verifica sempre três situações. Num dia livre é possível criar uma tarefa. Com uma única tarefa, confirma que se percebe o que há a fazer. Com várias, o arrasto tem alternativa por botões e teclado. Um prazo sem hora aparece como data.

Verifica os indicadores do mês e o stock atual. O período de [Desempenho](../apps/crm/src/lib/components/dashboard/BusinessOverview.svelte) coordena gráficos, recebimentos das vendas, finanças e ligações de detalhe. Na [verificação da página completa](../apps/crm/test/crm-mobile-shell.browser.mjs), muda rapidamente de período e confirma que os valores e os destinos acompanham a seleção e que o stock continua atual.

## Cenários possíveis

Os dois exemplos seguintes ilustram como testar continuidade, precisão e recuperação em tarefas futuras. A solução pode evoluir diretamente na página, sem uma fase obrigatória de propostas.

### Exemplo 1 · Tabela de valores por receber

**Pergunta do utilizador** — De quem falta receber e quanto?

Uma tabela pode associar cliente, viatura, vencimento, estado e saldo e apresentar o total filtrado com a contagem. Ao ordenar ou mudar o número de algarismos, verifica se é fácil continuar a seguir o mesmo valor. Consulta [estilos de lista](../apps/crm/src/lib/styles/recordList.css) e [ordenação acessível](../apps/crm/src/lib/components/common/SortHeading.svelte).

Ao abrir os movimentos, mantém a linha visível e revela o detalhe por baixo. Um clique numa ação da linha executa apenas essa ação. Se o registo deixar de cumprir o filtro após uma alteração, confirma o resultado junto da linha antes de a retirar e encaminha o foco para a linha seguinte ou para o estado vazio. No telemóvel, preserva a relação cliente–saldo mesmo quando há pouco espaço.

**Prova** — Ordena duas vezes, abre o terceiro registo e muda o filtro. O detalhe acompanha o identificador do registo, nunca a posição que ocupava. Distingue «Não há valores por receber» de «Nenhum resultado com estes filtros» e permite limpar os filtros no segundo caso.

### Exemplo 2 · Agenda visual de entregas

**Pergunta do utilizador** — Posso mudar esta entrega para sexta-feira sem criar um conflito?

Uma grelha semanal pode ser mais útil do que um formulário. Mantém hora e matrícula visíveis durante a deslocação. Ao escolher outro horário, mostra a posição proposta e conserva a origem até haver confirmação. Identifica um conflito no destino com a hora e o motivo. Dá uma alternativa ao arrasto através de «Mudar horário», utilizável por toque e teclado.

Se a gravação falhar, repõe a posição confirmada e conserva a proposta para nova tentativa. No telemóvel, uma agenda diária pode manter o mesmo dia e a mesma entrega em foco. A continuidade aprendida na seleção de cliente aplica-se aqui a uma tarefa completamente diferente.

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

Na entrega, indica o que mudou, o que ficou deliberadamente igual, o que foi verificado e o que ficou por confirmar. Só quando o proprietário adotar uma solução para todo o CRM, regista aqui a decisão, o motivo e uma ligação à implementação ou ao teste que a demonstra.
