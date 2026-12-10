# Perfis do CRM

A autenticação e a admissão de pessoas continuam no Clerk. O CRM guarda o perfil em PostgreSQL e verifica-o na API a cada pedido autenticado. A instalação desta branch requer as três migrações de perfis e o cliente Prisma gerado para o novo esquema. Aplica as migrações antes de arrancar esta versão do backend.

## Primeira ativação

As contas da V2 que já eram administradoras conservam esse perfil. Na primeira entrada, um administrador deve abrir **Equipa e acessos**, rever as contas e atribuir **Gerente** à equipa operacional. A alteração tem efeito no pedido seguinte à API. Uma página já aberta pode precisar de atualização para refletir o novo menu.

Numa instalação vazia, define `CRM_BOOTSTRAP_ADMIN_CLERK_ID` no ambiente privado do backend com o identificador Clerk do administrador inicial, antes do primeiro login ou webhook de criação dessa pessoa. Só é usado ao criar o registo local. Retira-o após a ativação. Todos os restantes registos novos entram como gerentes. A sincronização de nome, email e fotografia preserva o perfil já atribuído. A admissão no Clerk deve corresponder às pessoas autorizadas a trabalhar no stand.

## Acessos

| Área | Administrador | Gerente |
| --- | --- | --- |
| Consultar viaturas, tratar de clientes, vendas, despesas e tarefas | Sim | Sim |
| Financeiro, exportações e atividade operacional | Sim | Sim |
| Criar, editar e eliminar fichas de stock e gerir o catálogo público | Sim | Reservado |
| Configuração do stand, equipa, acessos e métricas individuais | Sim | Reservado |
| Preferências pessoais e conta | Sim | Sim |

O registo de uma venda e as retomas que fazem parte dessa venda seguem o fluxo comercial. As visibilidades de tarefas seguem as regras da V2.

## Equipa e acessos

O diretório reflete os perfis locais que já chegaram por login ou webhook. A ficha mostra registos de vendas, entradas de viaturas e conclusões de tarefas atribuídos à pessoa no histórico dos últimos 30 dias. Uma venda entretanto anulada conta como registo efetuado. As conclusões contam eventos, incluindo uma nova conclusão após reabertura.

As mudanças de perfil são gravadas com autor, destinatário, perfil anterior, novo perfil e data, na mesma transação. Só é possível alterar o perfil de outra pessoa ativa. O servidor deteta alterações concorrentes e confirma novamente o perfil do autor antes de gravar. A desativação de identidade continua no Clerk. Se a última identidade administradora for apagada externamente, é necessário recuperar o acesso com um operador autorizado da base de dados ou provisionar um novo administrador pelo procedimento de primeira ativação.
