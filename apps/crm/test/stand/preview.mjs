// Standalone preview harness. This module is never imported by the CRM or API.
import { createServer } from 'node:http';
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolve, join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { build } from 'esbuild';
import { createServer as createVite } from 'vite';
import { PrismaClient } from '@prisma/client';
import { examples } from './seed.mjs';
const folder = fileURLToPath(new URL('.', import.meta.url));
const crm = resolve(folder, '../..'),
  root = resolve(crm, '../..');
const host = '127.0.0.1',
  port = Number(process.argv[3] || 47140),
  origin = 'http://' + host + ':' + port;
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw Error('Invalid loopback port');
// Browser cookies are shared across ports. Keep each stand independent.
const profileKey = 'studio_profile_' + port;
const browserTest = process.env.ANM_STAND_CHECK === '1';
// SvelteKit's own environment loader is separate from Vite's. Keep this
// preview exclusive to an independent checkout without site credentials.
for (const dir of [root, crm, join(root, 'backend')]) {
  for (const suffix of ['', '.local', '.development', '.development.local']) {
    if (existsSync(join(dir, '.env' + suffix)))
      throw Error('Use an isolated checkout without .env files');
  }
}
const target = new URL(process.env.ANM_DEMO_DATABASE);
if (
  target.protocol !== 'postgresql:' ||
  target.hostname !== host ||
  !/^\/anm_stand_demo[0-9]*$/.test(target.pathname) ||
  target.search ||
  target.hash ||
  !target.port ||
  !target.password ||
  target.username !== 'roles_test'
)
  throw Error('Use isolated local database');
for (const key of Object.keys(process.env))
  if (
    /^(DATABASE|DIRECT_|SUPABASE|VERCEL|RESEND|CLERK|CRM_|CONTACT|OPPORTUNITY|PUBLIC_|INTERNAL_|ANM_|FACEBOOK|META_)/.test(
      key,
    )
  )
    delete process.env[key];
Object.assign(process.env, {
  DATABASE_URL: target.href,
  CLERK_PUBLISHABLE_KEY: 'inactive',
  CLERK_SECRET_KEY: randomUUID(),
  SUPABASE_URL: origin,
  SUPABASE_SECRET_KEY: randomUUID(),
  LOG_LEVEL: 'silent',
  FRONTEND_ORIGIN: origin,
  PUBLIC_WEBSITE_URL: origin + '/__stand/anuncios',
  CRM_BASE_PATH: '',
  DOTENV_CONFIG_PATH: join(folder, 'no-env'),
});
const db = new PrismaClient({ datasourceUrl: target.href });
const [identity] = await db.$queryRawUnsafe(
  "SELECT current_setting('data_directory') AS dir,current_database() AS name,inet_server_addr()::text AS ip",
);
if (
  identity.name !== target.pathname.slice(1) ||
  identity.ip !== '127.0.0.1/32' ||
  realpathSync(identity.dir) !== realpathSync(process.argv[2])
)
  throw Error('Wrong cluster');
if (browserTest && (await db.appSetting.findUnique({ where: { key: 'demo.stand.v1' } })))
  throw Error('Use a new empty preview database for browser checks');
// Exercise the same monetary calculation as a real registration, including
// the supplied expenses, VAT and financing commission. No external provider.
const { computeSaleFigures } = await import(
  pathToFileURL(join(root, 'backend/src/lib/domain/sale.ts')).href
);
await examples(db, computeSaleFigures);
await db.$disconnect();
const tokens = [randomUUID(), randomUUID(), randomUUID()];
const apiPath = join(root, '.cache', 'stand-' + process.pid + '.mjs');
await build({
  entryPoints: [join(root, 'backend/src/app.ts')],
  outfile: apiPath,
  format: 'esm',
  platform: 'node',
  bundle: true,
  packages: 'external',
  plugins: [
    {
      name: 'preview-only',
      setup(b) {
        b.onResolve({ filter: /^@clerk\/express$/ }, () => ({ path: 'clerk', namespace: 'stand' }));
        b.onResolve({ filter: /storageClient\.js$/ }, () => ({
          path: 'storage',
          namespace: 'stand',
        }));
        b.onLoad({ filter: /.*/, namespace: 'stand' }, ({ path }) => ({
          contents:
            path === 'clerk'
              ? `const tokens=${JSON.stringify(tokens)}
 export const createClerkClient=()=>({users:{getUser:async()=>({})}})
 export const clerkMiddleware=()=>async(_req,_res,next)=>next()
 export function getAuth(req){const i=tokens.indexOf(req.headers.authorization?.replace(/^Bearer /,''));return i===-1?{}:{userId:'preview'+i}}`
              : `const signed=path=>({path,signedUrl:'${origin}/__stand/'+path})
 const bucket={createSignedUrl:async p=>({data:signed(p)}),createSignedUrls:async ps=>({data:ps.map(signed)}),download:async()=>({error:{status:404,statusCode:'404',message:'Object not found'}})}
 export const getBucketName=()=>'preview',getSupabase=()=>({storage:{from:()=>bucket}}),getCleanupSupabase=getSupabase`,
        }));
      },
    },
  ],
});
const request = globalThis.fetch;
globalThis.fetch = (url, init) => {
  const dest = new URL(url.url || url);
  if (dest.origin !== origin && dest.origin !== process.env.INTERNAL_BACKEND_URL)
    return Promise.reject(Error('External services disabled in preview'));
  return request(url, init);
};
const { app } = await import(pathToFileURL(apiPath).href);
const api = createServer((req, res) => {
  if (
    !req.url.startsWith('/api/') ||
    req.url.startsWith('/api/public') ||
    /facebook|publish|invitations/i.test(req.url.split('?')[0])
  ) {
    res.writeHead(503);
    res.end();
    return;
  }
  app(req, res);
});
await new Promise((ok, fail) => api.once('error', fail).listen(0, host, ok));
process.env.PUBLIC_BACKEND_URL = process.env.INTERNAL_BACKEND_URL =
  'http://' + host + ':' + api.address().port;
process.chdir(crm);
const vite = await createVite({
  root: crm,
  cacheDir: join(crm, '.cache', 'stand-vite'),
  envFile: false,
  define: { 'import.meta.env.VITE_STAND_PROFILE_KEY': JSON.stringify(profileKey) },
  server: { host, port, strictPort: true, hmr: false },
  optimizeDeps: {
    noDiscovery: true,
    include: [
      '@clerk/themes',
      'lucide-svelte',
      'svelte-sonner',
      'svelte/internal/client',
      'htmlparser2',
      'zod',
      '@tiptap/core',
      '@tiptap/starter-kit',
    ],
  },
  resolve: {
    dedupe: ['svelte'],
    alias: [
      {
        find: /(?:^|\/)components\/account\/AccountProfile\.svelte$/,
        replacement: join(folder, 'LocalProfile.svelte'),
      },
      { find: /^svelte-clerk\/server$/, replacement: join(folder, 'identity.server.js') },
      { find: /^svelte-clerk$/, replacement: join(folder, 'identity.js') },
    ],
  },
  plugins: [
    {
      name: 'stand-account',
      enforce: 'pre',
      load(id) {
        if (id.replaceAll('\\', '/').endsWith('/photos/publicVehiclePhoto.ts'))
          return "export {previewPhoto as publicVehiclePhotoUrl} from '/test/stand/fleetPhoto.mjs'";
        if (id.replaceAll('\\', '/').endsWith('/account/AccountProfile.svelte'))
          return readFileSync(join(folder, 'LocalProfile.svelte'), 'utf8').replace(
            "'./identity.js'",
            "'svelte-clerk'",
          );
      },
    },
    {
      name: 'stand-preview',
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          if (req.headers.host !== host + ':' + port) {
            res.writeHead(421);
            res.end();
            return;
          }
          res.setHeader('X-ANM-Preview', browserTest ? 'stand-test' : 'stand-local');
          const viewer = req.url === '/__stand/mobile';
          const embedded =
            !viewer &&
            req.headers['sec-fetch-site'] === 'same-origin' &&
            req.headers['sec-fetch-dest'] === 'iframe' &&
            req.headers.referer === origin + '/__stand/mobile';
          res.setHeader('Referrer-Policy', viewer || embedded ? 'same-origin' : 'no-referrer');
          res.setHeader(
            'Content-Security-Policy',
            "connect-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; frame-src 'self' blob:; form-action 'self'; frame-ancestors " +
              (embedded ? "'self'" : "'none'"),
          );
          // Every "Ver no site" link, even when opened in a new tab or copied,
          // has a destination on this loopback origin. No access to the real site.
          if (req.url.startsWith('/__stand/anuncios/viaturas/')) {
            res.writeHead(200, {
              'content-type': 'text/html; charset=utf-8',
              'cache-control': 'no-store',
            });
            res.end(`<!doctype html><html lang="pt-PT"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
              <title>Publicação simulada · CRM local</title>
              <style>
                :root{color-scheme:light dark;font:1rem/1.6 system-ui}body{display:grid;place-items:center;min-height:100svh;margin:0}main{max-width:26rem;padding:1.75rem}small{font-weight:600;opacity:.72}h1{line-height:1.16;letter-spacing:-.03em}button{border:none;background:CanvasText;color:Canvas;padding:.75em 1.1em;font:600 1rem/1.5 system-ui;border-radius:4rem;cursor:pointer}
              </style>
              <main><small>Demonstração local</small><h1>Publicação simulada</h1>
              <p>Esta viatura é fictícia. O site público está desligado nesta demonstração.</p>
              <p>Para mostrar a viatura sem os dados internos do stand, volta à ficha e escolhe <strong>Apresentar</strong>.</p>
              <button onclick="window.close()">Fechar separador</button></main></html>`);
            return;
          }
          if (viewer) {
            res.writeHead(200, {
              'content-type': 'text/html; charset=utf-8',
              'cache-control': 'no-store',
            });
            res.end(
              readFileSync(join(folder, 'viewer.html'), 'utf8').replace(
                'data-profile-key="stand_profile"',
                'data-profile-key="' + profileKey + '"',
              ),
            );
            return;
          }
          const localMedia = req.url.match(
            /^\/__stand\/media\/(p(?:[0-9]|1[0-5])|profile-[0-8])\.webp$/,
          );
          if (localMedia && existsSync(join(folder, 'media', localMedia[1] + '.webp'))) {
            res.writeHead(200, {
              'content-type': 'image/webp',
              'cache-control': 'private,max-age=3600',
            });
            res.end(readFileSync(join(folder, 'media', localMedia[1] + '.webp')));
            return;
          }
          const photo = req.url.match(
            /^\/__stand\/(?:demo\/|c[0-9]{24}\/bd700000-abcd-40eb-8040-0{10})(0?[0-8]|1[023]|24|3[034589]|4[0134567])\.webp$/,
          );
          if (photo) {
            const id = Number(photo[1]);
            const cover = join(folder, 'media', 'car-' + id + '.webp');
            const source =
              id >= 20 || (id < 10 && existsSync(cover))
                ? cover
                : join(folder, (id % 10) + '.webp');
            if (!existsSync(source)) {
              res.writeHead(404);
              res.end();
              return;
            }
            res.writeHead(200, {
              'content-type': 'image/webp',
              'cache-control': 'private,max-age=3600',
            });
            res.end(readFileSync(source));
            return;
          }
          const login = req.url.match(/^\/__stand\/(gestao|comercial)$/);
          if (login) {
            res.setHeader(
              'Set-Cookie',
              profileKey + '=' + (login[1] === 'gestao' ? 0 : 1) + '; Path=/; SameSite=Strict',
            );
            res.setHeader('Cache-Control', 'no-store');
            // A link opened from the offline report starts cross-site. A 303
            // in that chain would omit the Strict cookie on the first render.
            if (
              req.headers['sec-fetch-dest'] === 'document' &&
              req.headers['sec-fetch-site'] !== 'same-origin'
            ) {
              res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
              res.end(
                '<!doctype html><html lang="pt-PT"><meta charset="utf-8"><title>CRM local</title><script>location.replace("/dashboard")</script><noscript><a href="/dashboard">Ir para Hoje</a></noscript></html>',
              );
              return;
            }
            res.writeHead(303, { location: '/dashboard' });
            res.end();
            return;
          }
          next();
        });
      },
    },
  ],
  logLevel: 'error',
});
globalThis.__standTokens = tokens;
await vite.listen();
console.log('Demonstração local ' + origin + '/dashboard');
