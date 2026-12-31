// The preview is built in memory, isolated from the app server, auth and .env.
// Only compiled assets are served and no form data can leave the browser.
import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { once } from 'node:events';
import { build } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import tailwindcss from '@tailwindcss/vite';

const root = fileURLToPath(new URL('.', import.meta.url));
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

export async function servePreview(port = 0) {
  const bundle = await build({
    root,
    configFile: false,
    publicDir: false,
    envDir: false,
    logLevel: 'error',
    plugins: [tailwindcss(), svelte({ configFile: false })],
    resolve: {
      alias: [
        ...[
          '$lib/auth/enhance',
          '$lib/auth/session',
          '$app/paths',
          '$app/state',
          '$app/stores',
          '$app/environment',
          '$app/navigation',
        ].map((find) => ({ find, replacement: path.join(root, 'kit.mjs') })),
        { find: 'svelte-clerk', replacement: path.join(root, 'clerk.mjs') },
        { find: '$lib', replacement: path.resolve(root, '../../../src/lib') },
      ],
    },
    build: {
      write: false,
      emptyOutDir: false,
      sourcemap: false,
      minify: false,
      assetsInlineLimit: 0,
    },
  });
  const assets = new Map(
    bundle.output.map((asset) => [
      '/' + asset.fileName,
      asset.type === 'chunk' ? asset.code : asset.source,
    ]),
  );
  let host;
  const server = createServer((req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; connect-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' blob: data:; frame-ancestors 'none'; form-action 'self'; base-uri 'none'",
    );
    if (req.headers.host !== host || !['HEAD', 'GET'].includes(req.method)) {
      res.writeHead(403).end();
      return;
    }
    const route = req.url.split('?')[0];
    const file =
      ['/', '/oportunidades', '/definicoes/oportunidades'].includes(route) ||
      /^\/clientes\/[a-z0-9-]+$/.test(route)
        ? '/index.html'
        : route;
    const asset = assets.get(file);
    if (!asset) {
      res.writeHead(404).end();
      return;
    }
    res.setHeader('Content-Type', types[path.extname(file)] ?? 'application/octet-stream');
    res.end(asset);
  });
  server.listen(port, '127.0.0.1');
  await once(server, 'listening');
  host = '127.0.0.1:' + server.address().port;
  return { url: 'http://' + host + '/oportunidades', close: () => server.close() };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { url } = await servePreview(Number(process.argv[2] ?? 5184));
  console.log('Demonstração de Oportunidades · Dados fictícios · ' + url);
}
