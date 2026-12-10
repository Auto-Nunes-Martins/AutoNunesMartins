import { expect, it, vi } from 'vitest';
import { load } from '../../routes/(app)/oportunidades/+page.server';

vi.mock('$env/static/public', () => ({ PUBLIC_BACKEND_URL: 'https://api.example.test' }));

it.each([
  'vista=atividade&antes=evento-antigo',
  'vista=atividade&mensagem=nota-antiga&contacto=1',
  'contacto=1',
])('opens the same conversation from a former activity or contact link (%s)', async (legacy) => {
  const path = '/crm/oportunidades?id=pedido&filtro=minhas&pagina=2';
  const url = new URL(path + '&' + legacy + '#registar-contacto', 'https://crm.example.test');
  await expect(load({ url } as never)).rejects.toMatchObject({
    status: 303,
    location: path + '#history-title',
  });
});
