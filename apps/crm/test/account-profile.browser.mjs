// Real profile/sidebar components; all Clerk account resources are isolated fixtures.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, rm, realpath } from 'node:fs/promises';
import { createServer as httpServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { createServer } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import tailwindcss from '@tailwindcss/vite';
import { chromium } from '@playwright/test';

const appRoot = fileURLToPath(new URL('../', import.meta.url));
let directory, vite, server, browser, origin;
before(async () => {
  await mkdir(path.join(appRoot, '.svelte-kit'), { recursive: true });
  directory = await mkdtemp(path.join(appRoot, '.svelte-kit/account-profile-'));
  const write = (name, value) => writeFile(path.join(directory, name), value);
  await write('package.json', '{"type":"module"}');
  await write('review.css', "@import '../../src/app.css';\n@source '../../src';");
  await write(
    'App.svelte',
    `<script>import Sidebar from '$lib/components/shell/Sidebar.svelte';import PhotoFramingActions from '$lib/components/vehicle/PhotoFramingActions.svelte';import AccountProfile from '$lib/components/account/AccountProfile.svelte';import VehicleDeletePanel from '$lib/components/vehicle/VehicleDeletePanel.svelte';import {mobileDrawer} from '$lib/stores/sidebar';import {onMount} from 'svelte';let {mode=""}=$props();onMount(()=>mobileDrawer.close());</script><Sidebar/><main style="margin-inline:auto;padding:30px;max-width:1160px"><AccountProfile/>{#if mode === 'feedback'}
    <div style="display:grid;justify-items:start;gap:12px">
      <button data-inline-check>Alterar</button>
      <details><summary data-inline-check>Mais detalhes</summary></details>
      <a role="tab" data-inline-check href="#sample">Separador</a>
      <a role="menuitem" data-inline-check href="#sample">Item</a>
      <a data-inline-check class="edit-link" href="#sample">Editar</a>
      <a data-inline-check class="crm-action" href="#sample">Abrir</a>
      <PhotoFramingActions label="Guardar recorte" note="Demonstração" onsave={()=>{}} oncancel={()=>{}}/>
    </div>
  {/if}{#if mode === "comparison"}<div style="margin-top:24px"><VehicleDeletePanel id="reference-only" brand="BMW" model="One" disabled /></div><button style="position:fixed;top:10px;right:10px" onclick={()=>mobileDrawer.open()}>Abrir navegação</button>{/if}</main><style>@media(max-width:767px){main{margin-left:0!important;padding:18px!important;}}</style>`,
  );
  await write(
    'clerk.svelte.js',
    await readFile(path.join(appRoot, 'test/account-profile.mock.txt'), 'utf8'),
  );
  await write(
    'SignOut.svelte',
    '<script>let {children}=$props();</script><button>{@render children?.()}</button>',
  );
  await write(
    'stores.js',
    "import {readable} from 'svelte/store';export const page=readable({url:new URL('http://fixture/dashboard')});",
  );
  await write('environment.js', 'export const browser=true;');
  await write(
    'client.js',
    `import './review.css';import '../../test/fixtures/brand.ts';import {hydrate} from 'svelte';import {installPressFeedback} from '$lib/interactions/pressFeedback';installPressFeedback();import App from './App.svelte';hydrate(App,{target:document.querySelector('#app'),props:{data:window.reviewData,detail:window.reviewDetail,mode:window.reviewMode}});window.reviewReady=true;`,
  );
  await write(
    'ssr.js',
    `import {render} from 'svelte/server';import App from './App.svelte';export const html=(data,detail,mode)=>render(App,{props:{data,detail,mode}}).body;`,
  );
  await write('paths.js', "export const base='';");
  await write(
    'navigation.js',
    "export const goto=async(url)=>{if(typeof window!=='undefined')window.accountReview.controls.redirects.push(url);};export const invalidateAll=async()=>{if(typeof window!=='undefined')window.dispatchEvent(new Event('fixture-invalidate'));};",
  );
  await write('public.js', "export const PUBLIC_WEBSITE_URL='http://website.fixture';");
  await write('session.js', 'export const sessionFetch=(...args)=>fetch(...args);');
  await write(
    'enhance.js',
    `export function enhance(form,callback){const submit=async event=>{event.preventDefault();let cancelled=false;const handler=await callback({formElement:form,formData:new FormData(form),cancel(){cancelled=true;}});if(cancelled)return;const response=await fetch(form.action,{method:'POST',body:new FormData(form)});const result=await response.json();await handler?.({result,update:async()=>{window.dispatchEvent(new Event('fixture-invalidate'));}});};form.addEventListener('submit',submit);return {destroy(){form.removeEventListener('submit',submit);}};}`,
  );
  server = httpServer(async (req, res) => {
    if (req.url.startsWith('/viaturas/')) {
      res.writeHead(200, { 'content-type': 'text/html' });
      res.end('<h1>Ficha de teste</h1>');
      return;
    }
    if (req.url === '/' || req.url.startsWith('/?') || req.url.startsWith('/site/destaques')) {
      try {
        const mode = req.url.includes('comparison=1')
            ? 'comparison'
            : req.url.includes('feedback=1')
              ? 'feedback'
              : '',
          data = {},
          detail = false,
          module = await vite.ssrLoadModule('/ssr.js');
        const html = await vite.transformIndexHtml(
          '/',
          `<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><script>window.reviewData=${JSON.stringify(data)};window.reviewDetail=${detail};window.reviewMode=${JSON.stringify(mode)}</script><div id="app">${module.html(data, detail, mode)}</div><script type="module" src="/client.js"></script></body></html>`,
        );
        res.writeHead(200, { 'content-type': 'text/html' });
        res.end(html);
      } catch (e) {
        res.writeHead(500);
        res.end(String(e));
      }
      return;
    }
    vite.middlewares(req, res);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  origin = 'http://127.0.0.1:' + server.address().port;
  vite = await createServer({
    configFile: false,
    root: directory,
    publicDir: path.join(appRoot, 'static'),
    plugins: [tailwindcss(), svelte({ configFile: false })],
    ssr: { noExternal: ['lucide-svelte', 'svelte-sonner'] },
    resolve: {
      alias: [
        { find: 'svelte-clerk', replacement: path.join(directory, 'clerk.svelte.js') },
        { find: '$app/stores', replacement: path.join(directory, 'stores.js') },
        { find: '$app/environment', replacement: path.join(directory, 'environment.js') },
        {
          find: '$detail',
          replacement: path.join(appRoot, 'src/routes/(app)/viaturas/[id]/+page.svelte'),
        },
        {
          find: '$edit',
          replacement: path.join(appRoot, 'src/routes/(app)/viaturas/[id]/editar/+page.svelte'),
        },
        { find: '$lib/auth/session', replacement: path.join(directory, 'session.js') },
        { find: '$lib/auth/enhance', replacement: path.join(directory, 'enhance.js') },
        { find: '$app/navigation', replacement: path.join(directory, 'navigation.js') },
        { find: '$app/paths', replacement: path.join(directory, 'paths.js') },
        { find: '$env/static/public', replacement: path.join(directory, 'public.js') },
        { find: '$lib', replacement: path.join(appRoot, 'src/lib') },
      ],
    },
    server: {
      middlewareMode: true,
      hmr: { server, host: '127.0.0.1', clientPort: Number(new URL(origin).port) },
      fs: {
        allow: [
          path.resolve(appRoot, '../..'),
          await realpath(path.resolve(appRoot, '../../node_modules')),
        ],
      },
    },
    optimizeDeps: { entries: ['client.js'] },
    logLevel: 'error',
  });
  browser = await chromium.launch({
    headless: true,
    channel: process.env.PLAYWRIGHT_CHROMIUM_CHANNEL || 'chrome',
  });
});
after(async () => {
  await browser?.close();
  await vite?.close();
  if (server) await new Promise((r) => server.close(r));
  if (
    directory &&
    path.dirname(directory) === path.join(appRoot, '.svelte-kit') &&
    path.basename(directory).startsWith('account-profile-')
  )
    await rm(directory, { recursive: true, force: true });
});

for (const width of [1366, 390])
  for (const theme of ['light', 'dark'])
    test('custom account confirmed flows ' + width + ' ' + theme, { timeout: 120000 }, async () => {
      const context = await browser.newContext({ viewport: { width, height: 1000 } }),
        page = await context.newPage();
      page.setDefaultTimeout(15000);
      const set = async (props) =>
        page.evaluate((p) => Object.assign(window.accountReview.controls, p), props);
      const count = async (name) =>
        page.evaluate(
          (n) => window.accountReview.controls.calls.filter((c) => c === n).length,
          name,
        );
      const fillPasswords = async (
        current = 'Correct!12345',
        next = 'NewCorrect!12345',
        confirm = next,
      ) => {
        await page.getByLabel('Palavra-passe atual', { exact: true }).fill(current);
        await page.getByLabel('Nova palavra-passe', { exact: true }).fill(next);
        await page.getByLabel('Confirmar nova palavra-passe', { exact: true }).fill(confirm);
      };
      try {
        await page.goto(origin);
        await page.waitForFunction(() => window.reviewReady);
        await page.evaluate((t) => (document.documentElement.dataset.theme = t), theme);
        await page.getByRole('heading', { name: 'Perfil e acesso' }).waitFor();
        if (process.env.PROFILE_REVIEW_SCREENSHOTS) {
          await page.evaluate(() => document.fonts.ready);
          await page.waitForTimeout(380);
          await page.screenshot({
            path: path.join(
              process.env.PROFILE_REVIEW_SCREENSHOTS,
              width + '-' + theme + '-perfil.png',
            ),
          });
        }
        await page.getByLabel('Nome *', { exact: true }).fill('Gonçalo Novo');
        await set({ delay: 300 });
        await page.getByRole('button', { name: 'Guardar perfil', exact: true }).click();
        assert.equal(await page.getByLabel('Nome *', { exact: true }).isDisabled(), true);
        await page.getByRole('status').filter({ hasText: 'Perfil atualizado.' }).waitFor();
        assert.equal(await count('user.update'), 1);
        assert.equal(await page.locator('.user-profile-link strong').textContent(), 'goncalo');
        assert.equal(
          await page.locator('.account-photo-form h3').textContent(),
          'Gonçalo Novo Almeida',
        );
        await set({ delay: 20, nextError: 'form_identifier_exists' });
        await page.getByLabel('Nome de utilizador *', { exact: true }).fill('ocupado');
        await page.getByRole('button', { name: 'Guardar perfil', exact: true }).click();
        await page.locator('[data-form-error-summary]').waitFor();
        assert.equal(
          await page.getByLabel('Nome de utilizador *', { exact: true }).inputValue(),
          'ocupado',
        );
        await page.locator('[data-form-error-summary] a').click();
        assert.equal(
          await page
            .getByLabel('Nome de utilizador *', { exact: true })
            .evaluate((n) => n === document.activeElement),
          true,
        );
        await set({ needsVerification: true, verified: false, mfa: true });
        await page.getByLabel('Nome de utilizador *', { exact: true }).fill('novo_nome');
        await page.getByRole('button', { name: 'Guardar perfil', exact: true }).click();
        const dialog = page.getByRole('dialog');
        await dialog.waitFor();
        if (process.env.PROFILE_REVIEW_SCREENSHOTS) {
          await page.waitForTimeout(350);
          await page.screenshot({
            path: path.join(
              process.env.PROFILE_REVIEW_SCREENSHOTS,
              width + '-' + theme + '-confirmar.png',
            ),
          });
        }
        await dialog.getByRole('button', { name: 'Código por email', exact: false }).click();
        await dialog.getByLabel('Código de confirmação', { exact: true }).fill('123456');
        await dialog.getByRole('button', { name: 'Confirmar identidade', exact: true }).click();
        await dialog.getByRole('button', { name: 'Aplicação autenticadora', exact: true }).click();
        await dialog.getByLabel('Código de confirmação', { exact: true }).fill('654321');
        await dialog.getByRole('button', { name: 'Confirmar identidade', exact: true }).click();
        await page.waitForFunction(() => !document.querySelector('dialog').open);
        await page.getByRole('status').filter({ hasText: 'Perfil atualizado.' }).waitFor();
        assert.equal(await page.locator('.user-profile-link strong').textContent(), 'novo_nome');
        assert.equal(await count('verification.second'), 1);
        const passwordEditor = page.locator('[aria-controls="password-editor"]');
        await passwordEditor.click();
        await fillPasswords('', 'short', 'different');
        await page.getByRole('button', { name: 'Alterar palavra-passe', exact: true }).click();
        assert.equal(await count('user.password'), 0);
        await page.locator('#account-new-password[aria-invalid=true]').waitFor();
        await page.waitForFunction(() =>
          document
            .querySelector('#password-editor')
            ?.closest('form')
            ?.querySelector('[data-form-error-summary]')
            ?.contains(document.activeElement),
        );
        await fillPasswords('Wrong!12345');
        await set({ nextError: 'form_password_incorrect' });
        await page.getByRole('button', { name: 'Alterar palavra-passe', exact: true }).click();
        await page.locator('#account-current-password[aria-invalid=true]').waitFor();
        assert.equal(
          await page.getByLabel('Nova palavra-passe', { exact: true }).inputValue(),
          'NewCorrect!12345',
        );
        await set({ nextError: 'form_password_pwned' });
        await fillPasswords();
        await page.getByRole('button', { name: 'Alterar palavra-passe', exact: true }).click();
        await page
          .getByText('Esta palavra-passe apareceu numa fuga de dados. Escolhe outra.', {
            exact: false,
          })
          .first()
          .waitFor();
        await fillPasswords();
        await page.getByRole('button', { name: 'Alterar palavra-passe', exact: true }).click();
        await page.getByRole('status').filter({ hasText: 'Palavra-passe atualizada.' }).waitFor();
        await passwordEditor.click();
        assert.equal(await page.getByLabel('Nova palavra-passe', { exact: true }).inputValue(), '');
        assert.equal(
          await page.getByLabel('Palavra-passe atual', { exact: true }).inputValue(),
          '',
        );
        const upload = page.locator('#account-avatar-file');
        await upload.setInputFiles({
          name: 'bad.svg',
          mimeType: 'image/svg+xml',
          buffer: Buffer.from('<svg/>'),
        });
        await page.locator('.account-photo-form [data-form-error-summary]').waitFor();
        assert.equal(await count('user.image'), 0);
        await upload.setInputFiles({
          name: 'big.png',
          mimeType: 'image/png',
          buffer: Buffer.alloc(5 * 1024 * 1024 + 1),
        });
        await page.locator('.account-photo-form [data-form-error-summary]').waitFor();
        assert.equal(await count('user.image'), 0);
        await upload.setInputFiles({
          name: 'broken.png',
          mimeType: 'image/png',
          buffer: Buffer.from('not an image'),
        });
        await page.locator('.account-photo-form [data-form-error-summary]').waitFor();
        assert.equal(await count('user.image'), 0);
        const png = Buffer.from(
          'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lXcAAAAASUVORK5CYII=',
          'base64',
        );
        await upload.setInputFiles({ name: 'avatar.png', mimeType: 'image/png', buffer: png });
        await page.getByAltText('Pré-visualização da nova fotografia').waitFor();
        await set({ nextError: 'image_upload_failed' });
        await page.getByRole('button', { name: 'Guardar fotografia', exact: true }).click();
        await page.locator('.account-photo-form [data-form-error-summary]').waitFor();
        assert.equal(await page.getByAltText('Pré-visualização da nova fotografia').count(), 1);
        await page.getByRole('button', { name: 'Guardar fotografia', exact: true }).click();
        await page.getByRole('status').filter({ hasText: 'Fotografia atualizada.' }).waitFor();
        assert.equal(await page.getByAltText('A tua fotografia').count(), 1);
        assert.equal(await page.locator('.user-profile-link .portrait img').count(), 1);
        await page.getByRole('button', { name: 'Remover fotografia', exact: true }).click();
        await page.getByRole('status').filter({ hasText: 'Fotografia removida.' }).waitFor();
        assert.equal(await page.locator('.user-profile-link .portrait img').count(), 0);
        await page.getByRole('button', { name: 'Adicionar email', exact: true }).click();
        await page.getByLabel('Adicionar novo email', { exact: true }).fill('novo@example.test');
        await page
          .getByRole('button', { name: 'Enviar código de verificação', exact: true })
          .click();
        await page.locator('#account-email-code').waitFor();
        await page.locator('#account-email-code').fill('000000');
        await page.getByRole('button', { name: 'Confirmar email', exact: true }).click();
        await page.locator('#account-email-code[aria-invalid=true]').waitFor();
        await page.locator('#account-email-code').fill('123456');
        await page.getByRole('button', { name: 'Confirmar email', exact: true }).click();
        await page.getByRole('status').filter({ hasText: 'Email verificado.' }).waitFor();
        await page.getByRole('button', { name: 'Definir como principal', exact: true }).click();
        await page.getByRole('status').filter({ hasText: 'Email principal atualizado.' }).waitFor();
        assert.equal(await count('user.email'), 1);
        if (process.env.PROFILE_REVIEW_SCREENSHOTS) {
          await page
            .getByRole('region', { name: 'Sessões ativas' })
            .evaluate((el) => el.scrollIntoView({ block: 'center' }));
          await page.waitForTimeout(350);
          await page.screenshot({
            path: path.join(
              process.env.PROFILE_REVIEW_SCREENSHOTS,
              width + '-' + theme + '-sessoes.png',
            ),
          });
        }
        await page
          .getByRole('region', { name: 'Sessões ativas' })
          .getByRole('button', { name: /Terminar sessão em Safari/ })
          .click();
        await page.getByRole('status').filter({ hasText: 'Sessão terminada.' }).waitFor();
        assert.equal(await count('session.revoke'), 1);
        await set({ needsVerification: true, verified: false, mfa: false });
        await page.getByLabel('Nome de utilizador *', { exact: true }).fill('cancelado');
        await page.getByRole('button', { name: 'Guardar perfil', exact: true }).click();
        await page.getByRole('dialog').waitFor();
        await page.getByRole('button', { name: 'Cancelar confirmação', exact: true }).click();
        await page
          .getByText('Confirmação cancelada. A alteração não foi concluída.', { exact: false })
          .first()
          .waitFor();
        assert.equal(
          await page.getByLabel('Nome de utilizador *', { exact: true }).inputValue(),
          'cancelado',
        );
        await set({ needsVerification: false, failReload: true });
        await page.getByRole('button', { name: 'Guardar perfil', exact: true }).click();
        await page
          .getByRole('button', { name: 'Confirmar estado da conta', exact: true })
          .waitFor();
        const writes = await count('user.update');
        assert.equal(
          await page.getByRole('button', { name: 'Guardar perfil', exact: true }).isDisabled(),
          true,
        );
        await set({ failReload: false });
        await page.getByRole('button', { name: 'Confirmar estado da conta', exact: true }).click();
        await page.getByRole('status').filter({ hasText: 'Perfil atualizado.' }).waitFor();
        assert.equal(await count('user.update'), writes, 'read retry does not repeat mutation');
        await page.evaluate(() => {
          window.accountReview.ctx.clerk.__internal_environment.userSettings.attributes.password.enabled = false;
          window.accountReview.ctx.user.passwordEnabled = false;
          window.accountReview.ctx.user.externalAccounts = [{ provider: 'Google' }];
        });
        await page.getByText('Esta conta usa Google.', { exact: false }).waitFor();
        assert.equal(await page.locator('#account-new-password').count(), 0);
        assert.equal(
          await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
          false,
        );
        await page.screenshot({
          path: path.join(appRoot, '.svelte-kit/account-profile-' + width + '-' + theme + '.png'),
          fullPage: true,
        });
      } finally {
        await context.close();
      }
    });

test(
  'account capabilities and creating a password without an existing one',
  { timeout: 90000 },
  async () => {
    const context = await browser.newContext({ viewport: { width: 390, height: 950 } }),
      page = await context.newPage();
    try {
      await page.goto(origin);
      await page.waitForFunction(() => window.reviewReady);
      await page.evaluate(() => {
        const r = window.accountReview;
        r.ctx.user.passwordEnabled = false;
        r.ctx.user.externalAccounts = [{ provider: 'Google' }];
        r.ctx.clerk.__internal_environment.userSettings.attributes.username.enabled = false;
      });
      await page.getByRole('button', { name: 'Criar palavra-passe', exact: true }).click();
      assert.equal(await page.locator('#account-current-password').count(), 0);
      assert.equal(await page.locator('#account-username').count(), 0);
      await page.getByLabel('Nova palavra-passe', { exact: true }).fill('NewCorrect!12345');
      await page
        .getByLabel('Confirmar nova palavra-passe', { exact: true })
        .fill('NewCorrect!12345');
      await page.getByRole('button', { name: 'Criar palavra-passe', exact: true }).click();
      await page.getByRole('status').filter({ hasText: 'Palavra-passe atualizada.' }).waitFor();
      assert.equal(
        await page
          .getByRole('button', { name: 'Opções avançadas de segurança', exact: true })
          .count(),
        0,
      );
      await page.evaluate(
        () =>
          (window.accountReview.ctx.clerk.__internal_environment.userSettings.attributes.authenticator_app =
            { enabled: true }),
      );
      await page
        .getByRole('button', { name: 'Gerir autenticação de dois fatores', exact: true })
        .click();
      assert.equal(
        await page.evaluate(
          () => window.accountReview.controls.calls.filter((c) => c === 'advanced.open').length,
        ),
        1,
      );
      await page.getByRole('button', { name: 'Fechar segurança', exact: true }).click();
      await page.evaluate(() => (window.accountReview.ctx.clerk.__internal_environment = null));
      await page
        .getByText('Não foi possível obter as opções da tua conta.', { exact: false })
        .waitFor();
      assert.equal(await page.locator('#account-first-name').count(), 0);
      assert.equal(await page.locator('#account-new-password').count(), 0);
    } finally {
      await context.close();
    }
  },
);

for (const width of [1366, 390])
  for (const theme of ['light', 'dark'])
    test(
      'compact profile and stable security modal ' + width + ' ' + theme,
      { timeout: 90000 },
      async () => {
        const context = await browser.newContext({ viewport: { width, height: 650 } }),
          page = await context.newPage();
        try {
          await page.goto(origin);
          await page.waitForFunction(() => window.reviewReady);
          await page.evaluate((t) => {
            document.documentElement.dataset.theme = t;
            window.accountReview.ctx.clerk.__internal_environment.userSettings.attributes.authenticator_app =
              { enabled: true };
          }, theme);
          const opener = page.getByRole('button', {
            name: 'Gerir autenticação de dois fatores',
            exact: true,
          });
          await opener.scrollIntoViewIfNeeded();
          await page.waitForTimeout(350);
          const geometry = () =>
            page.evaluate(() => {
              const r = document.querySelector('.account-identity').getBoundingClientRect();
              return { left: r.left, width: r.width, top: r.top, y: scrollY };
            });
          const before = await geometry();
          await opener.click();
          await page
            .getByRole('dialog', { name: 'Segurança do fornecedor', exact: true })
            .waitFor();
          const during = await geometry();
          for (const key of ['left', 'width', 'top', 'y'])
            assert.ok(Math.abs(before[key] - during[key]) < 1, 'stable ' + key);
          const extra = await page.evaluate(() => {
            const attr = document.documentElement.hasAttribute('data-account-security-open');
            const width = () =>
              document.body.getBoundingClientRect().width -
              parseFloat(getComputedStyle(document.body).paddingRight);
            const before = width();
            document.documentElement.removeAttribute('data-account-security-open');
            const after = width();
            if (attr) document.documentElement.setAttribute('data-account-security-open', '');
            return before - after;
          });
          if (width === 1366)
            assert.ok(
              extra > 0,
              'fixture reproduces double scrollbar compensation without the scoped fix',
            );
          await page
            .getByRole('dialog', { name: 'Segurança do fornecedor', exact: true })
            .evaluate((n) => {
              n.scrollTop = 200;
            });
          assert.equal((await geometry()).y, before.y);
          await page.getByRole('button', { name: 'Fechar segurança', exact: true }).click();
          await page.waitForTimeout(100);
          const after = await geometry();
          for (const key of ['left', 'width', 'top', 'y'])
            assert.ok(Math.abs(before[key] - after[key]) < 1, 'restored ' + key);
          assert.equal(await opener.evaluate((n) => n === document.activeElement), true);
          assert.equal(
            await page.evaluate(() =>
              document.documentElement.hasAttribute('data-account-security-open'),
            ),
            false,
          );
          assert.equal(
            await page.locator('.account-avatar').evaluate((n) => n.getBoundingClientRect().width),
            width === 390 ? 60 : 72,
          );
          assert.equal(await page.locator('.account-identity').count(), 1);
          assert.equal(
            await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
            false,
          );
          await page.screenshot({
            path: path.join(appRoot, '.svelte-kit/compact-profile-' + width + '-' + theme + '.png'),
            fullPage: true,
          });
        } finally {
          await context.close();
        }
      },
    );

for (const width of [1366, 390])
  for (const theme of ['light', 'dark'])
    test(
      'own account deletion with provider rejection and MFA ' + width + ' ' + theme,
      { timeout: 90000 },
      async () => {
        const context = await browser.newContext({ viewport: { width, height: 950 } }),
          page = await context.newPage();
        const count = () =>
          page.evaluate(
            () => window.accountReview.controls.calls.filter((c) => c === 'user.delete').length,
          );
        try {
          await page.goto(origin);
          await page.waitForFunction(() => window.reviewReady);
          await page.evaluate((t) => (document.documentElement.dataset.theme = t), theme);
          const opener = page.getByRole('button', { name: 'Eliminar a minha conta', exact: true }),
            dialog = page.locator('.account-delete-dialog');
          await opener.click();
          await dialog.waitFor();
          const notice = await dialog.innerText();
          assert.match(notice, /ambiente de\s+teste/);
          assert.match(notice, /não apaga viaturas, clientes, vendas, fotografias nem histórico/);
          await dialog
            .getByRole('button', { name: 'Eliminar definitivamente a minha conta', exact: true })
            .click();
          assert.equal(await count(), 0);
          await dialog.getByRole('button', { name: 'Manter a conta', exact: true }).click();
          assert.equal(await count(), 0);
          await opener.click();
          await dialog
            .getByLabel('Escreve ELIMINAR para confirmar', { exact: true })
            .fill('ELIMINAR');
          await dialog.getByRole('checkbox').check();
          await page.evaluate(() => (window.accountReview.controls.nextError = 'form_not_allowed'));
          await dialog
            .getByRole('button', { name: 'Eliminar definitivamente a minha conta', exact: true })
            .click();
          await dialog.locator('[data-form-error-summary]').waitFor();
          assert.equal(
            await dialog
              .getByLabel('Escreve ELIMINAR para confirmar', { exact: true })
              .inputValue(),
            'ELIMINAR',
          );
          assert.equal(await dialog.getByRole('checkbox').isChecked(), true);
          await page.evaluate(() =>
            Object.assign(window.accountReview.controls, {
              needsVerification: true,
              verified: false,
              mfa: true,
              delay: 150,
            }),
          );
          await dialog
            .getByRole('button', { name: 'Eliminar definitivamente a minha conta', exact: true })
            .click();
          await dialog.locator('form').evaluate((n) => {
            n.requestSubmit();
            n.requestSubmit();
          });
          const verification = page.getByRole('dialog', {
            name: 'Confirma a tua identidade',
            exact: true,
          });
          await verification.waitFor();
          await verification
            .getByRole('button', { name: 'Código por email', exact: false })
            .click();
          await verification.getByLabel('Código de confirmação', { exact: true }).fill('000000');
          await verification
            .getByRole('button', { name: 'Confirmar identidade', exact: true })
            .click();
          await verification.locator('[data-form-error-summary]').waitFor();
          assert.equal(
            await page.evaluate(() => window.accountReview.controls.deletedIds.length),
            0,
          );
          await verification.getByLabel('Código de confirmação', { exact: true }).fill('123456');
          await verification
            .getByRole('button', { name: 'Confirmar identidade', exact: true })
            .click();
          await verification
            .getByRole('button', { name: 'Aplicação autenticadora', exact: true })
            .click();
          await verification.getByLabel('Código de confirmação', { exact: true }).fill('654321');
          await verification
            .getByRole('button', { name: 'Confirmar identidade', exact: true })
            .click();
          await page.waitForFunction(() =>
            window.accountReview.controls.redirects.includes('/?conta=eliminada'),
          );
          assert.deepEqual(await page.evaluate(() => window.accountReview.controls.deletedIds), [
            'user-fixture',
          ]);
          assert.equal(await count(), 3);
          assert.deepEqual(
            await page.evaluate(() => window.accountReview.controls.signedOutSessions),
            ['session-current'],
          );
          assert.equal(await page.evaluate(() => window.accountReview.ctx.user), null);
          assert.equal(
            await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
            false,
          );
        } finally {
          await context.close();
        }
      },
    );

test(
  'deletion disabled, identity changes, cancellation and uncertain result never repeat a mutation',
  { timeout: 90000 },
  async () => {
    const context = await browser.newContext({ viewport: { width: 390, height: 950 } }),
      page = await context.newPage();
    try {
      await page.goto(origin);
      await page.waitForFunction(() => window.reviewReady);
      await page.evaluate(() => (window.accountReview.ctx.user.deleteSelfEnabled = false));
      await page
        .getByText('A eliminação da própria conta não está permitida', { exact: false })
        .waitFor();
      assert.equal(
        await page.getByRole('button', { name: 'Eliminar a minha conta', exact: true }).count(),
        0,
      );
      await page.evaluate(() => (window.accountReview.ctx.user.deleteSelfEnabled = true));
      const opener = page.getByRole('button', { name: 'Eliminar a minha conta', exact: true });
      await opener.click();
      await page.evaluate(() => (window.accountReview.ctx.user.id = 'other-user'));
      await page.waitForFunction(() => !document.querySelector('.account-delete-dialog').open);
      assert.equal(
        await page.evaluate(() => window.accountReview.controls.calls.includes('user.delete')),
        false,
      );
      await page.evaluate(() => (window.accountReview.ctx.user.id = 'user-fixture'));
      await opener.click();
      const dialog = page.locator('.account-delete-dialog');
      await dialog.getByLabel('Escreve ELIMINAR para confirmar', { exact: true }).fill('ELIMINAR');
      await dialog.getByRole('checkbox').check();
      await page.evaluate(() =>
        Object.assign(window.accountReview.controls, { needsVerification: true, verified: false }),
      );
      await dialog
        .getByRole('button', { name: 'Eliminar definitivamente a minha conta', exact: true })
        .click();
      await page.getByRole('button', { name: 'Cancelar confirmação', exact: true }).click();
      await dialog
        .getByText('Confirmação cancelada. A conta não foi eliminada.', { exact: false })
        .first()
        .waitFor();
      assert.deepEqual(await page.evaluate(() => window.accountReview.controls.deletedIds), []);
      await page.evaluate(() =>
        Object.assign(window.accountReview.controls, {
          needsVerification: false,
          nextTransportError: true,
        }),
      );
      await dialog
        .getByRole('button', { name: 'Eliminar definitivamente a minha conta', exact: true })
        .click();
      await dialog
        .getByRole('button', { name: 'Verificar estado da conta', exact: true })
        .waitFor();
      const writes = await page.evaluate(
        () => window.accountReview.controls.calls.filter((c) => c === 'user.delete').length,
      );
      await dialog.getByRole('button', { name: 'Verificar estado da conta', exact: true }).click();
      await dialog.getByText('A conta continua disponível.', { exact: false }).waitFor();
      assert.equal(
        await page.evaluate(
          () => window.accountReview.controls.calls.filter((c) => c === 'user.delete').length,
        ),
        writes,
      );
      assert.deepEqual(await page.evaluate(() => window.accountReview.controls.deletedIds), []);
      await dialog.getByRole('button', { name: 'Manter a conta', exact: true }).click();
      assert.deepEqual(await page.evaluate(() => window.accountReview.controls.redirects), []);
    } finally {
      await context.close();
    }
  },
);

for (const width of [1366, 390])
  for (const theme of ['light', 'dark'])
    test(
      'matching deletion pattern and identity settings navigation ' + width + ' ' + theme,
      { timeout: 90000 },
      async () => {
        const context = await browser.newContext({ viewport: { width, height: 950 } }),
          page = await context.newPage();
        page.setDefaultTimeout(8000);
        page.setDefaultNavigationTimeout(60000);
        try {
          await page.goto(origin + '/?comparison=1');
          await page.waitForFunction(() => window.reviewReady);
          await page.evaluate((t) => (document.documentElement.dataset.theme = t), theme);
          await page.getByRole('heading', { name: 'Eliminar conta', exact: true }).waitFor();
          const recipe = (selector) =>
            page.locator(selector).evaluate((n) => {
              const s = getComputedStyle(n);
              return {
                display: s.display,
                direction: s.flexDirection,
                padding: s.padding,
                gap: s.gap,
                border: s.borderColor,
                radius: s.borderRadius,
                background: s.backgroundColor,
                color: s.color,
                size: s.fontSize,
                weight: s.fontWeight,
              };
            });
          assert.deepEqual(await recipe('.account-danger-zone'), await recipe('.vehicle-deletion'));
          for (const suffix of [' h2', ' p']) {
            const a = await recipe('.account-danger-zone' + suffix),
              b = await recipe('.vehicle-deletion' + suffix);
            assert.equal(a.size, b.size);
            assert.equal(a.weight, b.weight);
            assert.equal(a.color, b.color);
          }
          assert.equal(await page.locator('.account-danger-zone .account-eyebrow').count(), 0);
          const heading = await recipe('.account-danger-zone h2');
          assert.equal(await page.locator('.account-danger-zone h2 svg').count(), 1);
          assert.equal((await recipe('.account-delete-action')).color, heading.color);
          const semanticColor = async (token) =>
            page.evaluate((token) => {
              const el = document.createElement('span');
              el.style.color = 'var(' + token + ')';
              document.body.appendChild(el);
              const color = getComputedStyle(el).color;
              el.remove();
              return color;
            }, token);
          assert.equal(heading.color, await semanticColor('--color-danger'));
          assert.equal(
            (await recipe('.account-danger-zone p')).color,
            await semanticColor('--color-text-muted'),
          );
          assert.notEqual((await recipe('.account-danger-zone p')).color, heading.color);
          assert.equal(await page.locator('.account-delete-action svg').count(), 1);
          assert.equal(await page.locator('.sidebar nav a[href="/definicoes"]').count(), 0);
          await page.getByRole('button', { name: 'Abrir navegação', exact: true }).click();
          await page.waitForTimeout(300);
          if (width >= 768) {
            await page.getByRole('button', { name: 'Colapsar menu', exact: true }).click();
            await page.waitForTimeout(300);
            const bounds = await page
              .locator('.user-profile-link .portrait')
              .evaluate((n) => ({
                avatar: n.getBoundingClientRect().toJSON(),
                sidebar: n.closest('.sidebar').getBoundingClientRect().toJSON(),
              }));
            assert.ok(bounds.avatar.right <= bounds.sidebar.right);
            await page.getByRole('button', { name: 'Expandir menu', exact: true }).click();
            await page.waitForTimeout(300);
          }
          const link = page.getByRole('link', { name: 'Definições de goncalo', exact: true });
          assert.equal(await link.locator('.portrait').count(), 1);
          assert.equal(
            (await link.locator('div').textContent()).replace(/\s+/g, ''),
            'goncaloDefinições',
          );
          assert.equal(await link.locator('button').count(), 0);
          assert.equal(await page.locator('.user-footer > button').count(), 1);
          assert.equal(await link.getAttribute('href'), '/definicoes');
          await page.keyboard.press('Tab');
          await link.focus();
          assert.equal(
            await link.evaluate(
              (n) => n.matches(':focus-visible') && getComputedStyle(n).outlineStyle !== 'none',
            ),
            true,
          );
          await page.screenshot({
            path: path.join(appRoot, '.svelte-kit/delete-pattern-' + width + '-' + theme + '.png'),
            fullPage: true,
          });
          await page.route('**/definicoes', (r) =>
            r.fulfill({
              contentType: 'text/html; charset=utf-8',
              body: '<h1>Definições de teste</h1>',
            }),
          );
          await link.click();
          await page.waitForURL('**/definicoes');
          await page.getByRole('heading', { name: 'Definições de teste', exact: true }).waitFor();
        } catch (error) {
          console.error(error);
          throw error;
        } finally {
          await context.close();
        }
      },
    );

for (const [width, height, theme, reduced] of [
  [320, 568, 'dark', true],
  [390, 844, 'light', false],
  [1366, 700, 'dark', false],
]) {
  test('foco na verificação e regresso à mesma edição ' + width, { timeout: 60_000 }, async () => {
    const page = await browser.newPage({
      viewport: { width, height },
      reducedMotion: reduced ? 'reduce' : 'no-preference',
      hasTouch: width < 600,
    });
    const capture = async (label) => {
      await page.waitForTimeout(reduced ? 80 : 360);
      if (process.env.PROFILE_REVIEW_SCREENSHOTS)
        await page.screenshot({
          path: path.join(
            process.env.PROFILE_REVIEW_SCREENSHOTS,
            width + '-' + theme + '-' + label + '.png',
          ),
        });
    };
    const position = async (dialog) => {
      const info = await dialog.evaluate((el) => {
        const r = el.getBoundingClientRect();
        const focus = document.activeElement?.getBoundingClientRect();
        return {
          x: Math.abs(r.left + r.right - document.documentElement.clientWidth),
          y: Math.abs(r.top + r.bottom - innerHeight),
          overflow: el.scrollWidth - el.clientWidth,
          focused:
            el.contains(document.activeElement) && focus?.top >= r.top && focus?.bottom <= r.bottom,
          motion: el.getAnimations().length,
        };
      });
      assert.ok(
        info.x <= 2 && info.y <= 2 && info.overflow < 2 && info.focused,
        JSON.stringify(info),
      );
      if (reduced) assert.equal(info.motion, 0);
    };
    try {
      await page.goto(origin);
      await page.waitForFunction(() => window.reviewReady);
      await page.evaluate((t) => {
        document.documentElement.dataset.theme = t;
        Object.assign(window.accountReview.controls, {
          needsVerification: true,
          verified: false,
          mfa: true,
          delay: 35,
        });
      }, theme);
      const input = page.getByLabel('Nome *', { exact: true });
      await input.fill('Ana');
      await capture('editar');
      const style = await input.evaluate((el) => {
        const css = getComputedStyle(el);
        return {
          height: el.getBoundingClientRect().height,
          radius: css.borderRadius,
          size: css.fontSize,
          bg: css.backgroundColor,
        };
      });
      assert.ok(style.height >= 48 && parseInt(style.radius) >= 12, JSON.stringify(style));
      const submit = page.getByRole('button', { name: 'Guardar perfil', exact: true });
      await submit.focus();
      await page.keyboard.press('Enter');
      const dialog = page.getByRole('dialog', { name: 'Confirma a tua identidade' });
      await dialog.waitFor();
      const email = dialog.getByRole('button', { name: /Código por email/ });
      await email.waitFor();
      await capture('metodo');
      await position(dialog);
      assert.equal(
        await dialog
          .getByRole('button', { name: 'Palavra-passe', exact: true })
          .evaluate((el) => el === document.activeElement),
        true,
      );
      await page.keyboard.press('Tab');
      assert.equal(await email.evaluate((el) => el === document.activeElement), true);
      await page.keyboard.press('Enter');
      const code = dialog.getByLabel('Código de confirmação', { exact: true });
      await code.waitFor();
      await capture('codigo');
      assert.equal(await code.evaluate((el) => el === document.activeElement), true);
      await position(dialog);
      if (width < 600) {
        await page.setViewportSize({ width, height: width === 320 ? 272 : 336 });
        await capture('teclado');
        await position(dialog);
        for (const name of ['Confirmar identidade', 'Cancelar confirmação']) {
          const control = await dialog.getByRole('button', { name, exact: true }).boundingBox();
          assert.ok(
            control.y >= 0 && control.y + control.height < (width === 320 ? 272 : 336) - 8,
            JSON.stringify(control),
          );
        }
      }
      await page.keyboard.press('Escape');
      await page.locator('[data-form-error-summary]').waitFor();
      await capture('regresso');
      assert.equal(await input.inputValue(), 'Ana');
      assert.equal(
        await page.evaluate(
          () => document.activeElement?.closest('[data-form-error-summary]') != null,
        ),
        true,
      );
      assert.equal(
        await page.evaluate(
          () => window.accountReview.controls.calls.filter((c) => c === 'user.update').length,
        ),
        1,
      );
      await page.setViewportSize({ width, height });
      const opener = page.getByRole('button', { name: 'Eliminar a minha conta', exact: true });
      await opener.click();
      const deletion = page.getByRole('dialog', { name: 'Esta ação é permanente' });
      await capture('seguranca');
      await position(deletion);
      await page.keyboard.press('Escape');
      await deletion.waitFor({ state: 'hidden' });
      assert.equal(await opener.evaluate((el) => el === document.activeElement), true);
      assert.equal(
        await page.evaluate(() => window.accountReview.controls.calls.includes('user.delete')),
        false,
      );
    } finally {
      await page.close();
    }
  });
}

// Guard both sides of the feedback contract. The controls without a surface
// exercise app.css directly, even if a component has its own box-shadow reset.
for (const theme of ['dark', 'light']) {
  test('feedback without inline rectangles and with button surfaces ' + theme, async () => {
    const page = await browser.newPage({ viewport: { width: 1366, height: 900 } });
    try {
      await page.goto(origin + '/?feedback=1');
      await page.waitForFunction(() => window.reviewReady);
      await page.evaluate((theme) => {
        document.documentElement.dataset.theme = theme;
        Object.assign(window.accountReview.ctx.user, {
          hasImage: true,
          imageUrl: 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==',
        });
      }, theme);
      const appearance = (control) =>
        control.evaluate((node) => {
          const s = getComputedStyle(node);
          return {
            foreground: s.color,
            fill: s.backgroundColor,
            shadow: s.boxShadow,
            opacity: s.opacity,
            size: [node.offsetWidth, node.offsetHeight],
            focus: s.outlineStyle,
          };
        });
      const moveAway = () => page.mouse.move(2, 2);
      const sample = async (control) => {
        await moveAway();
        await control.scrollIntoViewIfNeeded();
        await page.waitForTimeout(185);
        const idle = await appearance(control);
        await control.hover();
        await page.waitForTimeout(185);
        const hover = await appearance(control);
        await page.mouse.down();
        await page.waitForTimeout(185);
        const pressed = await appearance(control);
        await moveAway();
        await page.mouse.up();
        assert.deepEqual(hover.size, idle.size);
        assert.deepEqual(pressed.size, idle.size);
        return { idle, hover, pressed };
      };
      for (const label of ['Alterar palavra-passe', 'Remover fotografia', 'Atualizar sessões']) {
        const action = page.getByRole('button', { name: label, exact: true });
        const { idle, hover, pressed } = await sample(action);
        assert.ok(idle.size[1] >= 44, label);
        assert.notEqual(hover.foreground, idle.foreground, label);
        assert.notEqual(pressed.opacity, hover.opacity, label);
        for (const state of [hover, pressed]) {
          assert.equal(state.shadow, 'none', label);
          assert.equal(state.fill, 'rgba(0, 0, 0, 0)', label);
        }
        await action.focus();
        await page.keyboard.press('Shift+Tab');
        await page.keyboard.press('Tab');
        assert.equal(await action.evaluate((node) => node.matches(':focus-visible')), true, label);
        assert.notEqual((await appearance(action)).focus, 'none', label);
      }
      for (const probe of await page.locator('[data-inline-check]').all()) {
        const { idle, hover, pressed } = await sample(probe);
        for (const state of [hover, pressed]) {
          assert.equal(state.shadow, 'none');
          assert.equal(state.fill, idle.fill);
        }
      }
      const buttons = page.locator('.framing-actions button');
      assert.equal(await buttons.count(), 2);
      for (const action of await buttons.all()) {
        const { idle, hover, pressed } = await sample(action);
        assert.notDeepEqual([idle.shadow, idle.fill], [hover.shadow, hover.fill]);
        assert.notDeepEqual([pressed.shadow, pressed.fill], [hover.shadow, hover.fill]);
      }
    } finally {
      await page.close();
    }
  });
}
