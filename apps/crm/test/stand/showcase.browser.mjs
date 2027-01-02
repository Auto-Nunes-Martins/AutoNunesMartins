import { expect } from '@playwright/test';

function postTo(url) {
  return (response) => response.request().method() === 'POST' && response.url() === url;
}

export async function offers({ p, go, origin, shot, button }) {
  const href = origin + '/site/campanhas';
  await go('/site/campanhas');
  const offers = p.locator('.campaign-card');
  const golf = offers.filter({ hasText: 'Volkswagen Golf' });
  await expect(golf).toHaveCount(1);
  const number = await offers.count();
  const vehicleId = await golf.getAttribute('data-campaign-vehicle');
  const end = await golf.locator('time').getAttribute('datetime');
  if ((await golf.locator('.identity').getAttribute('aria-expanded')) !== 'true')
    await golf.locator('.identity').click();
  const price = golf.locator('.promotion-field input');
  await expect(price).toHaveValue(/18\s950,00/);
  const save = p.locator('button.primary[type=submit]');
  const session = p.context();
  const colleague = await session.newPage();
  try {
    await colleague.goto(href);
    await colleague.locator('#svelte-announcer').waitFor({ state: 'attached' });
    const stale = colleague.locator('.campaign-card').filter({ hasText: 'Volkswagen Golf' });
    if ((await stale.locator('.identity').getAttribute('aria-expanded')) !== 'true')
      await stale.locator('.identity').click();
    await stale.locator('.promotion-field input').fill('18650,25');
    await colleague.locator('.candidate:not(.chosen) .add-button').last().click();
    const other = colleague.locator('.campaign-card.active');
    await other.locator('.difference input').fill('381,98');
    const proposedForOther = await other.locator('.promotion-field input').inputValue();
    await p.bringToFront();
    // Simulate a browser submitting an invalid offer, bypassing only its
    // own display rules. Keep the current revision and the other items.
    await price.fill('18732,45');
    for (const [kind, value] of [
      ['above', '128995.47'],
      ['same', '19500.00'],
      ['short', 1],
    ]) {
      let changed = false;
      await price.fill('18732,45');
      await p.route(
        href,
        async (route) => {
          const req = route.request();
          if (req.method() !== 'POST') return route.continue();
          const fields = new URLSearchParams(req.postData());
          const payload = JSON.parse(fields.get('campaigns'));
          const proposal = payload.items.find((row) => row.vehicleId === vehicleId);
          if (!proposal || proposal.price !== '18732.45') return route.abort();
          if (kind === 'short') proposal.durationDays = value;
          else proposal.price = value;
          fields.set('campaigns', JSON.stringify(payload));
          changed = true;
          const response = await route.fetch({ postData: fields.toString(), maxRedirects: 0 });
          await route.fulfill({ response });
        },
        { times: 1 },
      );
      const result = p.waitForResponse(postTo(href));
      await save.click();
      const out = await (await result).json();
      expect(changed).toBe(true);
      expect(out.type).toBe('failure');
      expect(out.status).toBe(409);
      const field = kind === 'short' ? '.days input' : '.promotion-field input';
      await expect(golf.locator('[role=alert]')).toContainText(
        kind === 'short' ? 'duração' : 'inferior',
      );
      await expect(golf.locator(field)).toBeFocused();
      await expect(save).toBeDisabled();
      await expect(golf.locator(field)).toHaveAttribute('aria-invalid', 'true');
      // The substituted payload tests a server boundary. Its price/day no
      // longer matches the UI, so record the actual on-screen failures below.
      if (kind === 'short') {
        await expect(golf.locator('time')).toContainText('Fim guardado');
        await price.fill('18726,13');
        await expect(golf.locator('.days input')).toHaveAttribute('aria-invalid', 'true');
        await expect(save).toBeDisabled();
        await price.fill('18732,45');
      }
      await expect(price).toHaveValue(/18\s732,45/);
    }
    await button('Repor').click();
    await expect(price).toHaveValue(/18\s950,00/);
    await price.fill('128995,47');
    await expect(save).toBeDisabled();
    await expect(price).toHaveValue(/128\s995,47/);
    await shot('preco-invalido');
    await price.fill('19500');
    await expect(save).toBeDisabled();
    await button('Repor').click();
    await golf.locator('.days input').fill('1');
    await expect(save).toBeDisabled();
    await expect(golf.locator('time')).toContainText('Fim guardado');
    await shot('prazo-invalido');
    await button('Repor').click();
    expect(number).toBeLessThan(4);
    await p.locator('.candidate:not(.chosen) .add-button').first().click();
    const newRow = offers.last();
    const addedId = await newRow.getAttribute('data-campaign-vehicle');
    const card = p.locator('[data-campaign-vehicle="' + addedId + '"]');
    const value = card.locator('.promotion-field input');
    const discount = card.locator('.difference input');
    await expect(value).toHaveValue('');
    await expect(discount).toHaveValue('');
    await discount.fill('600,05');
    await expect(value).not.toHaveValue('');
    const proposed = await value.inputValue();
    await shot('proposta');
    let posts = 0;
    p.on('request', (req) => {
      if (req.url() === href && req.method() === 'POST') posts++;
    });
    const result = p.waitForResponse(postTo(href));
    await p.locator('form.campaign-editor').evaluate((f) => {
      f.requestSubmit();
      f.requestSubmit();
    });
    const response = await result;
    expect((await response.json()).type).toBe('success');
    expect(new URLSearchParams(response.request().postData()).has('addition')).toBe(true);
    await expect(save).toHaveCount(0);
    expect(posts).toBe(1);
    await expect(offers).toHaveCount(number + 1);
    await expect(golf.locator('time')).toHaveAttribute('datetime', end);
    await expect(price).toHaveValue(/18\s950,00/);
    const stalePost = colleague.waitForResponse(postTo(href));
    await colleague.locator('button.primary[type=submit]').click();
    expect((await (await stalePost).json()).status).toBe(409);
    await expect(stale.locator('.promotion-field input')).toHaveValue(/18\s650,25/);
    await colleague.getByRole('button', { name: 'Repor dados', exact: true }).click();
    await expect(colleague.locator('.campaign-card')).toHaveCount(number + 1);
    await expect(stale.locator('.promotion-field input')).toHaveValue(/18\s950,00/);
    const recovery = colleague.locator('.recovery');
    await expect(recovery.locator('.proposal')).toHaveCount(2);
    await recovery.getByRole('button', { name: 'Recuperar valores' }).click();
    await expect(stale.locator('.promotion-field input')).toHaveValue(/18\s650,25/);
    await recovery.getByRole('button', { name: 'Preparar nova campanha' }).click();
    await expect(other.locator('.promotion-field input')).toHaveValue(proposedForOther);
    await expect(recovery).toHaveCount(0);
    await go('/site/campanhas');
    await expect(value).toHaveValue(proposed);
    await card.locator('.identity').click();
    await discount.fill('755,90');
    const final = await value.inputValue();
    await card.locator('.order').first().press('Enter');
    const updated = p.waitForResponse(postTo(href));
    await save.click();
    const saveResponse = await updated;
    const body = JSON.parse(
      new URLSearchParams(saveResponse.request().postData()).get('campaigns'),
    );
    expect(body.items.find((unit) => unit.vehicleId === vehicleId).recheck).toBe(false);
    expect((await saveResponse.json()).type).toBe('success');
    await expect(save).toHaveCount(0);
    await go('/site/campanhas');
    await expect(offers.nth(number - 1)).toHaveAttribute('data-campaign-vehicle', addedId);
    await expect(value).toHaveValue(final);
    await expect(discount).toHaveValue(/755,90/);
    await expect(price).toHaveValue(/18\s950,00/);
    await expect(golf.locator('time')).toHaveAttribute('datetime', end);
    await shot('campanhas-reabertas');
  } finally {
    await colleague.close();
  }
}

export async function offerDate({ p, go, button, shot }) {
  await go('/site/campanhas');
  const golf = p.locator('.campaign-card').filter({ hasText: 'Volkswagen Golf' });
  const close = Date.parse(await golf.locator('time').getAttribute('datetime'));
  await p.clock.install({ time: new Date(close - 62000) });
  await p.reload();
  await p.locator('#svelte-announcer').waitFor({ state: 'attached' });
  if ((await golf.locator('.identity').getAttribute('aria-expanded')) !== 'true')
    await golf.locator('.identity').click();
  await golf.locator('.days input').fill('10');
  const save = p.locator('button.primary[type=submit]');
  await expect(save).toBeEnabled();
  await p.clock.fastForward(65000);
  await expect(save).toBeDisabled();
  await expect(golf.locator('time')).toContainText('Terminou');
  await expect(button('Repor dados')).toBeEnabled();
  await button('Prazo terminado').click();
  await expect(golf.locator('.days input')).toBeFocused();
  await shot('fim-da-campanha');
  let submitted = false;
  await p.route('**/site/campanhas', (route) => {
    if (route.request().method() === 'POST') {
      submitted = true;
      return route.abort();
    }
    return route.continue();
  });
  await p.locator('form.campaign-editor').evaluate((f) => f.requestSubmit());
  await p.waitForTimeout(120);
  expect(submitted).toBe(false);
}

export async function highlights({ p, go, shot, button, origin }) {
  const href = origin + '/site/destaques';
  const save = p.locator('form.showcase-commit button[type=submit]');
  const rows = p.locator('[data-highlight-vehicle]');
  await go('/site/destaques');
  await expect(rows).toHaveCount(2);
  const curation = p.locator('.curation');
  await expect(curation).toBeVisible();
  const first = await rows.first().getAttribute('data-highlight-vehicle');
  const current = p.locator('[data-highlight-vehicle="' + first + '"]');
  await expect(current.locator('.vehicle-plate')).toBeVisible();
  await shot('lista-destaques');
  const search = p.locator('.catalogue [type=search]');
  // Exact registration as well as a model query resolves this selected car.
  const plate = await current.locator('.registration').innerText();
  await search.fill(plate.replaceAll('-', ''));
  await expect(p.locator('.candidate')).toHaveCount(1);
  await expect(p.locator('.candidate.chosen')).toHaveCount(1);
  await search.fill('');
  await current.locator('.frame-photo').press('Enter');
  const frame = current.getByRole('slider', { name: 'Posição da fotografia' });
  await expect(frame).toHaveAttribute('aria-disabled', 'false');
  await frame.press('Home');
  await current.getByRole('slider', { name: 'Zoom' }).fill('1.25');
  await button('Telemóvel').click();
  await frame.press('End');
  await button('Computador').click();
  await expect(frame).toHaveAttribute('aria-valuenow', '0');
  await expect(current.getByRole('slider', { name: 'Zoom' })).toHaveValue('1.25');
  await current.locator('.order').last().press('Enter');
  await expect(rows.last()).toHaveAttribute('data-highlight-vehicle', first);
  await shot('ordem-e-recorte');
  const saved = p.waitForResponse(postTo(href));
  await save.click();
  expect((await (await saved).json()).type).toBe('success');
  await expect(save).toHaveCount(0);
  await go('/site/destaques');
  await expect(rows.last()).toHaveAttribute('data-highlight-vehicle', first);
  await current.locator('.frame-photo').click();
  await expect(frame).toHaveAttribute('aria-disabled', 'false');
  await expect(frame).toHaveAttribute('aria-valuenow', '0');
  await expect(current.getByRole('slider', { name: 'Zoom' })).toHaveValue('1.25');
  await button('Telemóvel').click();
  await expect(frame).toHaveAttribute('aria-valuenow', '100');
  await expect(current.getByRole('slider', { name: 'Zoom' })).toHaveValue('1');
  await shot('recorte-guardado');
}
