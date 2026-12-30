// From apps/website. Set WEBSITE_BUILD_ROOT to the website directory of an isolated
// adapter-node build. Otherwise use the local Vite application, with the same fixtures.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { realpath } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import sharp from 'sharp';

// Keep the alternating framing and light/dark images. Number every frame
// independently so a stale image is visible even if the counter is correct.
const colors = ['#f5f5f0', '#111820', '#6c8475'];
const photos = await Promise.all(
  Array.from({ length: 18 }, (_, n) => {
    const color = colors[n % colors.length];
    const height = n % colors.length === 1 ? 1600 : 900;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="${height}">
       <rect width="1200" height="${height}" fill="${color}"/>
       <text x="600" y="${height / 2}" text-anchor="middle" fill="${n % colors.length === 1 ? 'white' : 'black'}" font-size="80">Foto ${n + 1}</text>
     </svg>`;
    return sharp(Buffer.from(svg)).png().toBuffer();
  }),
);
const version = (n) => n.toString(16).padStart(64, '0');
export function galleryPhotos(slug, count) {
  return Array.from(
    { length: count },
    (_, i) => '/api/public/vehicles/' + slug + '/photos/' + i + '?v=' + version(i + 1),
  );
}

export const vehicles = Array.from({ length: 5 }, (_, i) => {
  const slug = `gallery-check-${String(i).padStart(12, 'a')}`;
  return {
    slug,
    brand: 'Marca',
    model: `Modelo ${i + 1}`,
    year: 2023,
    fuel: 'GASOLINE',
    mileage: 20000,
    price: '20000.00',
    currency: 'EUR',
    description: 'Viatura de teste local.',
    transmission: 'MANUAL',
    availability: 'AVAILABLE',
    photos: galleryPhotos(slug, 18),
  };
});
async function listen(server) {
  await new Promise((resolve, reject) =>
    server.once('error', reject).listen(0, '127.0.0.1', resolve),
  );
  return 'http://127.0.0.1:' + server.address().port;
}

async function stop(server) {
  if (!server?.listening) return;
  await new Promise((resolve) => {
    server.close(resolve);
    server.closeAllConnections();
  });
}

export async function galleryFixture(stock = vehicles, photoVersion = version) {
  const api = createServer((req, res) => {
    if (req.method !== 'GET') return res.writeHead(405).end();
    const { pathname } = new URL(req.url, 'http://fixture');
    const vehicle = stock.find((v) => pathname.includes('/' + v.slug)) ?? stock[0];
    if (/\/photos\/\d+$/.test(pathname)) {
      const index = Number(pathname.split('/').at(-1));
      return res
        .writeHead(200, {
          'content-type': 'image/png',
          'x-photo-version': photoVersion(index + 1),
        })
        .end(photos[index % photos.length]);
    }
    const value = pathname.endsWith('/photos/access')
      ? { versions: vehicle.photos.map((_, i) => photoVersion(i + 1)) }
      : pathname.endsWith('/related')
        ? stock
        : vehicle;
    res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(value));
  });
  let app, vite;
  async function close() {
    try {
      await vite?.close();
      await stop(app);
    } finally {
      await stop(api);
    }
  }
  try {
    const backend = await listen(api);
    // Each browser test runs in its own Node process. Never inherit a real service.
    process.env.PUBLIC_BACKEND_URL = backend;
    process.env.INTERNAL_BACKEND_URL = backend;
    process.env.CONTACT_ENABLED = 'false';
    let origin;
    if (process.env.WEBSITE_BUILD_ROOT) {
      app = createServer();
      origin = await listen(app);
      process.env.ORIGIN = origin;
      const moduleUrl = pathToFileURL(
        path.resolve(process.env.WEBSITE_BUILD_ROOT, 'build/handler.js'),
      );
      const { handler } = await import(moduleUrl.href);
      app.on('request', handler);
    } else {
      // Node picks the loopback port. Vite 6 treats port: 0 as its default
      // (5173), which is already in use when testing alongside the local site.
      const { createServer: createVite } = await import('vite');
      vite = await createVite({
        server: {
          middlewareMode: true,
          hmr: false,
          fs: { allow: [path.resolve('../..'), await realpath('../../node_modules')] },
        },
      });
      app = createServer(vite.middlewares);
      origin = await listen(app);
    }
    async function routePhotos(page) {
      await page.route('**/*', (route) => {
        const request = route.request();
        const url = new URL(request.url());
        if (url.origin !== origin || request.method() !== 'GET') return route.abort();
        if (url.pathname.includes('/photos/') && !url.pathname.endsWith('/access')) {
          const index = Number(url.pathname.split('/').at(-1));
          return route.fulfill({
            contentType: 'image/png',
            headers: { 'x-photo-version': photoVersion(index + 1) },
            body: photos[index % photos.length] ?? photos[0],
          });
        }
        return route.continue();
      });
    }
    return { origin, routePhotos, close };
  } catch (error) {
    await close();
    throw error;
  }
}

// On coarse pointers the two sets of arrows are intentionally hidden. Send real
// keystrokes to the visible stage, or click the visible desktop control.
export async function galleryNavigation(page, fullscreen, mobile) {
  const stage = page.locator(fullscreen ? '.gallery-dialog .viewer-stage' : '.vehicle-photo-stage');
  const next = stage.locator(fullscreen ? '.viewer-next' : '.photo-next');
  const previous = stage.locator(fullscreen ? '.viewer-previous' : '.photo-previous');
  for (const control of [next, previous]) {
    assert.equal(await control.count(), 1);
    assert.equal(await control.isVisible(), !mobile);
  }
  async function press(delta) {
    const focus = mobile
      ? page.locator(fullscreen ? '.gallery-dialog .dialog-close' : '.photo-expand')
      : delta > 0
        ? next
        : previous;
    await focus.focus();
    assert.ok(
      await focus.evaluate((el) => document.activeElement === el),
      'gallery control has keyboard focus',
    );
    await page.keyboard.press(delta > 0 ? 'ArrowRight' : 'ArrowLeft');
  }
  async function step(delta) {
    if (mobile) return press(delta);
    const arrow = delta > 0 ? next : previous;
    // Moving the pointer onto the stage also reveals its hover controls.
    if (!fullscreen) await stage.hover();
    await arrow.click();
  }
  return { next, previous, press, step, stage };
}

export async function swipePhoto(page, stage, direction) {
  const cdp = await page.context().newCDPSession(page);
  try {
    const b = await stage.boundingBox();
    const x = b.x + b.width * (direction > 0 ? 0.65 : 0.35),
      y = b.y + b.height * 0.45;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    for (let i = 1; i <= 6; i++) {
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ x: x - direction * i * 20, y }],
      });
      await page.waitForTimeout(25);
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } finally {
    await cdp.detach();
  }
}
