# Auto Nunes Martins — Direção de design do CRM

## 1. Estatuto e âmbito

Este documento aplica-se a todo o CRM, incluindo as futuras páginas e componentes da V2. Substitui integralmente o antigo design handoff. Não é uma exceção temporária para o dashboard.

Os protótipos, composições, especificações visuais e prioridades de implementação anteriores à V2 deixam de constituir referências de design. Não devem ser consultados, reproduzidos ou usados como critério de aceitação de novas interfaces. O histórico Git permite recuperar a sua informação, caso o proprietário o solicite expressamente.

A V2 está em evolução. O código atual demonstra soluções existentes, mas não define, por si só, a aparência final do CRM. Uma página ou componente já implementado não se torna automaticamente uma regra para os restantes.

## 2. Fontes de referência

- O pedido e as decisões expressas mais recentes do proprietário definem a direção do trabalho.
- [Identidade visual do site público](docs/site-visual-identity.md): referência de marca, não um modelo de layout para o CRM.
- [Guia de design e interação do CRM](docs/crm-design.md): princípios de usabilidade, continuidade, acessibilidade e exemplos implementados; não é um catálogo obrigatório de composições ou efeitos.
- Código atual, tokens e componentes partilhados: fonte para conhecer o produto, manter a compatibilidade e identificar oportunidades de evolução.

Em caso de conflito estético, prevalecem as decisões mais recentes do proprietário. Requisitos de segurança, arquitetura, permissões e integridade dos dados não são substituídos por este documento.

## 3. Identidade e liberdade criativa

O CRM deve ser reconhecível como um produto da Auto Nunes Martins. Preserva a identidade da marca, a personalidade gráfica e a coerência entre os elementos de interação. Consulta a implementação atual para compreender cores, tipografia, iconografia, superfícies, controlos e temas suportados.

A consistência não significa repetir composições. Reutiliza componentes quando a sua função, comportamento e linguagem visual forem adequados. Cria ou evolui componentes quando a experiência o justificar. Não assumas que a biblioteca existente esgota as possibilidades de design.

Tens liberdade para explorar novas composições, hierarquias, proporções, visualizações, padrões de navegação local e transições. A página em desenvolvimento pode estabelecer um novo patamar de qualidade para o produto. A adoção global de um padrão ou a alteração de componentes partilhados com impacto noutras páginas deve ser identificada e validada pelo proprietário antes de ser generalizada.

## 4. Qualidade visual

- Privilegia leveza, clareza, intenção e personalidade. Mostra primeiro o essencial e revela a complexidade no momento adequado.
- Explora ritmo visual, espaço negativo, tipografia, escala, composição editorial e visualizações de dados desenhadas para o contexto.
- Evita a aparência de templates SaaS ou de interfaces AI genéricas: excesso de cartões, etiquetas, ícones, bordas, gradientes e efeitos sem função.
- Não existe uma grelha, quantidade de indicadores, tipo de gráfico, formato de cabeçalho, dimensão ou composição de página universalmente obrigatória. As necessidades de cada tarefa determinam a solução.
- Não confundas inovação com ornamentação: uma tabela, formulário ou controlo convencional continua a ser uma boa solução quando é a mais útil.

## 5. Movimento e profundidade da informação

O movimento faz parte da experiência. Uma ação deve receber feedback imediato, mas as mudanças visuais relevantes devem ser fluidas, contínuas e compreensíveis. Ajusta duração, ritmo e easing ao contexto; não apliques uma duração fixa a todas as transições.

Quando adequado, explora expansão contextual, progressive disclosure, transições entre estados relacionados, reorganização animada do layout, visualização de dados animada e filtragem coordenada. A informação deve tornar-se mais específica à medida que o utilizador explora, sem perder o contexto de origem. Estas técnicas são possibilidades, não uma checklist obrigatória.

As animações devem admitir interrupções e inversões, preservar foco e seleção, evitar atrasos artificiais e respeitar as preferências de movimento reduzido. A interação tem prioridade sobre o efeito visual.

## 6. Requisitos funcionais e técnicos

Preserva funcionalidades existentes, contratos de dados, regras de negócio, permissões, autenticação, segurança, integridade de dados e arquitetura em vigor. Confirma os requisitos no código, nos testes e na documentação funcional atualizada. Este documento não define cálculos financeiros, esquemas de dados, dependências, rotas ou fluxos de negócio.

A interface utiliza português de Portugal e as convenções de data e moeda apropriadas. Respeita acessibilidade, responsividade, temas suportados, desempenho e estados de carregamento, vazio, erro e sucesso. Não inventes dados nem substituas valores desconhecidos por números fictícios em produção.

Não alteres páginas fora do âmbito pedido apenas para uniformizar o design. Avalia o impacto de qualquer alteração a componentes partilhados.

## 7. Desenvolvimento e validação

Antes de implementar, compreende a tarefa, os dados disponíveis e as interações que precisam de ser suportadas. Analisa a identidade atual sem assumir que a sua composição é definitiva. Explora alternativas quando houver espaço para inovação.

Valida a implementação no browser sempre que possível, em desktop e mobile, nos temas relevantes, com dados de teste representativos. Avalia composição, estados intermédios das transições, mudanças rápidas e inversões, foco, teclado, toque, movimento reduzido, desempenho e recuperação de falhas. Refina o resultado antes de o considerar concluído.

Na entrega, distingue o que foi implementado, preservado, testado e o que não pôde ser confirmado. Regista novos padrões como orientação permanente apenas quando forem adotados pelo proprietário.