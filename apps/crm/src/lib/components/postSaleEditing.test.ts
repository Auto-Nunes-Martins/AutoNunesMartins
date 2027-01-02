import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { compile } from 'svelte/compiler';
import { render } from 'svelte/server';
import { normalizeDecimal, displayNumber } from '../forms/numericField';
import { formatEUR } from '../utils/format';
// @ts-expect-error Compiler-generated Svelte server runtime has no public declarations.
import * as server from 'svelte/internal/server';

function component(source: string, imports: Record<string, unknown> = {}) {
  const code = compile(source, { generate: 'server' })
    .js.code.replace(
      /^import \* as \$ from 'svelte\/internal\/server';/m,
      'const $ = imports.server;',
    )
    .replace(/^import ['"][^'"]+\.css['"];/gm, '')
    .replace(/^import (\w+) from ['"][^'"]+['"];/gm, 'const $1 = imports.$1;')
    .replace(
      /^import\s*\{\s*([^}]+)\s*\}\s*from '[^']+';/gm,
      (_line, names: string) => `const { ${names.replace(/\bas\b/g, ':')} } = imports;`,
    )
    .replace('export default function', 'return function');
  return new Function('imports', code)({ server, crmPath: (path: string) => path, ...imports });
}
const source = (file: string) => readFileSync(new URL(file, import.meta.url), 'utf8');
const Button = component(source('./common/Button.svelte'));
const DateIcon = component('<svg></svg>');
const runtime = { onMount: () => {}, untrack: (fn: () => unknown) => fn() };
const DateInput = component(source('./common/DateInput.svelte'), {
  DateEntry: component(source('./common/DateEntry.svelte'), runtime),
  CalendarDays: DateIcon,
  ChevronLeft: DateIcon,
  ChevronRight: DateIcon,
});
const VehicleForm = component(source('./vehicle/VehicleForm.svelte'), {
  PanelHeader: component('<script>let {title} = $props();</script><h2>{title}</h2>'),
  BrandCombobox: component(
    '<script>let {value="",name="brand"}=$props();</script><input type="hidden" {name} {value}/>',
  ),
  Button,
  DateInput,
  NumericInput: component(source('./common/NumericInput.svelte'), { ...runtime, normalizeDecimal, displayNumber }),
  PendingDocuments: component(source('./vehicle/PendingDocuments.svelte'), { InfoTip: DateIcon, CheckboxMark: DateIcon }),
  SaleSummaryAmount: component(source('./sale/SaleSummaryAmount.svelte'), { ...runtime, prefersReducedMotion: { current: true } }),
  formatEUR,
  Wallet: DateIcon, CarFront: DateIcon, ClipboardList: DateIcon,
  VehicleSpecGlyph: DateIcon,
  onMount: () => {},
  untrack: (fn: () => unknown) => fn(),
});
const Empty = component('<span></span>');
const Panel = component('<script>let {children} = $props();</script>{@render children?.()}');
const EditPage = component(source('../../routes/(app)/viaturas/[id]/editar/+page.svelte'), {
  VehicleForm,
  brand: {name:'Stand de teste'},
  vehiclePrincipalPath: () => undefined,
  VehiclePlate: Empty,
  VehicleSections: Empty,
  Camera: Empty,
  publishedVehicleUrl: () => undefined,
  PUBLIC_WEBSITE_URL: undefined,
  Save: Empty, ChevronDown: Empty, RotateCcw: Empty, FilePenLine: Empty,
  FileCheck2: Empty, ArrowDownToLine: Empty, Check: Empty, TriangleAlert: Empty,
  LoaderCircle: Empty, PublicVehicleLink: Empty, VehicleSaveProgress: Empty,
  VehiclePublicationSummary: Empty,
  FacebookPublication: component('<script>let {historyOnly}=$props();</script>{#if historyOnly}<p>Histórico Facebook</p>{/if}'),
  websiteVisibility: () => ({ state: 'private' }),
  Panel,
  PageTitle: Empty,
  PhotoGallery: Empty,
  WebPublicationPanel: component(
    '<script>let {vehicleDetails,hidePublication}=$props();</script>{@render vehicleDetails?.()}{#if !hidePublication}<p>Publicação no website</p>{/if}',
  ),
  Trash2: Empty,
  VehicleDeletePanel: Empty,
  ConfirmDialog: Empty,
  untrack: (fn: () => unknown) => fn(),
  createPhotoStaging: () => ({
    retain: async () => {},
    discard: async () => {},
    start: () => () => {},
  }),
  onMount: () => {},
  onDestroy: () => {},
  afterNavigate: () => {},
  beforeNavigate: () => {},
});

describe('post-sale vehicle editing UI', () => {
  it.each(['SOLD', 'DELIVERED'])(
    'renders an editable form for a %s vehicle, using the recorded sale price',
    (status) => {
      const vehicle = {
        id: 'vehicle',
        photos: [],
        brand: 'BMW',
        model: 'One',
        year: 2020,
        fuel: 'DIESEL',
        mileage: 10000,
        vin: 'WBA12345678912345',
        licensePlate: 'AA-00-AA',
        purchasePrice: '10000',
        salePrice: '19000',
        status,
        webPublished: true,
        acquisitionDate: '2026-01-01',
        description: 'Notes',
        pendingDocFlags: { financing: true, imt: false, registration: false, docs: true },
        sale: { id: 'sale', salePrice: '15000' },
      };
      const html = render(EditPage, { props: { data: { vehicle, signedPhotos: [], access: { socialPublishing: true } } } }).body;
      expect(html).toContain('Preço registado da venda');
      expect(html).toContain('name="salePrice"');
      expect(html).toMatch(/name="salePrice"[^>]*value="15000"/);
      for (const name of [
        'purchasePrice',
        'salePrice',
        'licensePlate',
        'description',
        'pendingDocFlags.docs',
      ]) {
        const field = html.match(new RegExp(`<[^>]+name="${name}"[^>]*>`))?.[0];
        expect(field, name).toBeDefined();
        expect(field).not.toMatch(/\bdisabled\b|\breadonly\b/);
      }
      expect(html).toMatch(new RegExp(`type="hidden" name="status" value="${status}"`));
      expect(html).not.toMatch(/<select[^>]*name="status"/);
      expect(html).toContain('href="/vendas/sale"');
      expect(html).toContain('Guardar alterações');
      expect(html).not.toContain('Retirar do website');
      expect(html).not.toContain('Publicação no website');
      expect(html).toContain('Histórico Facebook');
      expect(html).toContain('A viatura vendida não é apresentada no website');
    },
  );
  it('keeps normal stock states and PVP available before a sale is recorded', () => {
    const html = render(VehicleForm, { props: { initial: { status: 'AVAILABLE' } } }).body;
    expect(html).toMatch(/<select[^>]*name="status"/);
    expect(html).toContain('value="RESERVED"');
    expect(html).not.toContain('value="SOLD"');
    expect(html).not.toContain('value="DELIVERED"');
    expect(html).toMatch(/Preço de venda<\/span>[\s\S]*?name="salePrice"[\s\S]*?€/);
    const pvp = html.match(/<input[^>]*name="salePrice"[^>]*>/)?.[0];
    expect(pvp).toContain('placeholder="Por definir"');
    expect(pvp).not.toMatch(/\b(disabled|readonly|required)\b|value="0"|Sob consulta/);
    expect(html).not.toContain('Preço registado da venda');
  });
  it('keeps a returned trade-in editable while preserving its historical state outside stock', () => {
    const html = render(VehicleForm, {
      props: {
        initial: {
          status: 'RETURNED',
          licensePlate: 'AA-00-AA',
          purchasePrice: '3000',
          description: 'Histórico',
        },
      },
    }).body;
    expect(html).toMatch(/type="hidden" name="status" value="RETURNED"/);
    expect(html).not.toMatch(/<select[^>]*name="status"/);
    expect(html).toContain('Ficha histórica fora do stock');
    expect(html).toMatch(/name="licensePlate"[^>]*value="AA-00-AA"/);
    for (const name of ['purchasePrice', 'licensePlate', 'description', 'pendingDocFlags.docs']) {
      const field = html.match(new RegExp('<[^>]+name="' + name + '"[^>]*>'))?.[0];
      expect(field, name).toBeDefined();
      expect(field).not.toMatch(/\bdisabled\b|\breadonly\b/);
    }
  });
  it('keeps the sale detail link to vehicle and price editing available', () => {
    const detail = source('../../routes/(app)/vendas/[id]/+page.svelte');
    expect(detail.replace(/\s/g, '')).toContain("href={crmPath('/viaturas/'+car.id+'/editar')}");
    expect(detail).toContain('aria-label="Editar viatura e preços"');
    expect(detail).toContain('{#if mayEditCar}');
  });
});
