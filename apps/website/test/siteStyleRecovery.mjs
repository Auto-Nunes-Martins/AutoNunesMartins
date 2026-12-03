import assert from 'node:assert/strict';
import { devices, expect } from '@playwright/test';

const stylesheet = /\/_app\/immutable\/assets\/[^/]+\.css$/;

export async function siteStyleRecovery(browser, origin) {
  async function scenario(callback, javaScriptEnabled = true) {
    const context = await browser.newContext({ ...devices['iPhone 15 Pro'], javaScriptEnabled });
    try {
      const page = await context.newPage();
      await callback(page);
    } finally {
      await context.close();
    }
  }

  const fallback = (page) => page.locator('#site-style-fallback');
  const ready = async (page) => {
    await expect(page.locator('html')).toHaveAttribute('data-site-styles', 'ready');
    await expect(fallback(page)).toBeHidden();
    await expect(page.locator('#site-document')).toHaveCSS('display', 'contents');
    await expect(page.locator('#site-document .stand-header')).toBeVisible();
  };

  await scenario(async (page) => {
    await page.goto(origin);
    await ready(page);
  });

  await scenario(async (page) => {
    let release;
    const recovery = new Promise((resolve) => { release = resolve; });
    const retryUrls = new Set();
    try {
      await page.route('**/*', async (route) => {
        const url = new URL(route.request().url());
        if (!stylesheet.test(url.pathname)) return route.continue();
        if (!url.searchParams.has('anm-style-retry')) return route.abort();
        retryUrls.add(url.href);
        await recovery;
        return route.continue();
      });
      await page.goto(origin, { waitUntil: 'commit' });
      await expect(fallback(page)).toBeVisible();
      await expect(fallback(page).getByRole('status')).toContainText('A carregar o site');
      await expect(page.locator('#site-document')).toHaveCSS('display', 'none');
      await expect(fallback(page).getByRole('link', { name: 'Ver viaturas' })).toBeVisible();
      const stylesheetPaths = await page.evaluate(() => {
        const end = document.getElementById('site-styles-end');
        return [...new Set([...document.head.querySelectorAll('link[rel="stylesheet"]')]
          .filter(link => link.compareDocumentPosition(end) & Node.DOCUMENT_POSITION_FOLLOWING)
          .map(link => new URL(link.href).pathname))].sort();
      });
      assert.ok(stylesheetPaths.length > 0);
      await expect.poll(() => [...retryUrls].map(url => new URL(url).pathname).sort()).toEqual(stylesheetPaths);
      release();
      await ready(page);
      assert.equal(page.url(), origin + '/');
    } finally {
      release();
    }
  });

  await scenario(async (page) => {
    let available = false;
    const refusedPaths = new Set();
    const retryUrls = new Set();
    await page.route('**/*', async (route) => {
      const url = new URL(route.request().url());
      if (!stylesheet.test(url.pathname) || !url.pathname.includes('/SitePage.')) return route.continue();
      if (url.searchParams.has('anm-style-retry')) retryUrls.add(url.href);
      if (available) return route.continue();
      refusedPaths.add(url.pathname);
      return route.fulfill({ status: 404, headers: { 'cache-control': 'no-store' }, body: '' });
    });
    await page.goto(origin);
    await expect(page.locator('html')).toHaveAttribute('data-site-styles', 'unavailable');
    await expect(page.locator('#site-document')).toHaveCSS('display', 'none');
    await expect(fallback(page).getByRole('status')).toContainText('O site não carregou por completo');
    const logo = fallback(page).getByRole('img', { name: 'Auto Nunes Martins' });
    await expect.poll(() => logo.evaluate((image) => image.naturalWidth)).toBeGreaterThan(0);
    assert.equal(refusedPaths.size, 1);
    assert.equal(retryUrls.size, 1);
    available = true;
    await Promise.all([
      page.waitForEvent('framenavigated', (frame) => frame === page.mainFrame()),
      fallback(page).getByRole('link', { name: 'Tentar novamente' }).click(),
    ]);
    await ready(page);
  });

  await scenario(async (page) => {
    await page.goto(origin);
    await expect(fallback(page)).toBeHidden();
    await expect(page.locator('#site-document .stand-header')).toBeVisible();
  }, false);

  await scenario(async (page) => {
    await page.route('**/*', (route) => stylesheet.test(new URL(route.request().url()).pathname)
      ? route.abort()
      : route.continue());
    await page.goto(origin);
    await expect(fallback(page)).toBeVisible();
    await expect(fallback(page).getByRole('link', { name: 'Tentar novamente' })).toBeVisible();
    await expect(page.locator('#site-document')).toHaveCSS('display', 'none');
  }, false);

  console.log('Site styles recovered after a temporary failure; fallback remained usable after a lasting failure.');
}
