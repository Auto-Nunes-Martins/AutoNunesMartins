// Real photo component, synthetic bitmaps, no sessions or external services.
import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { chromium, expect } from '@playwright/test';

const root = fileURLToPath(new URL('../', import.meta.url));
let directory, vite, browser, origin;
before(async () => {
  directory = await mkdtemp(path.join(root, '.svelte-kit/progressive-photo-'));
  await writeFile(path.join(directory, 'package.json'), '{"type":"module"}');
  await writeFile(path.join(directory, 'index.html'), '<html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><main></main><script type="module" src="/main.js"></script></body></html>');
  await writeFile(path.join(directory, 'main.js'), "import {mount} from 'svelte';import App from './App.svelte';mount(App,{target:document.querySelector('main')});");
  await writeFile(path.join(directory, 'App.svelte'), `<script>
    import {onMount,tick} from 'svelte';
    import Photo from '$lib/components/common/ProgressivePhoto.svelte';
    let identity=$state('first'),src=$state('/first.svg'),fallback=$state(null),framing=$state(undefined);
    onMount(()=>{window.photoFixture={set:async(value)=>{
      if('identity' in value)identity=value.identity;
      if('src' in value)src=value.src;
      if('fallback' in value)fallback=value.fallback;
      if('framing' in value)framing=value.framing;
      await tick();
    }};});
    </script><div class="frame"><Photo {identity} {src} {fallback} {framing}><span class="empty">Sem pré-visualização</span></Photo></div>
    <style>:global(body){margin:0;background:#101012;color:#eee}.frame{position:relative;width:min(100vw,480px);aspect-ratio:16/10;overflow:hidden}.empty{display:grid;place-content:center;height:100%}</style>`);
  vite = await createServer({ configFile: false, root: directory, plugins: [svelte({ configFile: false })],
    resolve: { alias: { $lib: path.join(root, 'src/lib') } },
    server: { host: '127.0.0.1', port: 0, fs: { allow: [path.resolve(root, '../..')] } }, logLevel: 'error' });
  await vite.listen();
  origin = 'http://127.0.0.1:' + vite.httpServer.address().port;
  browser = await chromium.launch({ channel: 'chrome' });
});
after(async () => {
  await browser?.close();
  await vite?.close();
  // Keep the isolated fixture and captures for review. No cleanup.
});

test('decode, replacement, fallback and rapid identity changes preserve the correct bitmap', { timeout: 90000 }, async () => {
  for (const [width, motion] of [[1100, 'no-preference'], [390, 'reduce']]) {
    const context = await browser.newContext({ viewport: { width, height: 740 }, reducedMotion: motion });
    const gates = new Map();
    const gate = (name) => { let release; const promise = new Promise((resolve) => release = resolve); gates.set(name, { promise, release }); };
    gate('first'); gate('second'); gate('other');
    await context.route('**/*', async (route) => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) return route.abort();
      if (!url.pathname.endsWith('.svg')) return route.continue();
      const name = url.pathname.slice(1, -4);
      await gates.get(name)?.promise;
      if (name.startsWith('failed')) return route.abort();
      return route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="300"><rect width="480" height="300" fill="#526b78"/></svg>' });
    });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    try {
      await page.goto(origin, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => window.photoFixture);
      const frame = page.locator('.frame'), image = frame.locator('img');
      const bounds = await frame.boundingBox();
      await expect(frame.locator('.photo-loading')).toBeVisible();
      gates.get('first').release();
      await expect(image).toHaveAttribute('src', '/first.svg');
      await page.evaluate(() => window.photoFixture.set({ src: '/second.svg' }));
      await expect(image).toHaveAttribute('src', '/first.svg');
      await expect(frame.locator('.photo-loading')).toHaveCount(0);
      await page.evaluate(() => window.photoFixture.set({ src: '/third.svg' }));
      await expect(image).toHaveAttribute('src', '/third.svg');
      gates.get('second').release();
      await page.waitForTimeout(100);
      await expect(image).toHaveAttribute('src', '/third.svg');
      await page.evaluate(() => window.photoFixture.set({ src: '/failed-copy.svg', fallback: '/master.svg' }));
      await expect(image).toHaveAttribute('src', '/master.svg');
      assert.ok(await image.evaluate((node) => node.complete && node.naturalWidth > 0));
      if (motion === 'reduce') assert.equal(await image.evaluate((node) => getComputedStyle(node).animationName), 'none');
      await page.evaluate(() => { window.savedPhotoNode = document.querySelector('.frame img'); return window.photoFixture.set({ framing: { desktop: { x: 20, y: 30 }, mobile: { x: 70, y: 60 } } }); });
      assert.equal(await image.evaluate((node) => node === window.savedPhotoNode), true);
      await page.evaluate(() => window.photoFixture.set({ identity: 'warm-image', src: '/master.svg', fallback: null }));
      await expect(image).toHaveAttribute('src', '/master.svg');
      assert.equal(await image.evaluate((node) => node.classList.contains('reveal')), false);
      await page.screenshot({ path: path.join(directory, `${width}-retained-photo.png`) });
      await page.evaluate(() => window.photoFixture.set({ identity: 'another-vehicle', src: '/other.svg', fallback: null }));
      await expect(image).toHaveCount(0);
      await expect(frame.locator('.photo-loading')).toBeVisible();
      gates.get('other').release();
      await expect(image).toHaveAttribute('src', '/other.svg');
      await page.evaluate(() => window.photoFixture.set({ identity: 'unavailable-vehicle', src: '/failed.svg', fallback: '/failed-master.svg' }));
      await expect(frame.locator('.empty')).toBeVisible();
      await expect(image).toHaveCount(0);
      assert.deepEqual(await frame.boundingBox(), bounds);
      assert.deepEqual(errors, []);
    } finally { for (const item of gates.values()) item.release(); await context.close(); }
  }
});
