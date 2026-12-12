# Campos numéricos do CRM

O inventário abrange as entradas editáveis da aplicação em `apps/crm/src`. A tabela conta declarações de campos. Um componente partilhado pode aparecer em várias páginas ou ser repetido por viatura.

| Superfície | Campos | Apresentação |
| --- | --- | --- |
| Nova viatura e edição da ficha (`VehicleForm`) | Preço de compra, preço de venda ou preço registado, ano, quilometragem | € nos dois preços, ano sem agrupamento, km |
| Características da viatura na criação, edição e preparação da publicação (`VehicleCharacteristics`) | Potência, cilindrada, portas, lugares | cv, cm³ e duas contagens inteiras |
| Filtros do inventário (`VehicleFilters`) | Ano mínimo e máximo, quilometragem mínima e máxima | Anos sem agrupamento e km nos limites de quilometragem |
| Registar Venda | Preço de venda, comissão bruta, ano e quilometragem da retoma, valor atribuído à retoma | Três montantes em €, ano e km |
| Completar a ficha da retoma | Preço de venda | € |
| Detalhe da venda | Comissão bruta com IVA | € |
| Resolução de uma venda (`CancellationPanel`) | Valor de entrada da retoma que fica no stand | € |
| Despesas da viatura (`ExpenseTable`) | Total da fatura na criação e edição | € |
| Financeiro | Valor ao adicionar e ao editar uma despesa operacional | € |
| Gestão de campanhas no CRM | Preço de desconto, diferença face ao preço base, duração | €, € e dias |
| Definições | Limite de stock antigo | dias |

As 27 declarações usam `NumericInput.svelte`. O controlo apresenta milhares com espaço inquebrável, usa a vírgula decimal e guarda a unidade numa descrição acessível. Os montantes admitem duas casas decimais. Os limites de cada campo continuam definidos pelo respetivo formulário. Por exemplo, a quilometragem da viatura admite zero e o limite de stock antigo vai de 1 a 365 dias.

Ao escrever, o estado usado por cálculos, filtros, rascunhos e submissões recebe dígitos sem agrupamento e ponto decimal. Assim, `24 950,08` corresponde a `24950.08`. Um campo opcional vazio continua vazio. A apresentação de registos existentes usa a precisão que o registo fornece.

## Exceções

- NIF, telefone, matrícula, VIN, números de fatura, códigos de verificação e identificadores mantêm as regras próprias. Podem conter zeros iniciais ou letras significativas.
- Os anos são inteiros de calendário. A duração tem a unidade «dias». As contagens de portas e lugares já têm a designação na etiqueta.
- Datas, seletores de mês e ano, ordenação de listas, paginação, classificações por estrelas e o cursor de zoom de fotografias conservam os seus controlos de interação.
- IVA calculado, margens, totais, estatísticas e outros valores de leitura continuam a usar os formatos de apresentação do domínio. Os campos ocultos de transporte conservam o contrato de dados existente.

## Cobertura verificada

| Percurso exercitado com dados fictícios | Verificação |
| --- | --- |
| Inventário → adicionar viatura → preparar e editar a ficha | Preços com cêntimos, ano, cilindrada e portas, quilometragem acima do máximo e em branco, validação e conteúdo recebido pelo backend de teste |
| Criação de viatura, a 390 e 1366 px | Escrita, gravação local e restauro das características após recarregar a página |
| Edição de viatura vendida | Preço anterior agrupado e preço corrigido enviado no pedido JSON |
| Registar Venda | Escrita e colagem, cêntimos, seleção de parte do valor, correção a meio, retrocesso junto ao separador, rejeição de letras e submissão com e sem aviso documental |
| Vendas e retomas | Comissão anterior, validação do máximo, alteração do valor de entrada no modal de revisão e conclusão da ficha da retoma |
| Inventário → filtros | Quilometragem agrupada e ano sem agrupamento, com os valores corretos no URL |
| Financeiro e despesas da viatura | Criação e edição, apresentação do IVA da fatura e submissão dos montantes |
| Gestão de campanhas | Edição do preço e da diferença, atualização recíproca dos montantes, duração e gravação |
| Definições | Limite de dias fora do intervalo e alteração válida recebida no servidor de teste |

O Chrome executou estes percursos. A edição decimal e a interação dos seletores também foram exercitadas no WebKit em Windows. A verificação móvel usou dimensões e interação tátil simuladas.
