# Oportunidades comerciais na V2

A página **Oportunidades** reúne os pedidos do formulário, as mensagens e as decisões comerciais. As vistas **As minhas**, **Sem responsável**, **Em atraso** e **Encerradas** são partilhadas pela equipa. **Criar tarefa** abre o formulário normal do quadro no topo da ficha e guarda a tarefa na oportunidade atual. A tarefa em aberto aparece no cabeçalho e continua acessível após o encerramento. Pode criar outra tarefa quando concluir a anterior. Numa oportunidade aberta, uma tarefa recorrente passa a apresentar a ocorrência seguinte depois de concluída. A apresentação de atraso usa a data de Lisboa.

Cada submissão que passa a validação e os limites do formulário guarda uma mensagem e um aviso na mesma transação, antes de tentar enviar a cópia para o stand. O formulário continua a aguardar a aceitação do Resend para mostrar sucesso. Ver ou eliminar o aviso não interfere com a conversa. As etapas e a distribuição de pedidos estão em **Definições → Oportunidades**.

A repetição junta mensagens apenas quando o endereço coincide e a página resolve para a mesma viatura de uma oportunidade aberta. Só o domínio do endereço é normalizado. Pedidos gerais e páginas sem viatura identificável ficam em fichas próprias. É possível associar manualmente uma viatura do stock a uma ficha geral. A equipa pode atribuir um responsável ou assumir uma ficha sem responsável. A configuração inicial é manual. Um administrador pode selecionar vendedor fixo ou rodízio ordenado dos vendedores ativos, com pausas. As mudanças afetam pedidos futuros. As etapas podem ser criadas, renomeadas e reordenadas. Uma etapa usada por alguma oportunidade fica protegida contra remoção.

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

## Configuração do Resend

1. A migração `20261210000100_commercial_opportunities` tem de estar aplicada no ambiente onde a V2 corre. O formulário público usa os mesmos interruptores, limites e credenciais documentados em [Pedidos de contacto por email](contact-email.md).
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
npm exec -w @anm/backend -- vitest run src/lib/server/opportunityIntegration.test.ts
node --test apps/crm/test/opportunities.browser.mjs
```

O teste de browser usa os componentes reais da caixa e das definições, dados fictícios e submissões simuladas. O teste HTTP percorre as rotas reais do backend com PostgreSQL e o prestador simulado.
