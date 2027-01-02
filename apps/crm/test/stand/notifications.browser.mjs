import { expect } from '@playwright/test';

function tools({ p, button, origin }) {
  const bell = button('Alertas');
  const panel = p.locator('.alerts-panel');
  const tab = (index) => panel.getByRole('tab').nth(index);
  const use = (el) => (p.viewportSize().width < 768 ? el.tap() : el.click());
  const source = async () => {
    const r = await p.request.get(origin + '/api/notifications', { maxRedirects: 0 });
    expect(r.headers()['x-anm-preview']).toBe('stand-test');
    expect(r.ok()).toBe(true);
    return r.json();
  };
  const open = async () => {
    await use(bell);
    await expect(panel).toBeVisible();
    await expect(button('Atualizar alertas')).toBeEnabled();
    await expect(panel.locator('.inbox-view')).toBeVisible();
  };
  const close = async () => {
    await p.keyboard.press('Escape');
    await expect(panel).not.toBeVisible();
    await expect(bell).toBeFocused();
  };
  const check = async (data) => {
    const a = data.alerts;
    const tasks = new Set([...a.dueItems, ...a.reminderItems].map((item) => item.id)).size;
    const stock = a.stockAged + a.draftVehicles;
    const unread = data.contacts.unread;
    const badge = bell.locator('.signal-count');
    if (tasks || unread) await expect(badge).toHaveText(String(tasks + unread));
    else await expect(badge).toHaveCount(0);
    await expect(bell).toHaveAccessibleDescription(
      new RegExp(unread + ' aviso.*' + tasks + ' tarefa.*' + stock + ' viatura'),
    );
    for (const [index, n] of [unread, tasks, stock].entries())
      if (n) await expect(tab(index)).toContainText(String(n));
  };
  return { bell, panel, tab, use, source, open, close, check };
}

export async function notificationWalk(env) {
  const { p, go, shot, button } = env;
  const { bell, panel, tab, use, source, open, close, check } = tools(env);
  const width = p.viewportSize().width;
  const team = [390, 1024].includes(width);
  if (width === 1024) await p.setViewportSize({ width, height: 600 });
  await go(team ? '/__stand/comercial' : '/__stand/gestao');
  const data = await source();
  await open();
  await check(data);
  expect(data.contacts.items.length).toBeGreaterThan(0);
  await expect(tab(0)).toHaveAttribute('aria-selected', 'true');
  const contacts = panel.locator('.contacts li');
  await expect(contacts).toHaveCount(data.contacts.items.length);
  await shot('pedidos');
  const first = data.contacts.items[0];
  const target = contacts.first().locator('.actions a');
  expect(first.opportunityId).toBeTruthy();
  const url = '/oportunidades?id=' + first.opportunityId;
  await expect(target).toHaveAttribute('href', url);
  await use(target);
  await p.waitForURL(env.origin + url);
  await expect(p.locator('main')).toContainText(first.name);
  await expect(panel).toHaveCount(0);
  expect((await source()).contacts.unread).toBe(data.contacts.unread);
  await p.goBack();
  await expect(bell).toBeVisible();
  await open();
  await tab(0).focus();
  await p.keyboard.press('ArrowRight');
  await expect(tab(1)).toBeFocused();
  const rows = panel.locator('.notice-row.task');
  const tasks = new Map(
    [...data.alerts.dueItems, ...data.alerts.reminderItems].map((item) => [item.id, item]),
  );
  await expect(rows).toHaveCount(tasks.size);
  const calls = [...tasks.values()].filter((item) => item.opportunityId);
  const selected = calls.find((item) => item.overdue) ?? calls[0];
  expect(selected).toBeTruthy();
  if (team) {
    await expect(rows.filter({ hasText: 'Ligar para confirmar a retoma' })).toHaveCount(0);
    expect(JSON.stringify(data.recent)).not.toContain('Verificar os documentos da entrega');
  } else {
    const both = rows.filter({ hasText: 'Confirmar entrada da financeira' });
    await expect(both).toHaveCount(1);
    await expect(both).toContainText('Lembrete de hoje');
    await expect(both).toContainText('16:30');
  }
  await expect(rows.first()).toContainText('Em atraso');
  await expect(panel).not.toContainText(/IN_PROGRESS|TODO|DELIVERED|undefined/);
  await shot('agenda');
  await use(button('Atualizar alertas'));
  await expect(button('Atualizar alertas')).toBeEnabled();
  await expect(tab(1)).toHaveAttribute('aria-selected', 'true');
  const line = rows.filter({ hasText: selected.label });
  const taskHref = '/tarefas/' + selected.id + '/editar';
  await expect(line.locator('.entry')).toHaveAttribute('href', taskHref);
  const linked = '/oportunidades?id=' + selected.opportunityId;
  await expect(line.locator('.source')).toHaveAttribute('href', linked);
  await use(line.locator('.source'));
  await p.waitForURL(env.origin + linked);
  await expect(p.locator('main')).toContainText(selected.label);
  await open();
  await use(tab(1));
  await use(line.locator('.entry'));
  await p.waitForURL(env.origin + taskHref);
  await expect(p.locator('main [name=title]')).toHaveValue(selected.label);
  if (!team) {
    await open();
    await use(tab(1));
    const docs = [...tasks.values()].find((item) => item.saleId);
    expect(docs).toBeTruthy();
    const sale = '/vendas/' + docs.saleId + '#documentos';
    await use(rows.filter({ hasText: docs.label }).locator('.source'));
    await p.waitForURL(env.origin + sale);
    await expect(p.locator('#documentos')).toBeInViewport();
    await shot('documentos');
  }
  await open();
  await use(tab(2));
  await expect(panel).toContainText('Fora da contagem');
  await expect(panel.locator('.notice-row')).toHaveCount(
    data.alerts.stockAged + data.alerts.draftVehicles,
  );
  await shot('stock');
  const old = data.alerts.stockItems[0];
  await use(panel.locator('.notice-row').filter({ hasText: old.plate }).locator('.entry'));
  await p.waitForURL(env.origin + '/viaturas/' + old.id);
  await expect(p.locator('main')).toContainText(old.plate);
  await open();
  await tab(0).focus();
  await p.keyboard.press('End');
  await expect(tab(3)).toBeFocused();
  await expect(panel.locator('.activity-row')).toHaveCount(data.recent.length);
  await expect(panel).not.toContainText(/IN_PROGRESS|TODO|DELIVERED|undefined/);
  await shot('atividade');
  const hrefs = await panel
    .locator('a.activity-row')
    .evaluateAll((nodes) => nodes.map((node) => node.getAttribute('href')));
  await use(panel.getByRole('link', { name: 'Ver diário' }));
  await p.waitForURL(env.origin + '/atividade');
  await expect(p.locator('main')).not.toContainText(/IN_PROGRESS|TODO|DELIVERED|undefined/);
  for (const href of hrefs)
    await expect(p.locator('main a[href="' + href + '"]').first()).toBeAttached();
  await shot('diario');
  await open();
  await close();
}

export async function notificationResilience(env) {
  const { p, go, shot, button } = env;
  const { bell, panel, tab, use, source, open, close, check } = tools(env);
  await go('/__stand/gestao');
  const actual = await source();
  const initial = actual.contacts.items[0];
  const empty = {
    total: 0,
    contacts: { items: [], unread: 0 },
    alerts: {
      dueItems: [],
      reminderItems: [],
      stockItems: [],
      draftItems: [],
      stockAged: 0,
      draftVehicles: 0,
      tasksDueOrOverdue: 0,
      remindersToday: 0,
    },
    recent: [],
  };
  const onlyStock = {
    ...empty,
    alerts: { ...empty.alerts, stockAged: 1, stockItems: actual.alerts.stockItems.slice(0, 1) },
    total: 1,
  };
  let response = null;
  let status = 200;
  let notifications = 0;
  let release, started;
  let paused = null;
  const endpoint = (url) => url.pathname === '/api/notifications';
  await p.route(endpoint, async (route) => {
    notifications++;
    if (paused) {
      const hold = paused;
      paused = null;
      started();
      await hold;
      return route.fulfill({ json: empty }).catch(() => {});
    }
    if (status !== 200) return route.fulfill({ status, json: { error: 'Sem acesso' } });
    if (response) return route.fulfill({ json: response });
    return route.fallback();
  });
  const refresh = async () => {
    const before = notifications;
    await use(button('Atualizar alertas'));
    await expect.poll(() => notifications).toBeGreaterThan(before);
    await expect(button('Atualizar alertas')).toBeEnabled();
  };
  await open();
  await check(actual);
  status = 503;
  await refresh();
  await expect(panel).toContainText('Não foi possível atualizar os alertas');
  await expect(panel).toContainText(initial.name);
  await shot('sem-resposta');
  status = 403;
  await refresh();
  await expect(panel).not.toContainText(initial.name);
  await expect(bell.locator('.signal-count')).toHaveCount(0);
  await expect(panel.locator('.contacts')).toHaveCount(0);
  await shot('sem-acesso');
  status = 200;
  response = empty;
  await use(button('Tentar novamente'));
  await expect(panel).toContainText('Sem avisos de pedidos por ver');
  await expect(bell.locator('.signal-dot')).toHaveCount(0);
  await shot('sem-avisos');
  response = onlyStock;
  await refresh();
  await check(onlyStock);
  await expect(bell.locator('.signal-dot')).toHaveCount(1);
  await close();
  await open();
  await expect(tab(2)).toHaveAttribute('aria-selected', 'true');
  await shot('so-stock');
  response = {
    ...actual,
    recent: [
      { ...actual.recent[0], message: 'Estado alterado: IN_PROGRESS → TODO (Fotografar o Golf)' },
    ],
  };
  const num = notifications;
  await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect.poll(() => notifications).toBeGreaterThan(num);
  await check(actual);
  await expect(tab(2)).toHaveAttribute('aria-selected', 'true');
  await use(tab(3));
  await expect(panel).toContainText('Voltou a pôr «Fotografar o Golf» em «A fazer»');
  await expect(panel).not.toContainText('IN_PROGRESS');
  await shot('transicao');
  const before = new Promise((done) => (started = done));
  paused = new Promise((done) => (release = done));
  await use(button('Atualizar alertas'));
  await before;
  try {
    await expect(button('Atualizar alertas')).toBeDisabled();
    await close();
    await open();
    await check(actual);
  } finally {
    release();
  }
  await p.waitForTimeout(300);
  await check(actual);
  await close();
}

export async function notificationSafety(env) {
  const { p, go, shot, button } = env;
  const { panel, use, open, close, source } = tools(env);
  await go('/viaturas/vehicle000002/vender');
  const price = p.locator('input[name=salePrice]').first();
  await price.fill('23280,25');
  await price.blur();
  const value = await price.inputValue();
  expect(value).toMatch(/23\s*280,25/);
  // The mobile header follows the scroll direction to leave space for the amount.
  if (p.viewportSize().width < 768) {
    await p.waitForTimeout(300);
    await p.evaluate(() => scrollBy({ top: -110, behavior: 'instant' }));
    await expect(button('Alertas')).toBeInViewport({ ratio: 1 });
  }
  const post = [];
  p.on('request', (req) => {
    if (req.method() === 'POST') post.push(new URL(req.url()).pathname);
  });
  await open();
  const row = panel.locator('.contacts li').first();
  let deletions = 0;
  await p.route('**/api/notifications/contacts/*', (route) => {
    if (route.request().method() === 'DELETE') deletions++;
    return route.abort();
  });
  await use(row.getByRole('button', { name: /Mais ações/ }));
  await use(row.getByRole('button', { name: /Eliminar aviso/ }));
  const ask = p.getByRole('dialog', { name: /Eliminar aviso para toda a equipa/ });
  await expect(ask).toBeVisible();
  await shot('confirmar-remocao');
  await p.keyboard.press('Escape');
  await expect(ask).not.toBeVisible();
  await expect(panel).toBeVisible();
  expect(deletions).toBe(0);
  await close();
  await open();
  const count = (await source()).contacts.unread;
  await use(row.locator('.actions a'));
  await expect(button('Ficar na página')).toBeVisible();
  await use(button('Ficar na página'));
  await expect(p).toHaveURL(/vehicle000002\/vender$/);
  await expect(price).toHaveValue(value);
  expect(post).toEqual([]);
  expect((await source()).contacts.unread).toBe(count);
  await shot('mantida');
}

export async function notificationSeen(env) {
  const { p, go, shot } = env;
  const { panel, use, open, source, check } = tools(env);
  await go('/__stand/comercial');
  const beforeOther = await source();
  await go('/__stand/gestao');
  const before = await source();
  const initial = before.contacts.items.find((x) =>
    beforeOther.contacts.items.some((y) => y.id === x.id),
  );
  expect(initial).toBeTruthy();
  await open();
  const first = panel.locator('.contacts li').filter({ hasText: initial.name });
  const used = first.locator('.seen');
  const post = [];
  let fail = true;
  await p.route('**/api/notifications/contacts/*/seen', async (r) => {
    post.push(r.request().method());
    if (fail) return r.fulfill({ status: 503, json: { error: 'Sem resposta' } });
    return r.fallback();
  });
  await use(used);
  await expect(panel).toContainText('Não foi possível marcar o aviso como visto');
  await expect(first).toHaveCount(1);
  expect((await source()).contacts.unread).toBe(before.contacts.unread);
  fail = false;
  await used.focus();
  await p.keyboard.press('Enter');
  await expect(first).toHaveCount(0);
  await expect(panel.locator('.contacts a:focus')).toHaveCount(1);
  expect(post).toEqual(['POST', 'POST']);
  const after = await source();
  expect(after.contacts.unread).toBe(before.contacts.unread - 1);
  await check(after);
  await shot('visto');
  await go('/__stand/comercial');
  await open();
  const other = await source();
  expect(other.contacts.unread).toBe(beforeOther.contacts.unread);
  await expect(first).toHaveCount(1);
  await check(other);
  await shot('outra-pessoa');
}
