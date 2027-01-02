/** Use the same names, glyphs and order everywhere that points into the CRM.
 * Access is still resolved by the application and server, never by these labels. */
export const operation = [
  { key: 'dashboard', label: 'Hoje' },
  { key: 'oportunidades', label: 'Pedidos' },
  { key: 'viaturas', label: 'Viaturas' },
  { key: 'clientes', label: 'Clientes' },
  { key: 'vendas', label: 'Vendas' },
  { key: 'tarefas', label: 'Tarefas' },
] as const;

export type PrimaryArea = (typeof operation)[number]['key'];
export type Area =
  | PrimaryArea
  | 'financeiro'
  | 'atividade'
  | 'site'
  | 'equipa'
  | 'guia'
  | 'definicoes';

export function primaryArea(href: string) {
  const name = href.split(/[/?#]/, 2)[1];
  return operation.find(({ key }) => key === name)?.key;
}
