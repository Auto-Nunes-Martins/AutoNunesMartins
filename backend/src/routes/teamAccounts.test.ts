import express from 'express';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, beforeEach, it, expect, vi } from 'vitest';
const fx = vi.hoisted(() => ({
  createUser: vi.fn(),
  deleteUser: vi.fn(),
  createInvitation: vi.fn(),
  getInvitationList: vi.fn(),
  revokeInvitation: vi.fn(),
  syncLocalUser: vi.fn(),
  deactivateLocalUser: vi.fn(),
  findUnique: vi.fn(),
  update: vi.fn(),
}));
vi.mock('../middleware/clerk.js', () => ({
  clerkClient: { users: fx, invitations: fx },
  requireUser: (req: any, res: any, next: any) => {
    req.user = {
      id: req.get('test-role') === 'ADMIN' ? 'owner' : 'staff',
      role: req.get('test-role'),
    };
    next();
  },
}));
vi.mock('../lib/server/userLifecycle.js', () => fx);
vi.mock('../db.js', () => ({
  prisma: { $transaction: async (fn: any) => fn({ $queryRaw: vi.fn(), user: fx }) },
}));
vi.mock('./users.js', () => ({ invalidateUsersCache: vi.fn() }));
import team from './team.js';
const app = express();
app.use(express.json(), team);
let server: ReturnType<typeof app.listen>, url: string;
beforeAll(async () => {
  server = app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  url = 'http://127.0.0.1:' + (server.address() as AddressInfo).port + '/accounts';
});
afterAll(() => new Promise<void>((r) => server.close(() => r())));
beforeEach(() => vi.resetAllMocks());
const post = (path: string, body: object, role = 'ADMIN') =>
  fetch(url + path, {
    method: 'POST',
    headers: { 'test-role': role, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
it('reserves both entry paths and removal for administrators', async () => {
  for (const path of ['/members', '/invitations', '/members/staff/remove'])
    expect((await post(path, {}, 'MANAGER')).status).toBe(403);
  expect(fx.createUser).not.toHaveBeenCalled();
  expect(fx.deleteUser).not.toHaveBeenCalled();
});
it('lists pending invitations without their bearer links and revokes the selected invitation',async()=>{
  fx.getInvitationList.mockResolvedValue({data:[{id:'one',emailAddress:'a@example.test',createdAt:100,url:'https://example.test/secret'}],totalCount:21});
  const response=await fetch(url+'/invitations?page=2',{headers:{'test-role':'ADMIN'}});
  expect(await response.json()).toEqual({items:[{id:'one',email:'a@example.test',createdAt:100}],total:21});
  expect(fx.getInvitationList).toHaveBeenCalledWith({status:'pending',limit:20,offset:20});
  expect((await post('/invitations/one/revoke',{})).status).toBe(204);
  expect(fx.revokeInvitation).toHaveBeenCalledWith('one');
});
it('returns a link only when manual delivery is selected', async () => {
  fx.createInvitation.mockResolvedValue({ url: 'https://example.test/ticket' });
  for (const delivery of ['email', 'link']) {
    const res = await post('/invitations', { email: 'a@example.test', delivery });
    expect(await res.json()).toEqual({
      link: delivery === 'email' ? null : 'https://example.test/ticket',
    });
    expect(fx.createInvitation).toHaveBeenLastCalledWith({
      emailAddress: 'a@example.test',
      notify: delivery === 'email',
      expiresInDays: 7,
    });
  }
});
it('creates an identity and its local profile, rejecting injected roles', async () => {
  fx.createUser.mockResolvedValue({ id: 'new' });
  const input = { name: 'Ana Silva', email: 'ana@example.test' };
  expect((await post('/members', { ...input, role: 'ADMIN' })).status).toBe(400);
  expect((await post('/members', input)).status).toBe(204);
  expect(fx.syncLocalUser).toHaveBeenCalledWith('new', { ...input, imageUrl: null });
});
it('blocks self deletion, protected accounts and a mismatched email', async () => {
  expect((await post('/members/owner/remove', { email: 'a@example.test' })).status).toBe(400);
  for (const [role, email] of [
    ['ADMIN', 'a@example.test'],
    ['MANAGER', 'other@example.test'],
  ]) {
    fx.findUnique.mockResolvedValueOnce({ role: 'ADMIN' }).mockResolvedValueOnce({ role, email });
    expect((await post('/members/staff/remove', { email: 'a@example.test' })).status).toBe(409);
  }
  expect(fx.deleteUser).not.toHaveBeenCalled();
});
it('deletes the confirmed Clerk account and retains a deactivated CRM profile', async () => {
  fx.findUnique
    .mockResolvedValueOnce({ role: 'ADMIN' })
    .mockResolvedValueOnce({
      id: 'staff',
      role: 'MANAGER',
      email: 'a@example.test',
      clerkId: 'clerk-person',
    });
  expect((await post('/members/staff/remove', { email: 'a@example.test' })).status).toBe(204);
  expect(fx.deleteUser).toHaveBeenCalledWith('clerk-person');
  expect(fx.deactivateLocalUser).toHaveBeenCalledWith('clerk-person');
});
