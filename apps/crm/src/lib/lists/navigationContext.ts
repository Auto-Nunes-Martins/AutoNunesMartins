export interface PageReturn {
  href: string;
  label: string;
  title: string;
  compact?: string;
}

const pages = new Map<string, PageReturn>([
  ['/viaturas/nova', { href: '/viaturas', label: 'Viaturas', title: 'Nova viatura' }],
  ['/clientes/novo', { href: '/clientes', label: 'Clientes', title: 'Novo cliente' }],
  ['/tarefas/nova', { href: '/tarefas', label: 'Tarefas', title: 'Nova tarefa' }],
  ['/vendas/anuladas', { href: '/vendas', label: 'Vendas', title: 'Vendas anuladas' }],
  [
    '/equipa/adicionar',
    { href: '/equipa', label: 'Equipa e acessos', compact: 'Equipa', title: 'Adicionar pessoa' },
  ],
  [
    '/equipa/permissoes',
    { href: '/equipa', label: 'Equipa e acessos', compact: 'Equipa', title: 'Permissões' },
  ],
  [
    '/definicoes/oportunidades',
    { href: '/oportunidades', label: 'Oportunidades', compact: 'Voltar', title: 'Definições' },
  ],
]);

/** Section roots and the public-site tabs are peers. Only nested pages get a return link. */
export function contextualParent(path: string): PageReturn | null {
  const route = path.replace(/\/$/, '');
  const page = pages.get(route);
  if (page) return page;
  const match = /^\/(viaturas|clientes|vendas|tarefas)\/([^/]+)(?:\/([^/]+))?$/.exec(route);
  if (!match) return null;
  const [, section, id, action] = match;
  if (id === '.' || id === '..') return null;
  if (section === 'tarefas' && (!action || action === 'editar'))
    return { href: '/tarefas', label: 'Tarefas', title: 'Editar tarefa' };
  if (section === 'viaturas') {
    if (!action) return { href: '/viaturas', label: 'Viaturas', title: 'Ficha da viatura' };
    const title =
      action === 'editar'
        ? 'Editar viatura'
        : action === 'vender'
          ? 'Registar venda'
          : action === 'publicar'
            ? 'Completar ficha'
            : null;
    if (title)
      return { href: `/viaturas/${id}`, label: 'Ficha da viatura', compact: 'Ficha', title };
  }
  if (section === 'clientes') {
    if (!action) return { href: '/clientes', label: 'Clientes', title: 'Ficha do cliente' };
    if (action === 'editar')
      return {
        href: `/clientes/${id}`,
        label: 'Ficha do cliente',
        compact: 'Ficha',
        title: 'Editar cliente',
      };
  }
  if (section === 'vendas' && !action)
    return { href: '/vendas', label: 'Vendas', title: 'Ficha da venda' };
  return null;
}

/** Only list contexts, kept in memory by the authenticated layout. */
export function listContext(path: string, search: string) {
  return /^\/(viaturas|clientes|tarefas|vendas|oportunidades|equipa)$/.test(path)
    ? { section: path.slice(1), href: path + search }
    : null;
}

export type ReturnStep = { href: string; label: string; top: number; link?: string };
const returnLabels: Record<string, string> = {
  '/dashboard': 'Hoje',
  '/viaturas': 'Viaturas',
  '/clientes': 'Clientes',
  '/tarefas': 'Tarefas',
  '/vendas': 'Vendas',
  '/vendas/anuladas': 'Anuladas',
  '/atividade': 'Atividade',
  '/oportunidades': 'Pedidos',
  '/financeiro': 'Financeiro',
  '/equipa': 'Equipa',
  '/definicoes': 'Definições',
};
export function recordTarget(path: string, search: string) {
  if (path === '/oportunidades' && new URLSearchParams(search).get('id'))
    return { href: '/oportunidades', label: 'Pedidos', title: 'Pedido' };
  return contextualParent(path);
}
// Only authenticated local pages are eligible. Never restore an editing form
// after submitting or assume its old draft can be reconstructed from its URL.
export function returnStep(
  path: string,
  query: string,
  top: number,
  link?: string,
): ReturnStep | undefined {
  const label =
    returnLabels[path] ??
    (/^\/(viaturas|clientes|vendas)\/[^/]+$/.test(path) && !pages.has(path)
      ? contextualParent(path)?.title
      : undefined);
  if (!label) return;
  return { label, href: path + query, top, link };
}
