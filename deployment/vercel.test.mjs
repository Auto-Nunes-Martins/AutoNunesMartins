import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
const config = JSON.parse(readFileSync(new URL('vercel.json', root), 'utf8'));

test('Vercel routes public requests without exposing the private CRM API', () => {
  const match = (path) =>
    config.rewrites.find(({ source }) => new RegExp('^' + source + '$').test(path))?.destination
      .service;
  assert.deepEqual(Object.keys(config.services).sort(), ['backend', 'crm', 'website']);
  for (const path of ['/', '/viaturas', '/api/contact', '/api/newsletter', '/crm-outro', '/api/customers']) {
    assert.equal(match(path), 'website', path);
  }
  for (const path of ['/crm', '/crm/', '/crm/_app/file.js', '/crm/api/users'])
    assert.equal(match(path), 'crm', path);
  for (const path of ['/api/public/vehicles', '/api/public/reviews/id/avatar/1'])
    assert.equal(match(path), 'backend', path);
  for (const name of ['website', 'crm']) {
    assert.deepEqual(config.services[name].bindings, [
      { type: 'service', service: 'backend', format: 'url', env: 'INTERNAL_BACKEND_URL' },
    ]);
  }
  const backend = config.services.backend;
  assert.ok(existsSync(new URL(backend.root + '/' + backend.entrypoint, root)));
  assert.equal(backend.buildCommand, 'corepack yarn build:vercel');
});

test('Vercel uses the repository Yarn version for every workspace', () => {
  const manifest = JSON.parse(readFileSync(new URL('package.json', root), 'utf8'));
  assert.match(manifest.packageManager, /^yarn@4\.\d+\.\d+$/);
  for (const service of Object.values(config.services)) {
    assert.equal(service.installCommand, 'corepack yarn install --immutable');
    assert.match(service.buildCommand, /^corepack yarn build(?:$|:)/);
  }
});

test('Vercel and Fly builds select their own adapters and CRM base paths', () => {
  for (const vercel of ['0', '1']) {
    const script = `
      import site from './apps/website/svelte.config.js';
      import crm from './apps/crm/svelte.config.js';
      console.log(JSON.stringify([site.kit.adapter.name,crm.kit.adapter.name,crm.kit.paths.base, process.env.PUBLIC_BACKEND_URL]));
    `;
    const name = vercel === '1' ? '@sveltejs/adapter-vercel' : '@sveltejs/adapter-node';
    const result = execFileSync(process.execPath, ['--input-type=module', '-e', script], {
      cwd: fileURLToPath(root),
      encoding: 'utf8',
      env: {
        ...process.env,
        VERCEL: vercel,
        CRM_BASE_PATH: '/custom',
        PUBLIC_BACKEND_URL: 'https://test.invalid',
      },
    });
    assert.deepEqual(JSON.parse(result), [
      name,
      name,
      vercel === '1' ? '/crm' : '/custom',
      vercel === '1' ? '' : 'https://test.invalid',
    ]);
  }
});
