// Run only with workflow.browser.mjs and its guard for an isolated stand-test.
import { expect } from '@playwright/test';

const phoneNumber = () => '+999210' + String(Math.floor(1e5 + Math.random() * 9e5));
const original = '/clientes/novo';
const request = '/oportunidades/novo';

export async function customerToLead({ p, go, button, shot }) {
  const preserve = p.viewportSize().width < 768;
  const name = preserve ? 'Leonor Campelo' : 'Artur Andrade',
    phone = phoneNumber();
  const note = 'Precisa de duas chaves e entrega em Braga.',
    address = 'Avenida do Ensaio, 92',
    email = 'fixture.anon@example.invalid';
  const person = (k) => p.locator('.new-customer [name="' + k + '"]');
  const lead = (k) => p.locator('.intake [name="' + k + '"]');
  const next = button('Registar pedido sem NIF');
  const savedValues = {
    name,
    phone,
    ...(preserve ? { notes: note, address, email, nif: '121' } : {}),
  };
  let sent = [];
  p.on('request', (req) => {
    if (req.method() === 'POST' && new URL(req.url()).pathname.startsWith(request))
      sent.push([req.url(), req.postData() ?? '']);
  });
  await go(original);
  for (const [key, value] of Object.entries(savedValues)) await person(key).fill(value);
  await next.scrollIntoViewIfNeeded();
  await shot('sem-nif');
  await next.press('Enter');
  await expect(lead('name')).toHaveValue(name);
  await expect(lead('phone')).toHaveValue(phone);
  await expect(lead('subject')).toHaveValue('');
  await expect(button('Voltar à ficha')).toBeFocused();
  await expect(p).toHaveURL(/\/clientes\/novo$/);
  await expect(p.locator('.intake')).not.toContainText(note);
  await lead('subject').fill('Rever a bagageira');
  await button('Voltar à ficha').click();
  await button('Continuar pedido').click();
  await expect(p.locator('dialog[open]')).toHaveCount(0);
  await expect(lead('subject')).toHaveValue('Rever a bagageira');
  await button('Voltar à ficha').click();
  await p.getByRole('dialog').getByRole('button', { name: 'Voltar sem guardar' }).click();
  await expect(next).toBeFocused();
  for (const [key, value] of Object.entries(savedValues))
    await expect(person(key)).toHaveValue(value);
  await next.click();
  await expect(lead('subject')).toHaveValue('');
  await button('No stand').click();
  await lead('subject').fill('Espaço para cadeiras de criança e carrinho na bagageira');
  await button('Visita').click();
  await button('Amanhã').click();
  await lead('time').fill('09:05');
  await shot('visita-sem-nif');
  const key = await lead('requestId').inputValue();
  await button('Guardar e agendar').click();
  if (preserve) {
    await expect(p.locator('.recorded')).toContainText('continua por guardar');
    for (const [field, value] of Object.entries(savedValues))
      await expect(person(field)).toHaveValue(value);
    await shot('pedido-ficha-preservada');
    const open = p.locator('.recorded a');
    await open.click();
    await button('Ficar na página').click();
    await expect(person('notes')).toHaveValue(note);
    await open.click();
    await button('Sair sem guardar').click();
  }
  const card = p.locator('.conversation');
  await expect(card).toContainText(name);
  await expect(card).toContainText('09:05');
  await expect(card).not.toContainText(/Por responder|Pedido do site|Sem mensagens nesta página/);
  await expect(card).not.toContainText(note);
  expect(new URL(p.url()).searchParams.get('id')).toBe(key);
  expect(sent.filter(([url]) => new URL(url).pathname === request)).toHaveLength(1);
  const local = await p.evaluate(() =>
    JSON.stringify([history.state, localStorage, sessionStorage]),
  );
  for (const secret of [name, phone, note, address, email]) {
    expect(local).not.toContain(secret);
    for (const [url, body] of sent) {
      expect(decodeURIComponent(url)).not.toContain(secret);
      if (secret !== name && secret !== phone) expect(body).not.toContain(secret);
    }
  }
  await shot('visita-registada');
}

export async function customerCases({ p, go, button, shot }) {
  await go('/clientes');
  const input = p.locator('.directory input[type=search]');
  await input.fill('Ines');
  await expect(p.locator('.people article')).toHaveCount(1);
  await button('Entregas').click();
  await expect(button('Entregas')).toHaveAttribute('aria-pressed', 'true');
  await p.getByRole('combobox', { name: 'Ordenar clientes' }).selectOption('name');
  await expect(p).toHaveURL(/sortBy=name/);
  const where = p.url();
  const lead = p.locator('.people .lead'),
    delivery = p.locator('.people .pending');
  await expect(lead).toContainText('Peugeot 3008');
  await expect(lead).toHaveAttribute('href', /oportunidades\?id=/);
  await expect(delivery).toContainText('Mazda CX-30');
  await expect(delivery).toHaveAttribute('href', '/vendas/sale000029#entrega');
  await shot('assuntos');
  await lead.press('Enter');
  await expect(p.locator('.conversation')).toContainText('Inês Moura');
  await p.goBack();
  await expect(p).toHaveURL(where);
  await expect(input).toHaveValue('Ines');
  await delivery.click();
  await expect(p).toHaveURL(/sale000029#entrega$/);
  await expect(p.locator('#entrega')).toBeVisible();
  await p.goBack();
  await expect(p).toHaveURL(where);
  await p.locator('.people .identity').click();
  await expect(p.locator('.client-file .memo')).toContainText('segunda chave');
  await expect(p.locator('.client-file .work a')).toHaveCount(2);
  await shot('cliente-pedido-entrega');
  await p.locator('.client-file .edit').click();
  await expect(p.locator('[name=notes]')).toHaveValue(/segunda chave/);
  await p.getByRole('link', { name: 'Cancelar', exact: true }).click();
  await expect(p).toHaveURL(/clientes\/customer000000$/);
  await p.locator('.context-back:visible').first().click();
  await expect(p).toHaveURL(where);
  await expect(input).toHaveValue('Ines');
  await expect(button('Entregas')).toHaveAttribute('aria-pressed', 'true');
}

export async function customerEditCheck({ p, go, button, shot }) {
  const person = '/clientes/customer000008';
  await go(person);
  const edit = p.locator('.client-file .edit');
  await edit.click();
  const notes = p.locator('.edit-person [name=notes]'),
    email = p.locator('.edit-person [name=email]');
  const previous = await notes.inputValue(),
    fixed = await email.inputValue();
  const draft = 'Combinar a hora antes da entrega.';
  // A previous attempt may have stopped between the two saves on this fixture.
  expect(['', draft]).toContain(previous);
  await notes.fill(draft);
  await button('Guardar alterações').click();
  await expect(p.locator('.memo')).toContainText(draft);
  await p.reload();
  await expect(p.locator('.memo')).toContainText(draft);
  await p.waitForSelector('#svelte-announcer', { state: 'attached' });
  await shot('editar-nota');
  await edit.click();
  await expect(notes).toHaveValue(draft);
  await notes.fill('');
  await button('Guardar alterações').click();
  await expect(p).toHaveURL(/clientes\/customer000008$/);
  await p.reload();
  await p.waitForSelector('#svelte-announcer', { state: 'attached' });
  await expect(p.locator('.client-file')).toBeVisible();
  await expect(p.locator('.memo')).toHaveCount(0);
  await expect(p.locator('.mail')).toHaveText(fixed);
  await shot('limpar-nota');
}
export async function customerStartup({ p, button, origin, delayScripts, shot }) {
  const path = '/clientes/customer000008/editar';
  const release = delayScripts();
  let sent = 0;
  p.on('request', (req) => {
    if (req.method() === 'POST' && req.url().includes(path)) sent++;
  });
  try {
    await p.goto(origin + path, { waitUntil: 'commit' });
    const field = p.locator('.edit-person [name=notes]');
    const save = p.locator('.edit-person button[type=submit][data-primary]');
    await expect(field).toBeAttached();
    await expect(save).toBeDisabled();
    await expect(p.locator('.standalone')).toHaveAttribute('inert', '');
    await save.scrollIntoViewIfNeeded();
    const box = await save.boundingBox();
    if (box) await p.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    await p.keyboard.press('Enter');
    expect(sent).toBe(0);
    await expect(p).toHaveURL(origin + path);
  } finally {
    release();
    await p.waitForSelector('#svelte-announcer', { state: 'attached', timeout: 30000 });
  }
  await expect(button('Guardar alterações')).toBeEnabled({ timeout: 30000 });
  await expect(p.locator('.standalone')).not.toHaveAttribute('inert', '');
  await shot('ficha-pronta');
  expect(sent).toBe(0);
}
