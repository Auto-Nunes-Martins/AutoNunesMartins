import { descriptionPreviewNodes } from '@anm/types/richDescription';
import { framingStyle, licensePlatePtSchema } from '@anm/types';
import { dashboardPhotoFraming } from '$lib/highlights/dashboardPhotoFraming';
import { photoAttrs } from '$lib/photos/vehicleImage';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compile } from 'svelte/compiler';
import { render } from 'svelte/server';
import * as svelte from 'svelte';
import * as motion from 'svelte/motion';
import { readable } from 'svelte/store';
// @ts-expect-error Compiler-generated server components use this runtime.
import * as runtime from 'svelte/internal/server';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import * as week from './dashboard/week';
import * as dayClock from './task/lisbonClock';
import {scrollCues} from '$lib/interactions/scrollCues';
import {humanEvent} from '$lib/activity/humanEvent';
import * as format from '$lib/utils/format';
import * as taskPresentation from '$lib/components/task/presentation';
import { linkedRow } from '$lib/lists/linkedRow';
import { activityHref } from '$lib/activity/activityNavigation';
import { publicVehiclePhotoUrl } from '$lib/photos/publicVehiclePhoto';
import { publicVehicleUrl } from '$lib/utils/publicVehicleUrl';

// Render the actual overview components. Icons are decorative; panel snippets
// and all operational text/links are rendered by their real components.
type OverviewComponent = svelte.Component<Record<string, unknown>>;
const cache = new Map<string, OverviewComponent>();
function fromSource(source: string, file: string): OverviewComponent {
  let code = compile(source, { generate: 'server', filename: file }).js.code;
  const imports: unknown[] = [];
  const ast = ts.createSourceFile(file + '.js', code, ts.ScriptTarget.Latest, true);
  const replacements: { start: number; end: number; code: string }[] = [];
  for (const node of ast.statements) {
    if (!ts.isImportDeclaration(node) || !ts.isStringLiteral(node.moduleSpecifier)) continue;
    const specifier = node.moduleSpecifier.text;
    let value: unknown;
    if (specifier === 'svelte/internal/server') value = runtime;
    else if (specifier === '$lib/activity/humanEvent') value={humanEvent};
    else if (specifier === '$lib/interactions/scrollCues') value={scrollCues};
    else if (specifier === '$lib/components/task/lisbonClock') value=dayClock;
    else if (specifier === './week') value = week;
    else if (specifier === 'svelte') value = svelte;
    else if (specifier === 'svelte/motion') value = motion;
    else if (['svelte/animate', 'svelte/transition', 'svelte/easing'].includes(specifier))
      value = {};
    else if (specifier === 'svelte-sonner') value = {};
    else if (specifier === '$lib/stores/reducedMotion') value = { reducedMotion: readable(false) };
    else if (specifier === 'lucide-svelte') value = new Proxy({}, { get: () => icon });
    else if (specifier === '$lib/paths') value = { crmPath: (path: string) => path };
    else if (specifier === '$env/static/public')
      value = {
        PUBLIC_BACKEND_URL: 'https://backend.example',
        PUBLIC_WEBSITE_URL: 'https://website.example',
      };
    else if (specifier === '../vehicle/BrandLogo.svelte') value = {default:icon};
    else if (specifier === '@anm/types/richDescription') value = { descriptionPreviewNodes };
    else if (specifier === '@anm/types') value = { framingStyle, licensePlatePtSchema };
    else if (specifier === '$lib/highlights/dashboardPhotoFraming')
      value = { dashboardPhotoFraming };
    else if (specifier === '$lib/photos/publicVehiclePhoto') value = { publicVehiclePhotoUrl };
    else if (specifier === '$lib/utils/publicVehicleUrl') value = { publicVehicleUrl };
    else if (specifier === '$app/navigation') value = { invalidateAll: async () => {} };
    else if (specifier === '$lib/auth/session')
      value = {
        sessionFetch: () => {
          throw new Error('Unexpected SSR fetch');
        },
      };
    else if (specifier === '$lib/utils/format') value = format;
    else if (specifier === '$lib/components/task/presentation') value = taskPresentation;
    else if (specifier === '$lib/components/task/taskSavedToast') value = {};
    else if (specifier === '$lib/lists/linkedRow') value = { linkedRow };
    else if (specifier === '$lib/activity/activityNavigation') value = { activityHref };
    // This text/navigation test stubs decorative event icons as above.
    else if (specifier === '$lib/activity/activityPresentation')
      value = {
        activityStyle: () => ({ icon, color: 'var(--color-info)', label: 'Evento' }),
        activityContextText: () => null,
      };
    else if (specifier === '$lib/photos/vehicleImage')
      value = { photoFallback: () => ({}), photoAttrs };
    else if (specifier.endsWith('.svelte'))
      value = {
        default: load(
          specifier.startsWith('$lib/')
            ? resolve(lib, specifier.slice(5))
            : resolve(dirname(file), specifier),
        ),
      };
    else throw new Error('Unexpected overview dependency: ' + specifier);
    const index = imports.push(value) - 1;
    const declarations: string[] = [];
    if (node.importClause?.name)
      declarations.push(`const ${node.importClause.name.text} = imports[${index}].default;`);
    const bindings = node.importClause?.namedBindings;
    if (bindings && ts.isNamespaceImport(bindings))
      declarations.push(`const ${bindings.name.text} = imports[${index}];`);
    if (bindings && ts.isNamedImports(bindings))
      for (const binding of bindings.elements)
        declarations.push(
          `const ${binding.name.text} = imports[${index}][${JSON.stringify(binding.propertyName?.text ?? binding.name.text)}];`,
        );
    replacements.push({ start: node.getStart(ast), end: node.end, code: declarations.join('\n') });
  }
  for (const replacement of replacements.reverse())
    code = code.slice(0, replacement.start) + replacement.code + code.slice(replacement.end);
  code = code.replace('export default function', 'return function');
  return new Function('imports', code)(imports);
}
const lib = fileURLToPath(new URL('../', import.meta.url));
const icon = fromSource('<svg aria-hidden="true"></svg>', 'OverviewIcon.svelte');
function load(file: string): OverviewComponent {
  if (!cache.has(file)) cache.set(file, fromSource(readFileSync(file, 'utf8'), file));
  return cache.get(file)!;
}
const component = (name: string) => load(resolve(lib, 'components/dashboard', name + '.svelte'));
const text = (html: string) =>
  html
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

describe('dashboard operational overview', () => {
  it.each([false, true])(
    'renders usable showcase photo candidates with versioned path: %s',
    (versioned) => {
      const version = 'a'.repeat(64);
      const path = '/api/public/vehicles/test-car-abcdef123456/photos/0';
      const html = render(component('FeaturedVehicleHero'), {
        props: {
          highlights: [
            {
              id: 'vehicle-test',
              licensePlate: null,
              photoIndex: 0,
              framing: { desktop: { x: 90, y: 90 }, mobile: { x: 90, y: 90 } },
              vehicle: {
                brand: 'Test',
                model: 'Car',
                year: 2022,
                fuel: 'GASOLINE',
                mileage: 1000,
                price: '15000',
                description: versioned
                  ? '<p><strong style="color:lime">Revisão</strong> <a href="https://invalid.example/">feita</a></p>'
                  : null,
                availability: 'AVAILABLE',
                photos: [path + (versioned ? `?v=${version}` : '')],
                galleryFraming: [{ desktop: { x: 24, y: 62 }, mobile: { x: 41, y: 70 } }],
              },
            },
          ],
        },
      }).body.replaceAll('&amp;', '&');
      const src = html.match(/<img[^>]+src="([^"]+)"/)?.[1];
      if (versioned) {
        expect(html.replace(/<!--.*?-->/g, '')).toMatch(
          /<strong(?: class="svelte-[\w-]+")?>Revisão<\/strong> feita/,
        );
        expect(html).not.toContain('invalid.example');
        expect(html).not.toContain('color:lime');
      } else {
        expect(html).toContain('Destaques do site');
        expect(html).toContain('Abrir ficha de Test Car');
        expect(html).not.toContain('undefined');
      }
      expect(html).toContain('--photo-desktop:24% 62%;--photo-mobile:41% 70%');
      const srcset = html.match(/<img[^>]+srcset="([^"]+)"/)?.[1];
      expect(srcset).toBeDefined();
      const candidates = srcset!.split(', ').map((candidate) => candidate.split(' ')[0]!);
      expect(candidates).toHaveLength(4);
      for (const candidate of [src!, ...candidates]) {
        const url = new URL(candidate);
        expect(url.origin).toBe('https://backend.example');
        expect(url.pathname).toBe(path);
        expect(url.searchParams.get('v')).toBe(versioned ? version : null);
        expect(url.searchParams.getAll('w')).toHaveLength(1);
        expect([320, 800, 1600, 2560]).toContain(Number(url.searchParams.get('w')));
        expect(candidate.match(/\?/g)).toHaveLength(1);
      }
    },
  );

  it('shows urgency, overdue status, due dates and general/assigned tasks before opening a task', () => {
    const html = render(component('TodayTasks'), {
      props: {
        currentUserId: 'test-user',
        items: [
          {
            id: 'task-general',
            title: 'Confirmar documentação da entrega',
            priority: 'URGENT',
            status: 'PENDING',
            dueDate: '2026-10-14T12:00:00Z',
            assignee: null,
            isOverdue: true,
          },
          {
            id: 'task-assigned',
            title: 'Preparar visita e proposta comercial',
            priority: 'HIGH',
            status: 'IN_PROGRESS',
            dueDate: '2026-10-15T14:00:00Z',
            assignee: { id: 'test-user', name: 'Utilizador de teste' },
            isOverdue: false,
          },
        ],
      },
    }).body;
    const content = text(html);
    for (const expected of [
      'Confirmar documentação da entrega',
      'Urgente',
      '14/10',
      'Geral',
      '15/10',
      'A meu cargo',
    ])
      expect(content).toContain(expected);
    expect(html).toMatch(/title="[^"]*Utilizador de teste/);
    expect(content).toMatch(/atras/i);
    expect(html).toContain('/tarefas/task-general/editar');
    expect(html).toContain('/tarefas/task-assigned/editar');
  });
  it('orders overdue work first and limits completion to own or general tasks', () => {
    const base = { priority: 'LOW', status: 'TODO', dueDate: null, isOverdue: false };
    const html = render(component('TodayTasks'), {
      props: {
        currentUserId: 'me',
        items: [
          {
            ...base,
            id: 'other',
            title: 'Outra pessoa',
            priority: 'URGENT',
            assignee: { id: 'other-user', name: 'Responsável adicional' },
          },
          { ...base, id: 'late', title: 'Prazo ultrapassado', isOverdue: true, assignee: null },
          { ...base, id: 'mine', title: 'Tarefa própria', assignee: { id: 'me', name: 'Eu' } },
        ],
      },
    }).body;
    expect(text(html)).toContain('Responsável adicional');
    expect(html.indexOf('/tarefas/late/editar')).toBeLessThan(
      html.indexOf('/tarefas/other/editar'),
    );
    expect(html).toContain('Concluir tarefa: Prazo ultrapassado');
    expect(html).toContain('Concluir tarefa: Tarefa própria');
    expect(html).not.toContain('Concluir tarefa: Outra pessoa');
    expect(html).toContain('/tarefas');
  });
  it('uses a task skeleton during streaming without presenting old task data as current', () => {
    const html = render(component('TodayTasks'), {
      props: {
        pending: true,
        items: [
          {
            id: 'old',
            title: 'Dado antigo',
            priority: 'LOW',
            status: 'TODO',
            dueDate: null,
            isOverdue: false,
            assignee: null,
          },
        ],
      },
    }).body;
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain('A carregar tarefas');
    expect(html).not.toContain('Dado antigo');
    expect(html).not.toContain('Sem tarefas a pedir atenção');
  });
  it('includes all loaded actionable tasks while keeping full management available', () => {
    const items = Array.from({ length: 7 }, (_, index) => ({
      id: `task-${index}`,
      title: `Trabalho ${index}`,
      priority: 'MEDIUM',
      status: index === 0 ? 'DONE' : 'TODO',
      dueDate: null,
      isOverdue: false,
      assignee: null,
    }));
    const html = render(component('TodayTasks'), { props: { currentUserId: 'me', items } }).body;
    expect(html.match(/aria-label="Concluir tarefa:/g)).toHaveLength(6);
    expect(html).not.toContain('/tarefas/task-0/editar');
    expect(html).toContain('/tarefas/task-5/editar');
    expect(html).toContain('Ver todas');
    expect(html).toContain('Atualizar tarefas');
  });
  it('keeps vehicle identity, age, mileage and price visible in the stock overview', () => {
    const html = render(component('StockAgingTable'), {
      props: {
        items: [
          {
            id: 'stock-car',
            brand: 'Porsche',
            model: '911 Carrera',
            year: 2021,
            vin: 'EXEMPLO',
            licensePlate: 'AB-12-CD',
            mileage: 18900,
            salePrice: '112900',
            thumbnailUrl: null,
            daysInStock: 82,
          },
        ],
      },
    }).body;
    const content = text(html);
    for (const expected of [
      'Porsche',
      '911 Carrera',
      'AB-12-CD',
      '2021',
      '18 900',
      '112 900,00',
      '82',
    ])
      expect(content).toContain(expected);
    expect(html).toContain('/viaturas/stock-car');
  });
  it.each(['RecentActivityFeed', 'ActivityTimeline'])(
    'keeps activity text, actor and navigation in %s',
    (name) => {
      const html = render(component(name), {
        props: {
          items: [
            {
              id: 'event',
              type: 'VEHICLE_UPDATED',
              entityType: 'vehicle',
              entityId: 'stock-car',
              message: 'Fotografias e anúncio atualizados',
              createdAt: new Date(Date.now() - 300000).toISOString(),
              actor: { id: 'test-user', name: 'Utilizador de teste' },
            },
          ],
        },
      }).body;
      const content = text(html);
      expect(content).toContain('Fotografias e anúncio atualizados');
      expect(content).toContain('Utilizador de teste');
      expect(content).toMatch(/5\s?min/i);
      expect(html).toContain('/viaturas/stock-car');
    },
  );
});
