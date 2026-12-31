# Oportunidades comerciais

Em **Oportunidades**, procure pelo nome, email, assunto, viatura ou matrícula. A equipa pode acompanhar um pedido sem abrir uma ficha de cliente ou registar uma venda.

## Escolher o próximo pedido

- **Por responder**, **Em atraso** e **Sem responsável** contam pedidos abertos de toda a equipa, em todas as páginas. O mesmo pedido pode exigir resposta e ter uma tarefa em atraso. Selecione uma prioridade para ver esses pedidos. **As minhas** mostra os pedidos que lhe foram atribuídos. Durante uma pesquisa só aparece o total da vista pesquisada.
- **Emails por associar** abre as conversas que ainda precisam de um destino. O contador refere-se a conversas, mesmo quando há várias mensagens no mesmo assunto. Se a caixa não estiver ligada, os pedidos do site continuam disponíveis.
- Abra uma linha para consultar a ficha. No computador pode ir diretamente para **Responder** quando a ação estiver disponível. No telemóvel, **Ficha** e **Conversa** permitem alternar entre a mensagem e o acompanhamento. **Pedidos** volta à lista com a pesquisa e o filtro. Se tiver trabalho por guardar, pode cancelar a saída.
- A ficha reúne o responsável, a viatura, a etapa e o cliente. **Ver percurso** permite escolher uma etapa para revisão. Confirme com **Mudar etapa**. Em **Registar contacto**, indique o canal e o que ficou combinado. O registo é interno e marca o pedido como respondido. Consulte os contactos e as alterações em **Ver acompanhamento**.

O formulário do site regista o pedido original e o respetivo aviso na mesma transação. Com uma caixa Resend Inboxes configurada, a confirmação ao site depende dessa gravação. A equipa vê o pedido no CRM e o servidor dispensa a cópia por email para o stand. Uma falha do serviço de correio não impede a entrada do formulário. Ver ou remover o aviso no sino preserva a oportunidade. As etapas e a distribuição dos novos pedidos ficam em **Definições → Oportunidades**.

**Criar tarefa** abre o formulário do quadro com o pedido e a viatura em contexto. Pode registar uma visita e definir um lembrete. A equipa vê se o seguimento está em atraso, segundo a data de Lisboa. Os detalhes da tarefa atual ficam disponíveis para quem a pode consultar no quadro, ou seja, o responsável da tarefa ou toda a equipa se for geral. No histórico, só o autor vê o título que registou. Pode criar outra tarefa quando concluir a anterior. Numa oportunidade aberta, uma tarefa recorrente passa a apresentar a ocorrência seguinte depois de concluída.

A repetição junta mensagens apenas quando o endereço coincide e a página resolve para a mesma viatura de uma oportunidade aberta. Só o domínio do endereço é normalizado. Pedidos gerais e páginas sem viatura identificável ficam em fichas próprias. É possível associar manualmente uma viatura do stock a uma ficha geral. A equipa pode atribuir um responsável ou assumir uma ficha sem responsável. A configuração inicial é manual. Um administrador pode selecionar vendedor fixo ou rodízio ordenado dos vendedores ativos, com pausas. As mudanças afetam pedidos futuros. As etapas podem ser criadas, renomeadas e reordenadas. Uma etapa usada por alguma oportunidade fica protegida contra remoção.

## Tratar email comercial

1. **Emails por associar** reúne as conversas que chegaram diretamente à caixa configurada. O sino abre a conversa correspondente. Verifique o remetente e o conteúdo. Se já existem pedidos abertos com o mesmo endereço, compare viatura, assunto, data e responsável. **Ver** abre a ficha noutro separador. A associação exige escolher o pedido e confirmar. O sistema volta a validar a conversa e a oportunidade no servidor.
2. **Criar oportunidade** permite rever o nome e o assunto e seguir para a nova ficha. A distribuição da equipa também se aplica aqui. **Arquivar** retira da entrada um assunto sem seguimento comercial e mantém o email no fornecedor. **Arquivo → Repor na entrada** recupera a conversa. Uma nova mensagem recebida também a pode devolver à entrada.
3. Uma ficha pode ter vários assuntos. O texto vem antes dos pormenores de receção. Expanda **Em resposta a** para consultar a mensagem anterior ou **Detalhes da mensagem** para confirmar os cabeçalhos. **Ver conversa** permite isolar um deles. **Responder** segue uma pergunta pendente e cada mensagem permite responder no contexto respetivo. **Novo email** começa um assunto separado para o endereço do pedido. Se o endereço de resposta da mensagem divergir do contacto, confirme o destinatário antes de escrever de novo. Uma resposta a outro assunto deixa as restantes perguntas pendentes. Um contacto manual registado na ficha dá seguimento ao pedido como um todo.
4. Os rascunhos em edição são independentes por resposta. Fechar o editor permite retomá-lo enquanto a ficha estiver aberta. Mudar de assunto dentro da mesma ficha conserva a edição. Sair ou recarregar pode perdê-la. A interface pede confirmação quando há alterações por guardar e antes de encerrar uma oportunidade com rascunhos. Cada envio admite até cinco anexos em PDF, JPEG, PNG ou WebP, até 4 MiB por ficheiro e 8 MiB no conjunto. O CRM abre os anexos recebidos por transferência autenticada e apresenta o texto das mensagens sem carregar imagens externas.
5. **Associar cliente** exige confirmação de uma ficha com o mesmo endereço. **Criar cliente** usa os campos habituais de nome, telefone e NIF. **Preparar pedido de telefone** apenas escreve uma sugestão editável. Só **Enviar email** submete a mensagem. A ficha de cliente mostra os pedidos explicitamente associados, mesmo sem compras. Antes de associar, **Outros pedidos** mostra coincidências de endereço como pistas. É possível remover a ligação de cliente de um pedido aberto sem apagar o cliente ou a conversa.

## Ligar o Resend Inboxes a uma instalação

Aplique a migração `20261231000100_opportunity_inbox` e gere o cliente Prisma da mesma versão antes de iniciar o backend atualizado. Configure apenas uma caixa por instalação. A caixa escolhida deve conter correio que os utilizadores ativos do CRM estejam autorizados a ler. Uma caixa geral com faturação ou dados internos exporia esse correio à equipa comercial. O programa não verifica contas pessoais de Gmail ou Microsoft 365. A configuração de uma caixa no Resend e do domínio de receção é externa a este projeto.

| Variável no backend | Função |
| --- | --- |
| `OPPORTUNITY_RESEND_INBOX_ID` | UUID da caixa comercial |
| `OPPORTUNITY_RESEND_INBOX_ADDRESS` | Endereço dessa caixa, conferido com o fornecido pela API |
| `OPPORTUNITY_RESEND_INBOX_KEY` | Chave privada com acesso à caixa, pesquisa de conversas, mensagens e anexos e, quando aplicável, envio |
| `OPPORTUNITY_EMAIL_ENABLED` | Coloque `true` quando pretender permitir o envio pela equipa |
| `OPPORTUNITY_RESEND_WEBHOOK_SECRET` | Segredo opcional de assinatura para atualizações de estado e receção mais rápida |

Defina os três primeiros valores em conjunto. Nunca envie a chave ao navegador. O formulário continua sujeito a `CONTACT_ENABLED`, ao segredo de comunicação, à validação e aos limites de [pedidos do site](contact-email.md). Estes valores são independentes da autorização de envio pelos vendedores.

Para receber avisos por webhook, crie no Resend um endpoint HTTPS em `https://<domínio-do-website>/webhooks/opportunities/resend` (caminho exato do gateway, fora de `/crm`) e guarde o respetivo **Signing Secret** em `OPPORTUNITY_RESEND_WEBHOOK_SECRET`.

1. Subscreva [`inbox.email.received`](https://resend.com/docs/webhooks/inboxes/email-received) e [`inbox.email.sent`](https://resend.com/docs/webhooks/inboxes/email-sent) para a caixa comercial. O servidor [verifica a assinatura Svix](https://resend.com/docs/webhooks/verify-webhooks-requests) sobre o corpo original. Confirma o ID e o endereço da caixa e consulta a [conversa](https://resend.com/docs/api-reference/inboxes/get-thread) e as [mensagens](https://resend.com/docs/api-reference/inboxes/list-thread-emails) no fornecedor. Só indexa conversas de `inbox` ou `sent` quando encontra a mensagem com o ID e a direção esperados. Uma notificação de outra caixa é ignorada.
2. Subscreva também `email.sent`, `email.delivered`, `email.failed`, `email.bounced` e `email.suppressed` para acompanhar os envios. Só o evento de entrega confirma a entrega ao servidor destinatário. O evento genérico `email.received` continua compatível como pedido de atualização da caixa, mas é dispensável com os eventos próprios de Inboxes.
3. No painel do Resend, confirme a resposta HTTP do gateway. Um evento válido reconhecido ou ignorado recebe 200. Uma assinatura inválida recebe 400. Falhas temporárias de consulta, uma mensagem ainda indisponível ou um estado de entrega que anteceda o registo do ID de envio em curso para o mesmo destinatário recebem 503 para permitir [nova tentativa](https://resend.com/docs/webhooks/retries-and-replays). Eventos repetidos ou fora de ordem voltam a consultar o estado da conversa. A receção destes eventos nunca executa um envio.

A atualização manual, a abertura da entrada e a consulta de avisos do CRM também iniciam verificações, com exclusão mútua e progresso guardado. A primeira leitura percorre as pastas remotas `inbox` e `sent` em lotes. Se o CRM indicar que há mais conversas a carregar, use **Atualizar email**. Sem webhook nem sessões abertas, a verificação aguarda a próxima utilização.

A instalação incluída aceita 20 MiB na aplicação do CRM e 12 MiB no pedido JSON autenticado de envio com caixa ligada, para acomodar a conversão para base64. Se houver outro proxy, verifique também os limites de entrada nessa camada.

### Conteúdo e recuperação

O CRM guarda o formulário original e o acompanhamento comercial. Para os novos emails, guarda referências da caixa, conversa e mensagem, remetente, assunto, datas, situação de envio e um resumo criptográfico da tentativa para detetar repetições. A migração impede guardar o corpo ou anexos de eventos da caixa externa no registo do CRM. O conteúdo é consultado ao abrir o histórico. Se a caixa ficar indisponível, continuam acessíveis o pedido inicial e o acompanhamento comercial guardado. A remoção no fornecedor pode tornar o conteúdo inacessível. Antes de ligar uma caixa real, confirme as condições de retenção e recuperação com o stand.

A chave primária da conversa é o par caixa e identificador da conversa. Para ligar o primeiro envio, o CRM usa o ID exato da mensagem enviada ou o respetivo `Message-ID`, com confirmação do destinatário. A pesquisa por email apenas reduz os candidatos. Uma conversa nova sem correspondência inequívoca fica por associar. Se o fornecedor aceitar o envio antes de o tornar pesquisável, as leituras posteriores voltam a procurar o ID sem repetir o envio. Se houver dúvida sobre a aceitação, confira o histórico e o registo no Resend antes de considerar outra tentativa. A aceitação do pedido pelo fornecedor não prova a entrega ao destinatário.

Confirme com uma caixa de teste o envio, a resposta normal, o email iniciado de raiz, dois assuntos da mesma pessoa, a recuperação de anexos em ambas as direções e a notificação de falha. Os testes locais simulam o serviço externo e não validam a conta do stand. Consulte a documentação do Resend sobre [conversas](https://resend.com/docs/api-reference/inboxes/list-thread-emails), [envio inicial](https://resend.com/docs/api-reference/inboxes/send-draft), [respostas](https://resend.com/docs/api-reference/inboxes/reply-thread-email), [anexos recebidos](https://resend.com/docs/api-reference/emails/retrieve-received-email-attachment) e [anexos enviados](https://resend.com/docs/api-reference/emails/retrieve-email-attachment).

## Recuperação de avisos existentes

O comando usa apenas avisos retidos de pedidos do formulário, identificados pelo evento original. Um rascunho válido, ainda disponível, permite recuperar o endereço, a mensagem e a referência da viatura capturada no pedido. Quando o rascunho já foi consumido, expirou ou não existe, ficam apenas o nome, o assunto e a data do aviso numa ficha independente. Estas fichas permitem acompanhamento manual e apresentam a ausência de email ou mensagem. A recuperação preserva a data e a identidade originais, conserva os avisos e as tarefas e mantém o responsável de qualquer ficha existente. Os pedidos recuperados não recebem atribuição automática nem ficam marcados como estando à espera de resposta.

Com a migração `20261210000200_recovered_opportunity_contact` aplicada, defina `OPPORTUNITY_RECOVERY_DATABASE_URL` no processo para a base de testes confirmada. O primeiro comando mostra apenas contagens. Com `--apply`, a recuperação guarda as fichas e liga os avisos existentes. Repetir o comando não cria duplicados.

```sh
node --import tsx backend/scripts/recover-contact-opportunities.ts
node --import tsx backend/scripts/recover-contact-opportunities.ts --apply
```

O **Percurso comercial** distingue a etapa atual das etapas comprovadas pelo histórico. Saltar uma etapa deixa-a por assinalar. Os registos antigos com um nome de etapa que já não está nas Definições continuam visíveis no histórico. A venda conta como registada enquanto existir uma venda válida ligada à oportunidade.

**Registar venda** abre o formulário existente com a viatura da ficha. Um endereço coincidente e inequívoco permite preencher o comprador e manter a ligação escolhida ao abrir o formulário. Na venda iniciada em Viaturas, as sugestões aparecem depois de selecionar o comprador e a associação é opcional. A transação verifica a viatura, a oportunidade aberta e o comprador antes de guardar a ligação. Um pedido sem endereço ou um endereço partilhado entre fichas de cliente permite registar a venda sem oportunidade. A ficha da venda e a oportunidade ligam uma à outra. Anular ou remover a venda atualiza o desenlace na oportunidade. Uma resposta de email correlacionada com uma ficha encerrada é guardada nessa ficha e não reabre a venda nem a prospeção por si só.

**Origem do negócio** regista como o comprador chegou ao stand. Pode ser indicada mesmo quando o cliente nunca escreveu um email. Uma conversa associada com um pedido do formulário sugere **Website do stand**. O gerente pode indicar outro canal, por exemplo **Standvirtual**, e conservar a ligação à conversa. Na ficha de uma venda ativa, em **Cliente → Origem do negócio → Editar**, também é possível corrigir a origem ou associar uma conversa em aberto desse comprador sobre a mesma viatura.

Em **Vendas**, o filtro **Origem do negócio** conta as vendas ativas por canal no período escolhido. **Só com pedido pelo website** seleciona as vendas ligadas a uma conversa com um pedido do formulário, qualquer que seja a origem indicada. O CSV inclui a origem e respeita os filtros. As vendas anteriores sem evidência de origem ficam **Por identificar**.

## Compatibilidade sem Resend Inboxes

Quando nenhuma das três variáveis de caixa está presente, mantém-se o fluxo anterior. Nesse modo, a mensagem inicial é gravada antes do encaminhamento por email e a confirmação ao site continua a aguardar o prestador. As instruções desta secção aplicam-se apenas a esse modo. O histórico local anterior continua acessível.

1. A migração `20261210000100_commercial_opportunities` tem de estar aplicada no ambiente onde o CRM corre. O formulário público usa os mesmos interruptores, limites e credenciais documentados em [Pedidos de contacto por email](contact-email.md).
2. Para permitir o envio pelo CRM, configurar no backend `RESEND_API_KEY`, `CONTACT_FROM_EMAIL` (remetente num domínio verificado) e `CONTACT_TO_EMAIL` (caixa do stand), depois definir `OPPORTUNITY_EMAIL_ENABLED=true`. Com apenas estes valores as respostas aos emails do CRM seguem para a caixa do stand e podem ser registadas manualmente. Os pedidos web continuam a ser encaminhados para essa mesma caixa.
3. Para receber respostas no CRM, usar o domínio de receção da conta (`<id>.resend.app`) ou configurar no Resend um subdomínio dedicado, como `respostas.exemplo.pt`, com os registos MX indicados pelo fornecedor. Introduzir apenas esse domínio em `OPPORTUNITY_REPLY_DOMAIN`. O domínio e os MX da caixa do stand ficam fora desta operação. [Receção num domínio dedicado](https://resend.com/guides/email/custom-domain-email-without-mailbox)
4. Criar uma chave separada com acesso de leitura ao recurso de emails recebidos. No modelo atual do Resend é a opção **Full access**. Guardá-la em `OPPORTUNITY_RESEND_RECEIVING_KEY` no backend e restringir o seu acesso operacional. Gerar um segredo estável e aleatório com pelo menos 32 caracteres para `OPPORTUNITY_REPLY_SECRET`. Uma mudança nesse segredo ou domínio invalida os endereços de resposta emitidos com os valores anteriores. [Permissões das chaves do Resend](https://resend.com/changelog/new-api-key-permissions)
5. Configurar no Resend um webhook HTTPS em `https://<domínio-do-website>/webhooks/opportunities/resend`, fora do prefixo `/crm`. Subscrever `email.received`, `email.sent`, `email.delivered`, `email.failed`, `email.bounced` e `email.suppressed`. Guardar o **Signing Secret** do webhook em `OPPORTUNITY_RESEND_WEBHOOK_SECRET`. O gateway encaminha este caminho exato e o backend verifica a assinatura Svix sobre o corpo original. É possível configurar só os eventos de estado quando a receção não é pretendida. [Assinaturas de webhooks](https://resend.com/docs/webhooks/verify-webhooks-requests)
6. Num ambiente de teste com destinatário controlado pela equipa, confirmar o encaminhamento no painel do Resend, o estado aceite/entregue e a resposta devolvida à ficha correta. O indicador no CRM confirma a presença da configuração local. A validação operacional do DNS, credenciais e webhook faz-se no ambiente em que serão usados.

Quando a receção está configurada, um email enviado pelo CRM inclui um endereço de resposta específico da oportunidade. A aplicação valida a assinatura do webhook, esse destinatário e o endereço exato do comprador antes de importar o texto. Usa o identificador do Resend e o Message-ID para evitar duplicados e relaciona `In-Reply-To` e `References` com mensagens da mesma oportunidade. As respostas à caixa do stand continuam acessíveis nessa caixa. O CRM não importa o correio antigo, anexos recebidos ou recursos HTML remotos. [API de receção](https://resend.com/docs/api-reference/emails/retrieve-received-email) · [Identificadores de mensagem](https://resend.com/changelog/message-id-for-sent-emails)

A migração `20261210000300_opportunity_email_replies` permite guardar a mensagem de referência de cada resposta. **Conversa** apresenta os emails por ordem cronológica. Cada mensagem abre o texto guardado e permite escrever a resposta no próprio local. Uma referência guardada permite abrir a mensagem original, inclusive noutra página. Responder a uma mensagem anterior mantém aberto o seguimento de uma pergunta mais recente. A equipa pode usar **Criar tarefa** no topo da ficha para combinar uma visita. O percurso consulta o histórico comercial existente.

O envio inclui os cabeçalhos de resposta quando existe um Message-ID válido. O CRM pode consultar esse identificador de um envio anterior pelo ID do Resend, caso a chave configurada tenha acesso de leitura. Se o identificador estiver indisponível, a referência continua visível no CRM. O agrupamento fora do CRM fica a cargo do leitor de email destinatário. [Consulta de email enviado](https://resend.com/docs/api-reference/emails/retrieve-email)

O compositor envia apenas texto. Se um email histórico já tiver nomes de ficheiros associados, esses nomes continuam visíveis no leitor.

**Aceite pelo Resend** identifica a aceitação do pedido pelo fornecedor. **Entregue ao servidor destinatário** exige o evento assinado correspondente. **Envio por confirmar** indica resposta ambígua, queda da ligação ou falha entre a aceitação e a gravação. Consultar os registos do Resend e o histórico antes de repetir. O CRM não faz reenvio automático e identifica a mesma tentativa por uma chave durável. [Idempotência no Resend](https://resend.com/changelog/idempotency-keys)

A oportunidade guarda nome, email, conversa, autores das ações e referências comerciais na base privada do CRM, acessível a perfis internos ativos. O prazo histórico dos avisos é independente da ficha. A retenção operacional das novas fichas, dos emails no Resend e das cópias de segurança tem de ser definida pelo stand. Esta migração não cria uma purga automática.

## Verificação local

Executar o teste de integração numa base PostgreSQL **descartável** em `127.0.0.1`, com nome `anm_opportunity_test` ou sufixo hexadecimal. Aplicar-lhe as migrações e indicar o URL em `ANM_OPPORTUNITY_TEST_DATABASE_URL`. O teste usa perfis, destinatários e transportes fictícios.

```sh
yarn workspace @anm/backend vitest run src/lib/server/opportunityIntegration.test.ts src/lib/server/opportunityMailbox.integration.test.ts --no-file-parallelism
yarn workspace @anm/crm vitest run opportunity ContactNotificationList oportunidades/queue.test.ts
node --test --test-concurrency=1 apps/crm/test/opportunities.browser.mjs apps/crm/test/opportunity-mailbox.browser.mjs apps/crm/test/opportunity-navigation.browser.mjs
```

Os testes de navegador usam componentes reais com dados fictícios e submissões simuladas. O teste de navegação carrega o CRM em SvelteKit num servidor de teste local, substitui a autenticação e a API por serviços de teste e percorre a pesquisa, o sino, os rascunhos, a triagem e o acompanhamento sem caixa ligada. O teste HTTP percorre as rotas reais do backend com PostgreSQL e o prestador simulado.

Para experimentar localmente a área com dados fictícios, execute `node apps/crm/test/fixtures/opportunities/serve.mjs 5184` na raiz e abra [Oportunidades](http://127.0.0.1:5184/oportunidades). O servidor só aceita consultas locais. O exemplo reutiliza os componentes da aplicação e mantém as alterações no separador do navegador. **Repor exemplos** recupera os dados iniciais. Não inclua dados reais nesta demonstração.
