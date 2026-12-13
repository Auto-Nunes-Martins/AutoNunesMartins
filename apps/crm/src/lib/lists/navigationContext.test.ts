import { describe, expect, it } from 'vitest';
import { contextualParent, listContext } from './navigationContext';
describe('safe contextual return', () => {
  it.each([
    ['/viaturas/nova', '/viaturas'],
    ['/viaturas/c1', '/viaturas'],
    ['/viaturas/c1/editar', '/viaturas/c1'],
    ['/viaturas/c1/publicar', '/viaturas/c1'],
    ['/viaturas/c1/vender/', '/viaturas/c1'],
    ['/clientes/c1/editar', '/clientes/c1'],
    ['/clientes/c1', '/clientes'],
    ['/clientes/novo', '/clientes'],
    ['/tarefas/c1', '/tarefas'],
    ['/tarefas/nova', '/tarefas'],
    ['/tarefas/c1/editar', '/tarefas'],
    ['/vendas/anuladas', '/vendas'],
    ['/vendas/c1', '/vendas'],
    ['/equipa/adicionar', '/equipa'],
    ['/equipa/permissoes', '/equipa'],
    ['/definicoes/oportunidades', '/oportunidades'],
  ])('returns %s to %s', (route, href) => {
    expect(contextualParent(route)?.href).toBe(href);
  });
  it('leaves navigation between site tabs in the workspace', () => {
    expect(contextualParent('/site')).toBeNull();
    expect(contextualParent('/site/destaques')).toBeNull();
    expect(contextualParent('/site/reviews')).toBeNull();
  });
  it('never derives a destination from external history or an unknown collection', () => {
    expect(contextualParent('/https://external.invalid')).toBeNull();
    expect(contextualParent('/dashboard')).toBeNull();
    expect(contextualParent('/viaturas/c1/unknown')).toBeNull();
    expect(contextualParent('/viaturas/../editar')).toBeNull();
    expect(contextualParent('/equipa')).toBeNull();
  });
  it('preserves only genuine list URLs for the authenticated in-memory context', () => {
    expect(listContext('/viaturas', '?status=AVAILABLE&page=2')?.href).toBe(
      '/viaturas?status=AVAILABLE&page=2',
    );
    expect(listContext('/viaturas/c1', '?x=1')).toBeNull();
  });
});
