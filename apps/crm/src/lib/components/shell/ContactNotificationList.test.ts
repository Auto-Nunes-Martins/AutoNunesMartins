import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

it('escapes shared previews and explicitly labels removal for the whole team', () => {
  const componentPath = fileURLToPath(new URL('./ContactNotificationList.svelte', import.meta.url));
  // Use native Node module loading for the SSR compiler, independent of the TS-only Vitest config.
  const script = `
    import { compile } from 'svelte/compiler';
    import { render } from 'svelte/server';
    import { readFileSync } from 'node:fs';
    import { createRequire } from 'node:module';
    import { pathToFileURL } from 'node:url';
    const require = createRequire(process.cwd() + '/package.json');
    const source = readFileSync(${JSON.stringify(componentPath)}, 'utf8')
      .replace("import { ArrowRight, Check, Ellipsis, Trash2, X } from 'lucide-svelte';", 'const Check = () => {}, ArrowRight = Check, Ellipsis = Check, Trash2 = Check, X = Check;')
      .replace("import Portrait from '$lib/components/common/Portrait.svelte';", 'const Portrait = () => {};')
      .replace("import { swipeReveal } from './swipeReveal';", '')
      .replace("import { crmPath } from '$lib/paths';", "const crmPath = path => '/crm' + path;");
    const built = compile(source, { generate: 'server', filename: 'ContactNotificationList.svelte' });
    const code = built.js.code.replaceAll("'svelte/internal/server'", JSON.stringify(pathToFileURL(require.resolve('svelte/internal/server')).href));
    const component = await import('data:text/javascript,' + encodeURIComponent(code));
    const result = render(component.default, { props: {
      items: [
        { id: 'contact:one', name: '<script>alert(1)</script>', subject: 'Conceição & revisão ç', createdAt: '2026-10-27T12:00:00Z' },
        { id: 'contact:two', name: 'João', draftKey: 'a'.repeat(64), subject: 'Visita', createdAt: '2026-10-27T12:01:00Z' },
        { id: 'contact:three', name: 'Maria', opportunityId: 'fixture-opportunity', subject: 'Visita', createdAt: '2026-10-27T12:02:00Z' },
        { id: 'contact:mail', name: 'Ana', inboxThreadId: 'pending', subject: 'Proposta', createdAt: '2026-10-27T12:03:00Z' },
        { id: 'contact:reply', name: 'Rita', inboxThreadId: 'linked', opportunityId: 'existing', subject: 'Retoma', createdAt: '2026-10-27T12:04:00Z' },
      ], onDelete: () => {},
    } });
    process.stdout.write(result.body);
  `;
  const html = execFileSync(process.execPath, ['--input-type=module', '-e', script], {
    encoding: 'utf8',
  });
  expect(html).not.toContain('<script>alert(1)</script>');
  expect(html).toContain('&lt;script>');
  expect(html).toContain('Conceição &amp; revisão ç');
  expect(html).toContain('Eliminar para todos');
  expect(html).toContain('/crm/tarefas/nova?contacto=' + 'a'.repeat(64));
  expect(html).toContain('/crm/tarefas/nova?aviso=contact%3Aone');
  expect(html).toContain('/crm/oportunidades?id=fixture-opportunity');
  expect(html).toContain('/crm/oportunidades?caixa=entrada&amp;email=pending');
  expect(html).toContain('Rever email');
  expect(html).toContain('Abrir pedido');
  expect(html).toContain('/crm/oportunidades?id=existing&amp;conversa=linked#history-title');
  expect(html).not.toContain('email=linked');
  expect(html).toContain('Contactos do site e por email');
  expect(html).toContain('para toda a equipa');
  expect(html).not.toContain('mantém o email');
  expect(html).not.toContain('Lida por si');
  expect(html).toContain('2026-10-27T12:00:00Z');
});
