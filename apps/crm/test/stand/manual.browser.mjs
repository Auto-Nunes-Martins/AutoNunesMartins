// Follow a real telephone / walk-in enquiry in a stand-test database only.
import { expect } from '@playwright/test';

const intake = '/oportunidades/novo';
const phone = '+99955522110';
const single = '+99955548032';
const number = () => '+999000' + String(Math.floor(1e5 + Math.random() * 9e5));
const clear = async (p) => p.locator('.intake input[name=phone]').fill('');
function fields(p) {
  const field = (name) => p.locator('.intake [name=' + name + ']');
  return {
    field,
    phone: field('phone'),
    name: field('name'),
    subject: field('subject'),
    review: p.locator('.review'),
    form: p.locator('.intake form'),
  };
}
export async function intakeChoice({ p, go, shot, button }) {
  const { phone: tel, field, name, subject, review } = fields(p);
  await go('/oportunidades');
  await p.getByRole('link', { name: 'Novo pedido', exact: true }).filter({ visible: true }).click();
  await expect(p).toHaveURL(/\/oportunidades\/novo$/);
  await expect(tel).toBeVisible();
  await expect(name).toHaveValue('');
  await expect(subject).toBeVisible();
  await shot('entrada');
  await tel.fill(phone);
  await expect(review.locator('.suggestion')).toHaveCount(2);
  await expect(field('customerId')).toHaveValue('');
  await expect(name).toHaveValue('');
  await subject.fill('Simulação · horas de visita ao stand');
  await button('Guardar pedido').click();
  await expect(review).toContainText('Escolha uma opção');
  await shot('numero-partilhado');
  await review.locator('.suggestion').nth(1).click();
  const other = await name.inputValue();
  expect(other.length).toBeGreaterThan(1);
  await expect(field('customerId')).not.toHaveValue('');
  await review.locator('.change').click();
  await button('Registar pedido em separado').click();
  await expect(field('customerId')).toHaveValue('');
  await expect(name).toHaveValue('');
  await clear(p);
  await tel.fill(single);
  await expect(review.locator('.suggestion')).toHaveCount(1);
  await expect(field('customerId')).toHaveValue('');
  await review.locator('.suggestion').click();
  await expect(field('customerId')).toHaveValue('customer000012');
  await expect(name).not.toHaveValue(other);
  await p.route(
    '**/novo/verificar',
    async (route) => {
      await route.fulfill({ status: 503, body: '{}' });
    },
    { times: 1 },
  );
  await tel.fill(phone);
  await expect(button('Voltar a verificar')).toBeVisible();
  await expect(field('customerId')).toHaveValue('');
  await expect(name).toHaveValue('');
  await expect(subject).toHaveValue(/horas/);
  await button('Voltar a verificar').click();
  await expect(review.locator('.suggestion')).toHaveCount(2);
  await review.locator('.suggestion').first().click();
  await button('Visita').click();
  await button('Amanhã').click();
  await field('time').fill('09:05');
  await expect(p.locator('.plan')).toContainText('amanhã às 09:05');
  await shot('rever-visita');
  await button('Chamada').click();
  await button('Chamada').click();
  await button('Visita').click();
  await expect(field('time')).toHaveValue('09:05');
  await expect(p.locator('.plan')).toContainText('Receber visita');
  await button('Associar viatura').click();
  const combo = p.getByRole('combobox', { name: 'Procurar no stock' });
  await combo.fill('XX-20-ZZ');
  await expect(p.getByRole('option')).toHaveCount(1);
  await combo.press('ArrowDown');
  await combo.press('Enter');
  await expect(field('vehicleId')).toHaveValue('c000000000000000000000010');
  await shot('selecionar-viatura');
  await button('Retirar viatura do pedido').click();
  await expect(field('vehicleId')).toHaveValue('');
  await expect(subject).toHaveValue(/horas/);
}

export async function intakeContext({ p, go, shot, button }) {
  await go('/clientes/customer000006');
  const create = button('Criar').filter({ visible: true });
  await create.click();
  const link = p
    .locator('.create-options.visible')
    .getByRole('link', { name: 'Novo pedido', exact: true });
  await expect(create).toHaveAttribute('aria-expanded', 'true');
  await expect(p.locator('main a.add')).toHaveAttribute('href', /cliente=customer000006/);
  await expect(link).toHaveAttribute('href', /cliente=customer000006/);
  await link.click();
  const { field, phone: tel, review, name } = fields(p);
  await expect(tel).toHaveValue(phone);
  await expect(field('customerId')).toHaveValue('customer000006');
  await expect(name).toHaveValue('Luís Costa');
  await expect(review.locator('.change')).toContainText('Ficha associada');
  await shot('origem-cliente');
  await p.goBack();
  await expect(p).toHaveURL(/clientes\/customer000006$/);
  await go('/viaturas/vehicle000003');
  await create.click();
  await expect(link).toHaveAttribute('href', /viatura=vehicle000003/);
  await link.click();
  await expect(field('vehicleId')).toHaveValue('vehicle000003');
  await expect(field('customerId')).toHaveValue('');
  await expect(tel).toHaveValue('');
  await expect(p.locator('.picked')).toContainText('BMW');
  await shot('origem-stock');
  await go(intake + '?viatura=vehicle000029');
  await expect(field('vehicleId')).toHaveValue('');
  await expect(p.locator('.changed-source')).toContainText('já não');
}

export async function intakeJourney({ p, go, shot, button }) {
  await go(intake + '?viatura=c000000000000000000000010');
  const { name, phone: tel, subject, field } = fields(p);
  const key = await field('requestId').inputValue();
  const phone = number(),
    person = 'Catarina Freire';
  const note = 'Ver o banco traseiro e combinar uma experiência de condução';
  await tel.fill(phone);
  await name.fill(person);
  await subject.fill(note);
  await button('Chamada').tap();
  await expect(field('date')).toBeEnabled();
  await field('time').fill('15:30');
  await expect(p.locator('.plan')).toContainText('hoje às 15:30');
  await shot('chamada');
  let submissions = 0;
  const successes = [];
  await p.route('**/oportunidades/novo', async (route) => {
    if (route.request().method() !== 'POST') return route.continue();
    submissions++;
    const r = await route.fetch({ maxRedirects: 0 });
    const result = await r.json();
    if (result.type === 'redirect') successes.push(result.location);
    if (submissions === 1 && result.type === 'redirect')
      return route.fulfill({
        status: 503,
        contentType: 'application/json',
        body: JSON.stringify({
          type: 'failure',
          status: 503,
          data: '[{"error":1},"Ligação interrompida. Tente novamente."]',
        }),
      });
    return route.fulfill({ response: r });
  });
  await button('Guardar e agendar').tap();
  await expect(p.locator('.intake')).toContainText('Ligação interrompida');
  await expect(tel).toHaveValue(phone);
  await expect(subject).toHaveValue(note);
  await expect(field('requestId')).toHaveValue(key);
  await shot('sem-confirmacao');
  await button('Guardar e agendar').tap();
  const card = p.locator('.conversation');
  await expect(card).toContainText(person);
  expect(submissions).toBe(2);
  expect(successes).toHaveLength(2);
  expect(successes[0]).toBe(successes[1]);
  const url = new URL(p.url());
  expect(url.searchParams.get('id')).toBe(key);
  await expect(card.locator('.glance')).toContainText('Telefone');
  await expect(card.locator('.glance')).not.toContainText(/Por responder|Pedido do site/);
  await expect(card.locator('.quote')).toContainText(note);
  await expect(card.locator('.task-summary')).toContainText('15:30');
  await expect(card.locator('.task-summary a[href^="tel:"]')).toHaveAttribute(
    'href',
    'tel:' + phone,
  );
  await expect(card.locator('[href^="mailto:"]')).toHaveCount(0);
  await shot('ficha');
  const day = await p.evaluate(() =>
    new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Lisbon' }).format(new Date()),
  );
  const offset =
    Number(
      new Intl.DateTimeFormat('pt-PT', {
        timeZone: 'Europe/Lisbon',
        hour: '2-digit',
        hourCycle: 'h23',
      }).format(new Date(day + 'T12:00Z')),
    ) - 12;
  const at = async (t) => {
    await p.clock.setFixedTime(new Date(Date.parse(day + 'T' + t + ':00Z') - offset * 3600000));
    await go('/dashboard');
  };
  await at('15:29');
  const slots = p.locator('.brief .appointment time');
  await expect(slots).toHaveText(['14:00', '15:30', '16:30']);
  const focus = p.locator('.brief .appointment[href*="id=' + key + '"]');
  await expect(focus).toHaveAttribute('href', new RegExp(key));
  await expect(focus).toContainText('A seguir');
  await expect(p.locator('.appointment').first()).toContainText('Em atraso');
  await focus.scrollIntoViewIfNeeded();
  await shot('hoje-horas');
  await at('15:30');
  await expect(focus).toContainText('Agora');
  await shot('agora');
  await at('15:31');
  await expect(focus).toContainText('Em atraso');
  await expect(p.locator('.appointment').last()).toContainText('A seguir');
  await at('21:00');
  await expect(p.locator('.brief .appointment.passed')).toHaveCount(3);
  // The agenda also contains the separate “Próximas entregas” section.
  await expect(
    p
      .locator('.brief .agenda')
      .getByRole('heading', { name: 'Por recuperar', level: 2, exact: true }),
  ).toBeVisible();
  await shot('noite');
  await focus.click();
  await expect(card).toContainText(person);
  await expect(card.locator('.task-summary')).toContainText('Hora passada');
  await go('/tarefas');
  if (await button('Prazos').isVisible()) await button('Prazos').click();
  const task = p.locator('[data-task-id]').filter({ has: p.locator('a[href*="id=' + key + '"]') });
  await expect(task).toContainText(person);
  await expect(task).toHaveCount(1);
  await expect(task).toContainText('15:30');
  await task.scrollIntoViewIfNeeded();
  await shot('agenda-horas');
  await task.locator('a[href$="/editar"]').click();
  const time = p.locator('input[name=dueTime]');
  await expect(time).toHaveValue('15:30');
  await time.fill('15:45');
  await shot('editar-hora');
  await button('Guardar alterações').tap();
  await expect(time).toHaveCount(0);
  await go(successes[0]);
  await expect(card.locator('.task-summary')).toContainText('15:45');
  await button('Adiar').tap();
  await expect(p.locator('.resolve')).toContainText('Mantém a hora das 15:45');
  const tomorrow = await p
    .locator('.resolve input[type=date]')
    .evaluate((el) =>
      new Date(Date.parse(el.value + 'T00:00:00Z') + 86400000).toISOString().slice(0, 10),
    );
  await p.locator('.resolve input[type=date]').fill(tomorrow);
  await button('Guardar prazo').tap();
  await expect(p.locator('.resolution')).toContainText('Seguimento atualizado');
  await expect(card.locator('.task-summary')).toContainText('15:45');
  await go(successes[0]);
  await expect(card.locator('.task-summary')).toContainText('15:45');
  await expect(card.locator('.task-summary')).not.toContainText('Hoje');
  await expect(card.getByText('Sem mensagens nesta página da conversa.')).toHaveCount(0);
  await expect(card.locator('.quote')).toHaveAttribute('href', /registos=recentes/);
  const complete = button('Completar cliente para vender');
  const legible = async () =>
    expect(
      await complete.evaluate(
        (el) => getComputedStyle(el).color !== getComputedStyle(el).backgroundColor,
      ),
    ).toBe(true);
  await legible();
  await complete.tap();
  await p.waitForTimeout(330);
  await legible();
  await expect(card.locator('#buyer-details input[name=nif]')).toBeFocused();
  const matching = card.locator('#buyer-details');
  await expect(matching.locator('input[name=name]')).toHaveValue(person);
  await expect(matching.locator('input[name=phone]')).toHaveValue(phone);
  await expect(matching.locator('input[name=phone]')).not.toBeEditable();
  await expect(matching.locator('input[name=nif]')).toHaveAttribute('required', '');
  await shot('completar-cliente');
  expect(
    await matching
      .locator('input[name=nif]')
      .evaluate((el) => el.getBoundingClientRect().bottom < innerHeight - 85),
  ).toBe(true);
  const digits = '2997' + phone.slice(-4);
  const check = 11 - (Array.from(digits).reduce((sum, d, i) => sum + Number(d) * (9 - i), 0) % 11);
  await matching.locator('input[name=nif]').fill(digits + String(check >= 10 ? 0 : check));
  await button('Criar e associar').tap();
  await expect(button('Cliente associado')).toBeVisible();
  await button('Concluir').tap();
  await expect(p.locator('.resolution')).toContainText('Tarefa concluída.');
  await go(successes[0]);
  await expect(card.locator('.task-summary')).toContainText('Concluída');
  await card.getByRole('link', { name: 'Registar venda' }).tap();
  await expect(p).toHaveURL(/c000000000000000000000010\/vender\?oportunidade=/);
  await expect(p.locator('.selected-person')).toContainText(person);
  await expect(p.locator('input[name=opportunityId]')).toHaveValue(key);
  await expect(p.getByLabel('Origem do negócio')).toHaveValue('UNKNOWN');
  await expect(p.locator('.source-hint')).toContainText('Pedido por telefone');
  await shot('venda-por-telefone');
}
