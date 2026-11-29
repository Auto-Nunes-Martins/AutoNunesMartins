import { beforeEach, expect, it, vi } from 'vitest';

vi.mock('./tasks', () => ({ tasksApi: { draft: vi.fn() }, usersApi: { list: vi.fn(async () => ({ items: [] })) } }));
vi.mock('./notifications', () => ({ notificationsApi: { get: vi.fn() } }));
vi.mock('./api', () => ({ ApiError: class extends Error {} }));
import { load } from '../../routes/(app)/tarefas/nova/+page.server';
import { notificationsApi } from './notifications';
import { tasksApi } from './tasks';

const noticeId = 'contact:' + 'a'.repeat(64);
const event = () => ({ url: new URL('https://crm.test/tarefas/nova?aviso=' + noticeId) }) as never;
beforeEach(() => vi.clearAllMocks());

it('prefills only the available summary for an older notice', async () => {
  vi.mocked(notificationsApi.get).mockResolvedValue({ contacts: { items: [{ id: noticeId, name: 'Ana', subject: 'Visita' }] } } as never);
  expect(await load(event())).toMatchObject({
    draft: { title: 'Visita · Ana', description: '', vehicle: null }, contactKey: null,
  });
  expect(tasksApi.draft).not.toHaveBeenCalled();
});

it('opens the ordinary form if the notice was removed after opening the bell', async () => {
  vi.mocked(notificationsApi.get).mockResolvedValue({ contacts: { items: [] } } as never);
  expect(await load(event())).toMatchObject({ draft: null, contactKey: null });
});
