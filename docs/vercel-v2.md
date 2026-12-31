# Pré-visualização da V2 na Vercel

A Fly.io continua a publicar a main através do fluxo existente. Na Vercel, usar um único projeto com a raiz `./` e o preset Services. A main contém apenas o ficheiro para a importação inicial. Antes de configurar credenciais, mudar o seguimento da branch em Settings → Environments → Production → Branch Tracking para `V2` e guardar. Neste projeto da Vercel, Production identifica o ambiente de teste do stand. Confirmar a proteção do domínio e limitar o acesso do CRM às contas de teste.

## Instalação

Os três serviços executam `corepack yarn install --immutable` e usam `corepack yarn` também no build. O Corepack lê a versão do Yarn no `package.json` da raiz para resolver `@anm/types` em `shared/types`. Deixar os comandos do projeto sem substituições manuais na Vercel. A variável `ENABLE_EXPERIMENTAL_COREPACK=1` pode ficar ativa, mas os comandos já invocam o Corepack diretamente.

## Variáveis do projeto

| Nome                                                     | Valor                                                    |
| -------------------------------------------------------- | -------------------------------------------------------- |
| `DATABASE_URL`                                           | Ligação à base de teste, com o esquema da V2 já aplicado |
| `DIRECT_URL`                                             | Ligação direta à mesma base de teste                     |
| `SUPABASE_URL`                                           | Projeto de teste para fotografias                        |
| `SUPABASE_SECRET_KEY`                                    | Chave de servidor desse projeto                          |
| `SUPABASE_STORAGE_BUCKET`                                | Nome do bucket de teste, por defeito `vehicle-photos`    |
| `CLERK_SECRET_KEY`                                       | Chave privada da instância de teste                      |
| `CLERK_PUBLISHABLE_KEY` e `PUBLIC_CLERK_PUBLISHABLE_KEY` | A mesma chave pública de teste                           |
| `PUBLIC_CLERK_SIGN_IN_URL`                               | `/crm/`                                                  |

Manter o acesso às variáveis de sistema ativo. Os valores de ligação à base e ao Storage são escolhidos pelo operador. Não são validados contra as contas de produção. Não copiar ficheiros de ambiente reais nem dados de clientes. Não definir manualmente `INTERNAL_BACKEND_URL`, `PUBLIC_BACKEND_URL` ou `PUBLIC_WEBSITE_URL`. Manter desativados os envios, as integrações Facebook e os webhooks reais, sem chaves nem tokens de produção.

## Ligação Prisma no arranque da V2

Apenas o backend da branch `V2` no ambiente Production do projeto `autonunesmartins-dev` com domínio de produção `autonunesmartins-dev.vercel.app` adapta a ligação ao iniciar o cliente Prisma. A regra exige as variáveis de sistema da Vercel para confirmar estes valores. Sem correspondência, continuam a aplicar-se apenas os valores por omissão já existentes.

Para o perfil anterior do pooler partilhado da Supabase na porta 5432, base `postgres`, com `connection_limit=4` e sem opção `pgbouncer`, o cliente passa a usar a porta 6543 com `pgbouncer=true` e `connection_limit=1`. O servidor, credenciais e opções SSL mantêm-se. Esta regra abrange todo o cliente Prisma da V2, pelo que leituras simultâneas na mesma instância podem esperar umas pelas outras. O arranque regista apenas `V2 Prisma configured for transaction pooling (limit 1)` quando a regra se aplica.

A variável do painel, `DIRECT_URL` e as migrações permanecem intactas. Uma porta, modo ou limite diferentes definidos no painel têm precedência no próximo deploy. Para regressar à ligação anterior, reverter apenas o commit desta regra e voltar a publicar a V2. As alterações da fila pública são independentes.

## Funcionamento

- O website responde em `/`, o CRM em `/crm/` e o Express em `/api/public/*`. O formulário `/api/contact` pertence ao site. As chamadas internas do site e do CRM usam a ligação privada ao serviço Express. O CRM envia o token de autenticação.
- O adaptador da Vercel é selecionado por `VERCEL=1`. O build cria o cliente Prisma, sem aplicar migrações. O ponto de entrada Express não arranca os processos periódicos da Fly. O site de teste fica sem medição Google e pede aos motores de pesquisa que não indexem as páginas.
- Fazer o empacotamento final na Vercel. No Windows, o adaptador necessita de ligações simbólicas e a análise automática pode interpretar a rota `/users` do SDK como uma pasta local. Não enviar saídas locais pré-compiladas.
- Depois do envio da V2 ao GitHub, verificar a branch do deploy, o catálogo, a autenticação em `/crm/`, uma fotografia e uma ação com dados fictícios. A Vercel tem limites de tamanho de pedidos que podem afetar uploads grandes.
- Numa futura integração da V2 na main, manter o `vercel.json` da V2 com a entrada Express própria, além do arranque Node e do Dockerfile da Fly. Não copiar credenciais entre plataformas.
