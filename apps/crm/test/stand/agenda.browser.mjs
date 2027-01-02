import { expect } from '@playwright/test';

const actionTitle = 'Enviar proposta revista';
const lookup = (p) =>
  p.locator('[data-task-id]').filter({ has: p.locator('h3').filter({ hasText: actionTitle }) });
const dialog = (p) => p.getByRole('dialog').filter({ visible: true });
const submit = (p) => p.getByRole('button', { name: 'Guardar prazo', exact: true });

// Chrome reports a different clientWidth for text inputs than WebKit. Measure
// the rendered date guide and the actual content box, including calendar space.
async function checkDateWidth(p) {
  const date = p.locator('.task-when input[name=dueDate]');
  await expect(date).toHaveValue(/^\d{2}\s*\/\s*\d{2}\s*\/\s*\d{4}$/);
  const result = await date.evaluate((input) => {
    const guide = input.parentElement.querySelector('.entry-guide');
    const picker = input.parentElement.querySelector('.date-trigger').getBoundingClientRect();
    const style = getComputedStyle(input);
    const room =
      input.getBoundingClientRect().width -
      [style.paddingLeft, style.paddingRight, style.borderLeftWidth, style.borderRightWidth].reduce(
        (sum, size) => sum + parseFloat(size),
        0,
      );
    const text = guide.getBoundingClientRect();
    return {
      date: guide.textContent.replace(/\s/g, '') === input.value.replace(/\s/g, ''),
      clear: text.width <= room && text.right <= picker.left && input.scrollLeft === 0,
      touch: picker.width >= 44 && picker.height >= 44,
    };
  });
  expect(result).toEqual({ date: true, clear: true, touch: true });
}

export async function proveSchedule({ p, go, shot, button }) {
  await go('/tarefas');
  const row = lookup(p),
    when = row.locator('.when');
  await expect(when).toContainText('14:00');
  await when.click();
  await button('Amanhã').click();
  const pane = dialog(p),
    time = pane.locator('input[name=dueTime]');
  await expect(time).toHaveValue('14:00');
  await checkDateWidth(p);
  await time.fill('15:05');
  await shot('dia-proposto');
  const path = '**/tarefas/*/prazo';
  // A stale actor can no longer overwrite the day, a reminder or a new owner.
  await p.route(
    path,
    (r) =>
      r.fulfill({ status: 409, json: { error: 'A tarefa mudou entretanto. Atualize a agenda.' } }),
    { times: 1 },
  );
  await submit(p).click();
  await expect(pane).toContainText('mudou entretanto');
  await expect(when).toContainText('14:00');
  await shot('conflito');
  await button('Atualizar agenda').click();
  await expect(pane).toHaveCount(0);
  await expect(when).toBeFocused();
  await when.press('Enter');
  await button('Amanhã').click();
  await time.fill('15:05');
  await p.route(path, (r) => r.fulfill({ status: 400, json: { error: 'Verifique os dados.' } }), {
    times: 1,
  });
  await submit(p).click();
  await expect(time).toHaveValue('15:05');
  await expect(submit(p)).toBeEnabled();
  await shot('prazo-recusado');
  const request = p.waitForRequest((r) => r.method() === 'PATCH' && r.url().endsWith('/prazo'));
  await submit(p).click();
  expect(Object.keys((await request).postDataJSON()).sort()).toEqual([
    'dueDate',
    'dueTime',
    'expectedVersion',
  ]);
  await expect(pane).toHaveCount(0);
  await expect(when).toContainText('15:05');
  await expect(when).toBeFocused();
  await shot('reagendado');
  await go('/tarefas');
  await expect(when).toContainText('15:05');
  await when.click();
  await button('Hoje').click();
  await time.fill('14:00');
  await submit(p).click();
  await expect(pane).toHaveCount(0);
  await expect(when).toContainText('14:00');
  await go('/dashboard');
  await expect(p.locator('.appointment').filter({ hasText: actionTitle })).toContainText('14:00');
}

export async function completeTask({ p, go, button, shot }) {
  await go('/tarefas');
  const row = lookup(p),
    check = row.locator('.finish'),
    status = row.locator('select');
  await expect(status).toHaveValue('TODO');
  await row.scrollIntoViewIfNeeded();
  const badge = p.locator('a.nav-item[href$="/tarefas"] .nav-badge');
  const pending = p.locator('.agenda-title .count');
  const before = Number.parseInt(await pending.innerText(), 10);
  expect(before).toBeGreaterThan(1);
  const verifyOpen = async (count) => {
    await expect(pending).toBeVisible();
    await expect(pending).toHaveText(count + ' por concluir');
    await expect(badge).toHaveText(count + ' por concluir');
  };
  await verifyOpen(before);
  const path = '**/tarefas/*/move';
  let sent = 0;
  p.on('request', (req) => {
    if (req.method() === 'PATCH' && req.url().endsWith('/move')) sent++;
  });
  const initial = await check.boundingBox();
  expect(initial.width).toBeGreaterThanOrEqual(44);
  expect(initial.height).toBeGreaterThanOrEqual(44);
  await p.mouse.move(initial.x + initial.width / 2, initial.y + initial.height / 2);
  await p.mouse.down();
  await shot('pressao');
  await p.mouse.move(2, initial.y - 26, { steps: 10 });
  await p.mouse.up();
  await shot('cancelado');
  expect(sent).toBe(0);
  await p.route(path, (r) => r.fulfill({ status: 403, json: {} }), { times: 1 });
  await check.press('Enter');
  await expect(p.locator('.board-feedback')).toContainText('recusada');
  await expect(status).toHaveValue('TODO');
  await expect(check).toBeFocused();
  await shot('recusada');
  let release;
  const wait = new Promise((resolve) => {
    release = resolve;
  });
  await p.route(
    path,
    async (r) => {
      await wait;
      await r.continue();
    },
    { times: 1 },
  );
  try {
    if (p.viewportSize().width < 768) await check.tap();
    else await check.press('Space');
    await expect(row.locator('.task-card')).toHaveAttribute('aria-busy', 'true');
    await expect(status).toHaveValue('TODO');
    await expect(check).toBeDisabled();
    await expect(check.locator('.saving-icon')).toBeVisible();
    const appearance = await row.evaluate((item) => {
      const text = item.querySelector('h3 a'),
        r = text.getBoundingClientRect();
      const stacked = document.elementsFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      const cover = getComputedStyle(item.querySelector('.task-card'), '::before');
      const selects = [...document.querySelectorAll('.status-control select,.mine select')];
      return {
        visible: stacked[0] === text && Number(cover.zIndex) < 0,
        duplicates: selects.filter((el) => getComputedStyle(el).opacity !== '0').length,
      };
    });
    expect(appearance).toEqual({ visible: true, duplicates: 0 });
    await shot('a-confirmar');
    await expect(p.locator('[data-sonner-toast][data-type=error]')).toHaveCount(0);
  } finally {
    release();
  }
  await expect(status).toHaveValue('DONE');
  const undo = button('Desfazer');
  await expect(undo).toBeVisible();
  const hit = await undo.boundingBox();
  expect(hit.height).toBeGreaterThanOrEqual(44);
  await expect(p.locator('[data-sonner-toast][data-visible="true"]')).toHaveCount(1);
  await verifyOpen(before - 1);
  await shot('confirmada');
  if (p.viewportSize().width > 1000) {
    await p.keyboard.press('Alt+t');
    for (let i = 0; i < 5 && !(await undo.evaluate((el) => document.activeElement === el)); i++)
      await p.keyboard.press('Tab');
    await expect(undo).toBeFocused();
    await shot('desfazer-foco');
    await undo.press('Enter');
  } else await undo.tap();
  await expect(status).toHaveValue('TODO');
  await expect(row.locator('.task-card')).toHaveAttribute('aria-busy', 'false');
  await expect(button('Quadro')).toBeEnabled();
  expect(sent).toBe(3);
  await expect(p.getByText('Tarefa reaberta.', { exact: true })).toBeVisible();
  await verifyOpen(before);
  await shot('reaberta');
  await go('/tarefas');
  await expect(status).toHaveValue('TODO');
  await p.route(
    path,
    async (r) => {
      const reply = await r.fetch();
      expect(reply.ok()).toBe(true);
      await r.fulfill({ status: 503, json: {} });
    },
    { times: 1 },
  );
  await check.click();
  await expect(p.locator('.board-feedback')).toContainText('atualizado', { timeout: 15000 });
  await expect(status).toHaveValue('DONE');
  await shot('reconciliada');
  await check.click();
  await expect(status).toHaveValue('TODO');
  await expect(button('Quadro')).toBeEnabled();
  await go('/tarefas?vista=quadro');
  await expect(status).toBeVisible();
  await expect(status).toHaveValue('TODO');
}

export async function taskFilters({ p, go, shot, button }) {
  await go('/tarefas');
  const actor = p.getByRole('combobox', { name: 'Tarefas visíveis' });
  await actor.selectOption('general');
  await expect(p).toHaveURL(/scope=general/);
  await expect(p.locator('.agenda')).toContainText('Pedir a segunda chave');
  await expect(p.locator('.agenda')).not.toContainText(actionTitle);
  await shot('gerais');
  await actor.selectOption('mine');
  await expect(p).toHaveURL(/scope=mine/);
  await expect(p.locator('.agenda')).not.toContainText('Pedir a segunda chave');
  await expect(p.locator('.agenda')).toContainText(actionTitle);
  await button('Pesquisar e filtrar tarefas').click();
  const field = p.getByRole('searchbox', { name: 'Pesquisar tarefas' });
  await field.fill('proposta revista');
  await field.press('Enter');
  await expect(p.locator('.agenda [data-task-id]')).toHaveCount(1);
  await button('Quadro').click();
  await expect(p.locator('.task-board')).toBeVisible();
  await expect(lookup(p)).toBeVisible();
  await shot('filtrada');
  const here = p.url();
  await lookup(p).locator('.edit-task').click();
  await expect(p.locator('[name=title]')).toHaveValue(actionTitle);
  await p.locator('.context-back:visible').first().click();
  await expect(p).toHaveURL(here);
  await expect(lookup(p)).toBeVisible();
  await button('Prazos').click();
  await expect(p.locator('.agenda')).toBeVisible();
  await button('Limpar pesquisa e filtros').click();
  await expect(p).toHaveURL(/tarefas$/);
}

// Prove that the board honours the actor, leaves the generated occurrence
// alone when reopening, and does not create it twice on reconfirmation.
export async function repeatAppointment({ p, go, button, shot }) {
  const title = 'Rever anúncios das viaturas de retoma ' + Date.now().toString().slice(-5);
  await go('/tarefas?scope=mine&showScheduled=true');
  const here = p.url();
  await p.getByRole('link', { name: 'Nova tarefa', exact: true }).click();
  await expect(p.locator('[name=title]')).toBeEditable();
  await expect(p.locator('a').filter({ hasText: 'Cancelar' })).toHaveAttribute(
    'href',
    '/tarefas?scope=mine&showScheduled=true',
  );
  await p.locator('[name=title]').fill(title);
  await expect(p.locator('.visibility')).toContainText('Só aparece na tua agenda');
  await button('Hoje').click();
  const hour = p.locator('input[name=dueTime]');
  await hour.fill('18:20');
  await button('Sem prazo').click();
  await expect(hour).toBeDisabled();
  await button('Hoje').click();
  await expect(hour).toHaveValue('18:20');
  const more = p.locator('button.more');
  await more.click();
  await p.locator('select[name=recurrence]').selectOption('WEEKLY');
  await expect(button('Sem prazo')).toHaveCount(0);
  await p
    .locator('textarea[name=description]')
    .fill('Confirmar fotografia de capa e dados da viatura.');
  await checkDateWidth(p);
  await shot('repetir');
  const submit = button('Criar tarefa');
  await submit.click();
  await expect(p).toHaveURL(here);
  const selected = p.locator('[data-task-id]').filter({ hasText: title });
  await expect(selected).toHaveCount(1);
  const id = await selected.getAttribute('data-task-id');
  const parent = p.locator('[data-task-id="' + id + '"]');
  const child = p
    .locator('[data-task-id]:not([data-task-id="' + id + '"])')
    .filter({ hasText: title });
  await expect(parent.locator('.when')).toContainText('18:20');
  await parent.locator('.finish').click();
  await expect(parent.locator('select')).toHaveValue('DONE');
  await expect(child).toHaveCount(1);
  await expect(child).toContainText('18:20');
  const nextId = await child.getAttribute('data-task-id');
  await shot('confirmada-recorrente');
  await go('/tarefas/' + nextId + '/editar');
  await expect(hour).toHaveValue('18:20');
  await expect(p.locator('textarea[name=description]')).toHaveValue(
    'Confirmar fotografia de capa e dados da viatura.',
  );
  await checkDateWidth(p);
  await shot('proxima-ocorrencia');
  await go('/tarefas?scope=mine&showScheduled=true');
  await parent.locator('.finish').click();
  await expect(dialog(p)).toContainText('mantém-se');
  await shot('decidir-recorrencia');
  await button('Voltar').click();
  await expect(parent.locator('select')).toHaveValue('DONE');
  await parent.locator('.finish').press('Enter');
  await button('Reabrir').click();
  await expect(parent.locator('select')).toHaveValue('TODO');
  await expect(child).toHaveAttribute('data-task-id', nextId);
  await parent.locator('.finish').click();
  await expect(parent.locator('select')).toHaveValue('DONE');
  await go('/tarefas?scope=mine&showScheduled=true');
  await expect(child).toHaveCount(1);
  await expect(child).toHaveAttribute('data-task-id', nextId);
  await go('/__stand/comercial');
  await go('/tarefas?scope=all&showScheduled=true');
  await expect(p.locator('main')).not.toContainText(title);
  await expect(p.locator('main')).not.toContainText(
    'Confirmar fotografia de capa e dados da viatura.',
  );
  const blocked = await go('/tarefas/' + nextId + '/editar');
  expect([403, 404]).toContain(blocked);
  await expect(p.locator('main')).not.toContainText(title);
}
export async function generalShift({ p, go, shot, button }) {
  const title =
    'Conferir a pressão dos pneus nas viaturas de exposição ' + Date.now().toString().slice(-5);
  await go('/tarefas?scope=general&vista=quadro');
  const here = p.url();
  await p.getByRole('link', { name: 'Nova tarefa', exact: true }).click();
  await p.locator('[name=title]').fill(title);
  await p.locator('select[name=assigneeId]').selectOption('');
  await expect(p.locator('.visibility')).toContainText('Todos na equipa');
  await p.locator('select[name=priority]').selectOption('LOW');
  await expect(p.locator('input[name=dueTime]')).toBeDisabled();
  await shot('criar-geral');
  await button('Criar tarefa').click();
  await expect(p).toHaveURL(here);
  const row = p.locator('[data-task-id]').filter({ hasText: title });
  await expect(row).toHaveCount(1);
  await row.locator('.edit-task').click();
  await expect(p.locator('select[name=assigneeId]')).toHaveValue('');
  await expect(p.locator('select[name=priority]')).toHaveValue('LOW');
  await expect(p.locator('input[name=dueTime]')).toBeDisabled();
  await button('Hoje').click();
  await button('Guardar alterações').click();
  await expect(p).toHaveURL(here);
  await expect(row).toContainText('Sem hora');
  await go('/__stand/comercial');
  await go('/tarefas?scope=general');
  await expect(row).toHaveCount(1);
  await row.locator('select').selectOption('IN_PROGRESS');
  await expect(row.locator('select')).toHaveValue('IN_PROGRESS');
  await expect(button('Quadro')).toBeEnabled();
  await go('/tarefas?scope=mine');
  await expect(row).toHaveCount(0);
  await go('/__stand/gestao');
  await go('/tarefas?scope=general');
  await expect(row.locator('select')).toHaveValue('IN_PROGRESS');
  await row.scrollIntoViewIfNeeded();
  await shot('geral-em-curso');
}

export async function quickAppointment({ p, go, button, shot, origin }) {
  const title = 'Montar pneus para o ensaio ' + Date.now().toString().slice(-5);
  const touch = p.viewportSize().width < 768;
  const hit = (el) => (touch ? el.tap() : el.click());
  await go('/viaturas/vehicle000002/vender');
  const location = p.url();
  const price = p.locator('main [name=salePrice]');
  await price.fill('23280,25');
  await price.blur();
  const value = await price.inputValue();
  const open = async () => {
    await hit(button('Criar'));
    await hit(button('Nova tarefa rápida'));
  };
  await open();
  const panel = p.locator('.qt-panel');
  await expect(panel).toBeVisible();
  await expect(touch ? panel : panel.locator('.qt-input')).toBeFocused();
  if (touch) {
    await p.keyboard.press('Tab');
    await expect(panel.locator(':focus')).toHaveCount(1);
    await p.keyboard.press('Escape');
    await expect(button('Criar')).toBeFocused();
    await open();
    await expect(panel).toBeFocused();
  }
  await expect(panel.locator('.qt-row').first()).toBeVisible();
  const metrics = await panel.evaluate((el) => {
    const style = getComputedStyle(el.querySelector('.qt-input'));
    const bg = getComputedStyle(el.querySelector('.qt-entry'));
    const submit = el.querySelector('.qt-submit').getBoundingClientRect();
    return {
      field: style.backgroundColor,
      box: bg.backgroundColor,
      panel: getComputedStyle(el).backgroundColor,
      width: submit.width,
      height: submit.height,
    };
  });
  expect(metrics.box).not.toBe(metrics.panel);
  // A transformed parent can leave a subpixel residue of 0.000008 CSS px.
  for (const extent of [metrics.width, metrics.height])
    expect(extent).toBeGreaterThanOrEqual(44 - 0.001);
  await p.locator('.qt-input').fill(title);
  await panel.locator('.qt-detail').first().click();
  await panel.getByRole('button', { name: 'Amanhã' }).click();
  const manual = panel.locator('.qt-date-input');
  await expect(manual).toBeVisible();
  await expect(manual).not.toHaveValue('');
  await manual.selectText();
  await manual.pressSequentially('15012037');
  await expect(manual).toHaveValue(/15.*01.*2037/);
  await panel.getByRole('button', { name: 'Hoje', exact: true }).click();
  const todayInput = await manual.inputValue();
  expect(todayInput).toMatch(/\d{2}.*\d{2}.*\d{4}/);
  await panel.getByRole('button', { name: 'Amanhã' }).click();
  await expect(manual).toBeVisible();
  await expect(manual).not.toHaveValue(todayInput);
  const hour = panel.locator('[type=time]');
  await hour.fill('15:30');
  await expect
    .poll(() =>
      hour.evaluate((el) => {
        const panel = el.closest('.qt-drawer>div').getBoundingClientRect();
        const box = el.getBoundingClientRect();
        return panel.right - box.right;
      }),
    )
    .toBeGreaterThanOrEqual(3);
  await shot('escolher-hora');
  await panel.locator('.qt-detail').nth(1).click();
  await panel.getByRole('button', { name: 'Alta', exact: true }).click();
  await panel.locator('.qt-detail').last().click();
  await panel.locator('select').selectOption('');
  await expect(panel).toContainText('equipa');
  await shot('geral');
  const expand = panel.locator('.qt-expand');
  await hit(expand);
  const d = p.locator('dialog.task-dialog');
  await expect(d).toBeVisible();
  const subject = d.locator('[name=title]');
  await expect(subject).toBeFocused();
  await expect(subject).toHaveValue(title);
  await expect(d.locator('[name=dueTime]')).toHaveValue('15:30');
  await expect(d.locator('[name=priority]')).toHaveValue('HIGH');
  await expect(d.locator('[name=assigneeId]')).toHaveValue('');
  await expect(d.getByRole('button', { name: 'Amanhã' })).toHaveAttribute('aria-pressed', 'true');
  expect(await d.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThan(2);
  expect(await subject.evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThan(2);
  await shot('detalhes');
  await p.keyboard.press('Escape');
  await expect(d).toHaveCount(0);
  await expect(panel).toBeVisible();
  await expect(panel.locator('.qt-input')).toHaveValue(title);
  await expect(expand).toBeFocused();
  await hit(expand);
  await d.locator('[name=description]').fill('Guardar as rodas de inverno.');
  await d.getByRole('button', { name: 'Cancelar', exact: true }).click();
  const protect = p.locator('dialog[data-protect-edits][open]');
  await expect(protect.getByRole('button', { name: 'Continuar a editar' })).toBeFocused();
  await p.keyboard.press('Enter');
  await expect(protect).toHaveCount(0);
  await expect(d).toBeVisible();
  await expect(d.locator('[name=description]')).toHaveValue('Guardar as rodas de inverno.');
  await d.locator('select[name=assigneeId]').selectOption({ label: 'Laura Matos' });
  const create = p.waitForRequest(
    (r) => r.method() === 'POST' && r.url().startsWith(origin + '/tarefas/nova'),
  );
  await d.getByRole('button', { name: 'Criar tarefa', exact: true }).click();
  expect((await create).url()).not.toContain(title);
  await expect(d).toHaveCount(0, { timeout: 15000 });
  await expect(p).toHaveURL(location);
  await expect(price).toHaveValue(value);
  await expect(panel.locator('.qt-input')).toHaveValue('');
  const row = panel.locator('.qt-row').filter({ hasText: title });
  await expect(row).toHaveCount(1);
  await expect(row).toContainText('15:30');
  await expect(row).toContainText('Para mim');
  await expect(row).toContainText('Alta');
  await row.scrollIntoViewIfNeeded();
  await shot('guardada');
  const path = '**/tarefas/*/move';
  const finish = row.locator('.qt-done');
  await p.route(path, (r) => r.fulfill({ status: 409, json: {} }), { times: 1 });
  await hit(finish);
  await expect(panel.locator('.qt-outcome')).toContainText('mudou entretanto');
  await expect(row).toHaveCount(1);
  await shot('recusada');
  let finishSave;
  const wait = new Promise((resolve) => {
    finishSave = resolve;
  });
  await p.route(
    path,
    async (r) => {
      await wait;
      await r.continue();
    },
    { times: 1 },
  );
  try {
    await hit(finish);
    await expect(row).toHaveAttribute('aria-busy', 'true');
    await expect(row.locator('.qt-done .qt-spinner')).toBeVisible();
    await expect(row).not.toHaveClass(/complete/);
    await shot('a-guardar');
  } finally {
    finishSave();
  }
  await expect(row).toHaveCount(0);
  await expect(panel.locator('.qt-outcome')).toContainText('Concluída');
  await shot('concluida');
  await hit(panel.getByRole('button', { name: 'Desfazer' }));
  await expect(row).toHaveCount(1);
  await expect(panel.locator('.qt-outcome')).toContainText('reaberta');
  await row.scrollIntoViewIfNeeded();
  await hit(row.locator('.qt-state'));
  await expect(row.locator('.qt-state')).toHaveAttribute('aria-pressed', 'true');
  await expect(row).toContainText('Em curso');
  await shot('iniciada');
  await panel.locator('.qt-close').click();
  await expect(panel).not.toBeVisible();
  await expect(p).toHaveURL(location);
  await expect(price).toHaveValue(value);
  await shot('venda-intacta');
  await open();
  await expect(row).toHaveCount(1);
  await expect(row.locator('.qt-state')).toHaveAttribute('aria-pressed', 'true');
}

export async function boardMovement({ p, go, shot, button }) {
  await go('/tarefas?vista=quadro');
  const board = p.locator('.task-board');
  const label = 'Fotografar o Golf';
  const row = board.locator('[data-task-id]').filter({ hasText: label }),
    state = row.locator('select');
  await expect(state).toHaveValue('TODO');
  const id = await row.getAttribute('data-task-id');
  const endpoint = '**/tarefas/' + id + '/move';
  await row.scrollIntoViewIfNeeded();
  await row.focus();
  let requests = 0;
  p.on('request', (req) => {
    if (req.method() === 'PATCH' && req.url().endsWith('/' + id + '/move')) requests++;
  });
  await p.keyboard.press('Space');
  await expect(board).toHaveClass(/is-dragging/);
  await p.keyboard.press('Escape');
  await expect(board).not.toHaveClass(/is-dragging/);
  await expect(state).toHaveValue('TODO');
  expect(requests).toBe(0);
  await shot('esc');
  const destination = p.locator('[data-task-column=IN_PROGRESS]');
  async function drag() {
    await row.scrollIntoViewIfNeeded();
    const from = await row.locator('.grip-handle').boundingBox();
    const to = await destination.boundingBox();
    const at = Math.max(to.y + 6, Math.min(p.viewportSize().height - 104, to.y + to.height * 0.5));
    const x = from.x + from.width / 2,
      y = from.y + from.height / 2;
    await p.mouse.move(x, y);
    await p.mouse.down();
    await p.mouse.move(x + 6, y + 5, { steps: 5 });
    await p.mouse.move(to.x + to.width * 0.5, at, { steps: 22 });
    await expect(board).toHaveClass(/is-dragging/);
    await shot('mover');
    await p.mouse.up();
    await expect(board).not.toHaveClass(/is-dragging/);
  }
  await p.route(endpoint, (route) => route.fulfill({ status: 403, json: {} }), { times: 1 });
  await drag();
  await expect(p.locator('.board-feedback')).toContainText('recusada');
  await expect(state).toHaveValue('TODO');
  await expect(button('Prazos')).toBeEnabled();
  await shot('recusada');
  await drag();
  await expect(state).toHaveValue('IN_PROGRESS');
  await expect(button('Prazos')).toBeEnabled();
  await go('/tarefas?vista=quadro');
  await expect(state).toHaveValue('IN_PROGRESS');
  let done;
  const wait = new Promise((resolve) => {
    done = resolve;
  });
  await p.route(
    endpoint,
    async (route) => {
      await wait;
      await route.continue();
    },
    { times: 1 },
  );
  try {
    await state.selectOption('TODO');
    await expect(row.locator('.task-card')).toHaveAttribute('aria-busy', 'true');
    await expect(state).toHaveValue('IN_PROGRESS');
    await shot('selecionar');
  } finally {
    done();
  }
  await expect(state).toHaveValue('TODO');
  await expect(state).toBeFocused();
  await expect(button('Prazos')).toBeEnabled();
  expect(requests).toBe(3);
  await shot('confirmada');
}
export async function reverseTasks({ p, go, shot, button }) {
  await go('/tarefas');
  let release;
  const waiting = new Promise((resolve) => {
    release = resolve;
  });
  const board = button('Quadro'),
    dates = button('Prazos');
  // Switching layout reuses the loaded records. A scope change really does
  // request another set and needs to be reversible while that request is held.
  await board.click();
  await expect(p.locator('.task-board')).toBeVisible();
  await dates.click();
  await expect(p.locator('.agenda')).toBeVisible();
  const scope = p.getByRole('combobox', { name: 'Tarefas visíveis' });
  await p.route(
    /\/tarefas\/__data\.json\?.*scope=general/,
    async (r) => {
      await waiting;
      if (!r.request().failure()) await r.continue().catch(() => {});
    },
    { times: 1 },
  );
  try {
    await scope.selectOption('general');
    await expect(p.locator('.workspace')).toHaveAttribute('aria-busy', 'true');
    await expect(p.locator('.surface')).toHaveAttribute('inert', '');
    await shot('mudar');
    await scope.selectOption('mine');
    await expect(p).toHaveURL(/scope=mine/);
  } finally {
    release();
  }
  await expect(dates).toHaveAttribute('aria-pressed', 'true');
  await expect(p.locator('.workspace')).toHaveAttribute('aria-busy', 'false');
  await expect(p.locator('.agenda [data-task-id]').first()).toBeVisible();
  await expect(p).toHaveURL(/scope=mine/);
  await expect(p.locator('.agenda')).not.toContainText('Pedir a segunda chave');
  await shot('inverter');
  await p.getByRole('link', { name: 'Atividade das tarefas' }).click();
  const journal = p.locator('#task-activity');
  await expect(journal).toBeInViewport();
  await journal.getByRole('link', { name: 'Alterações', exact: true }).click();
  await expect(p).toHaveURL(/activityType=TASK_STATUS_CHANGED/);
  await expect(journal.locator('header nav [aria-current]')).toHaveText('Alterações');
  await shot('atividade');
  await journal.locator('.back').click();
  await expect(p.locator('main h1')).toBeInViewport();
}
