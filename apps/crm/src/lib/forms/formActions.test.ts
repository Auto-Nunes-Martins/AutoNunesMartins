import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { parse } from 'svelte/compiler';
import ts from 'typescript';
import { describe, expect, it, vi } from 'vitest';

// Execute the actual enhanced-form callbacks with simulated action results.
// This catches a toast-only callback that silently drops a server redirect.
const fixtures = [
  ['routes/(app)/viaturas/[id]/publicar/+page.svelte', 'submitting'],
  ['lib/components/vehicle/VehicleDeleteDialog.svelte', 'busy'],
  ['routes/(app)/clientes/[id]/editar/+page.svelte', 'deleting'],
  ['routes/(app)/tarefas/[id]/editar/+page.svelte', 'deleting'],
  ['routes/(app)/financeiro/+page.svelte', 'deleting'],
  ['lib/components/vehicle/WebPublicationPanel.svelte', 'pending'],
  ['routes/(app)/viaturas/[id]/vender/+page.svelte', 'submitting'],
] as const;

function callbacks(path: string) {
  const source = readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
  const ast = parse(source, { modern: true });
  const found: string[] = [];
  const seen = new Set<object>();
  function visit(value: unknown) {
    if (!value || typeof value !== 'object' || seen.has(value)) return;
    seen.add(value);
    const node = value as { type?: string; async?: boolean; start: number; end: number };
    if (node.type === 'ArrowFunctionExpression' && node.async) {
      const code = source.slice(node.start, node.end);
      if (/^async\s*\(\{\s*result[,\s}]/.test(code)) found.push(code);
    }
    for (const child of Object.values(value)) visit(child);
  }
  visit(ast);
  return found;
}

describe('preference changes', () => {
  const handlers = callbacks('routes/(app)/definicoes/LimitPreference.svelte');
  it('uses the setting editor for one enhanced submit', () => {
    expect(handlers).toHaveLength(1);
  });
  it.each(['success', 'failure', 'redirect', 'error', 'stale'])(
    'keeps unconfirmed values editable and releases the form on %s',
    async (outcome) => {
      const proposed = '90';
      const context = {
        proposed,
        confirmed: outcome === 'success' ? proposed : '60',
        draft: proposed,
        saving: true,
        saved: false,
        problem: '',
        tick: vi.fn(),
        formElement: { isConnected: false },
      };
      const callback = runInNewContext(
        ts.transpile(`const callback = ${handlers[0]}; callback`, {
          target: ts.ScriptTarget.ES2022,
        }),
        context,
      );
      const update = vi.fn();
      const type = outcome === 'stale' ? 'success' : outcome;
      await callback({ result: { type, data: { error: 'Erro simulado' } }, update });
      expect(context.saving).toBe(false);
      expect(context.saved).toBe(outcome === 'success');
      expect(context.draft).toBe(outcome === 'success' ? undefined : proposed);
      if (type === 'success' || type === 'redirect')
        expect(update).toHaveBeenCalledWith({ reset: false });
      else expect(update).not.toHaveBeenCalled();
      if (type === 'failure') expect(context.problem).toBe('Erro simulado');
      if (type === 'error' || outcome === 'stale') expect(context.problem).not.toBe('');
    },
  );
});

// Creation and editing share a dialog. A validation or transport failure keeps
// the current form open. Only a confirmed result may clear the unsaved guard.
describe.each([false, true])('expense editor, editing an existing expense: %s', (existing) => {
  const handlers = callbacks('routes/(app)/financeiro/ExpenseEditor.svelte');
  it('uses the same handler for add and update', () => expect(handlers).toHaveLength(1));
  it.each(['success', 'redirect', 'failure', 'error', 'navigation'])(
    'preserves the recovery path for %s',
    async (outcome) => {
      const context = {
        formElement: {},
        expense: existing ? { id: 'current' } : undefined,
        pending: true,
        failure: '',
        toast: { success: vi.fn() },
        markFormSaved: vi.fn(),
        sheet: { close: vi.fn() },
      };
      const handler = runInNewContext(
        ts.transpile('const callback=' + handlers[0] + ';callback', {
          target: ts.ScriptTarget.ES2022,
        }),
        context,
      );
      const update = vi.fn(async () => {
        expect(context.pending).toBe(true);
        expect(context.markFormSaved).toHaveBeenCalledWith(context.formElement);
        if (outcome === 'navigation') throw new Error('navigation');
      });
      const type = outcome === 'navigation' ? 'redirect' : outcome;
      const run = handler({ result: { type, data: { error: 'Campos inválidos' } }, update });
      if (outcome === 'navigation') await expect(run).rejects.toThrow('navigation');
      else await run;
      expect(context.pending).toBe(false);
      if (type === 'failure' || type === 'error') {
        expect(context.markFormSaved).not.toHaveBeenCalled();
        expect(context.sheet.close).not.toHaveBeenCalled();
        expect(update).not.toHaveBeenCalled();
        expect(context.failure).toContain(
          type === 'failure' ? 'Campos inválidos' : 'Sem confirmação',
        );
      } else {
        expect(update).toHaveBeenCalledOnce();
        if (type === 'success') {
          expect(update).toHaveBeenCalledWith({ reset: false });
          expect(context.sheet.close).toHaveBeenCalledOnce();
          expect(context.toast.success).toHaveBeenCalledWith(
            existing ? 'Despesa atualizada.' : 'Despesa adicionada.',
          );
        }
      }
    },
  );
});

describe('delivery update', () => {
  const handlers = callbacks('routes/(app)/vendas/[id]/SaleFollowUp.svelte');
  it('has one delivery action', () => expect(handlers).toHaveLength(1));
  it.each(['success', 'redirect', 'failure', 'server', 'error', 'navigation', 'detached'])(
    'recognises %s without repeating the submission',
    async (outcome) => {
      const attempt = { type: 'delivery', status: 'SCHEDULED', date: '2027-01-03' };
      const context = {
        attempt,
        formElement: { isConnected: outcome !== 'detached' },
        busy: true,
        problem: '',
        checking: null,
        editor: { querySelector: vi.fn() },
        tick: vi.fn(),
        focusSaleControl: vi.fn(),
        confirm: vi.fn(),
        verify: vi.fn(),
      };
      const handler = runInNewContext(
        ts.transpile('const callback=' + handlers[0] + ';callback', {
          target: ts.ScriptTarget.ES2022,
        }),
        context,
      );
      const update = vi.fn(async () => {
        expect(context.busy).toBe(true);
        if (outcome === 'navigation') throw new Error('navigation');
      });
      const type =
        outcome === 'server'
          ? 'failure'
          : ['navigation', 'detached'].includes(outcome)
            ? 'success'
            : outcome;
      await handler({
        result: {
          type,
          status: outcome === 'server' ? 503 : 400,
          data: { error: 'Data inválida' },
        },
        update,
      });
      if (outcome === 'detached') {
        expect(update).not.toHaveBeenCalled();
        expect(context.verify).not.toHaveBeenCalled();
        expect(context.confirm).not.toHaveBeenCalled();
        return;
      }
      expect(context.busy).toBe(false);
      expect(update).toHaveBeenCalledTimes(type === 'success' || type === 'redirect' ? 1 : 0);
      expect(context.confirm).toHaveBeenCalledTimes(outcome === 'success' ? 1 : 0);
      if (outcome === 'success') {
        expect(update).toHaveBeenCalledWith({ reset: false });
        expect(context.confirm).toHaveBeenCalledWith(attempt);
      }
      if (outcome === 'failure') expect(context.problem).toBe('Data inválida');
      if (outcome === 'navigation') {
        expect(context.checking).toBe(attempt);
        expect(context.problem).toContain('confirmar');
      }
      if (outcome === 'server' || outcome === 'error') {
        expect(context.verify).toHaveBeenCalledOnce();
        expect(context.verify).toHaveBeenCalledWith(attempt);
      } else expect(context.verify).not.toHaveBeenCalled();
      if (context.problem) expect(context.focusSaleControl).toHaveBeenCalledOnce();
    },
  );
});

for (const [path, ...states] of fixtures) {
  describe(path, () => {
    const handlers = callbacks(path);
    it('has the expected action callbacks', () => expect(handlers).toHaveLength(states.length));
    handlers.forEach((code, index) => {
      const state = states[index];
      for (const type of ['success', 'failure', 'redirect', 'error']) {
        it(`callback ${index + 1} applies ${type} and releases pending state`, async () => {
          const context: Record<string, unknown> = {
            crmPath: (path: string) => path,
            toast: { success: vi.fn(), error: vi.fn() },
            v: { id: 'vehicle-id', brand: 'Marca', model: 'Modelo' },
            vehicle: {
              id: 'vehicle-id',
              brand: 'Marca',
              model: 'Modelo',
              year: 2023,
              webPublished: false,
            },
            cover: undefined,
            PUBLIC_WEBSITE_URL: 'https://website.invalid',
            publishedVehicleUrl: vi.fn(() => undefined),
            vehicleSavedFeedback: vi.fn(),
            draftsChanged: vi.fn(),
            draftOnly: false,
            documentWarning: null,
            wasFeatured: false,
            onredirect: vi.fn(),
            showAdd: true,
            editingId: 'expense-id',
            message: '',
            formElement: {},
            publicationForm: {},
            forms: () => ({}),
            markFormSaved: vi.fn(),
            showFormErrors: vi.fn(),
            tick: vi.fn(async () => {}),
            change: vi.fn(async () => {}),
            saved: false,
            problem: '',
            resetPublicationDraft: vi.fn(),
          };
          if (state) context[state] = true;
          context.publicationForm = context.formElement;
          const update = vi.fn(async (options) => {
            const guarded = path.includes('WebPublicationPanel') || path.includes('/vender/');
            expect(options).toEqual(
              guarded
                ? {
                    reset: false,
                    invalidateAll: path.includes('/vender/') ? false : type === 'success',
                  }
                : { reset: false },
            );
            if (state) expect(context[state]).toBe(true);
          });
          const goto = vi.fn(async (_url, options) => {
            expect(options).toEqual({ invalidateAll: true });
            if (state) expect(context[state]).toBe(true);
          });
          context.goto = goto;
          const js = ts.transpile(`const callback = ${code}; callback`, {
            target: ts.ScriptTarget.ES2022,
          });
          const callback = runInNewContext(js, context);
          await callback({
            result: { type, data: { id: 'sale-id', error: 'Erro simulado' }, location: '/destino' },
            update,
          });
          if (path.includes('/vender/') && type === 'success') {
            expect(goto).toHaveBeenCalledWith('/viaturas/vehicle-id', { invalidateAll: true });
          } else expect(update).toHaveBeenCalledOnce();
          if (state) expect(context[state]).toBe(false);
          if (path.includes('WebPublicationPanel') && type === 'success') {
            expect(context.markFormSaved).toHaveBeenCalledOnce();
            expect(context.vehicleSavedFeedback).toHaveBeenCalledOnce();
          }
          if (
            (path.includes('WebPublicationPanel') || path.includes('/vender/')) &&
            type === 'failure'
          )
            expect(context.showFormErrors).toHaveBeenCalledOnce();
          if (type === 'failure')
            expect(
              (context.toast as { error: ReturnType<typeof vi.fn> }).error,
            ).toHaveBeenCalledWith('Erro simulado');
        });
      }
      if (path.includes('/vender/')) {
        it.each([
          ['sale-id', '/vendas/sale-id#documentos'],
          [undefined, '/viaturas/vehicle-id'],
        ])(
          'opens the correct destination after a sale with pending documents (%s)',
          async (id, expected) => {
            const goto = vi.fn();
            const context = {
              submitting: true,
              documentWarning: 'Falta o registo.',
              markFormSaved: vi.fn(),
              formElement: {},
              toast: { success: vi.fn() },
              v: { id: 'vehicle-id' },
              crmPath: (url: string) => url,
              goto,
            };
            const callback = runInNewContext(
              ts.transpile(`const callback = ${code}; callback`, {
                target: ts.ScriptTarget.ES2022,
              }),
              context,
            );
            await callback({ result: { type: 'success', data: { id } } });
            expect(goto).toHaveBeenCalledWith(expected, { invalidateAll: true });
            expect(context.submitting).toBe(false);
          },
        );
      }
      if (state) {
        it(`callback ${index + 1} releases pending if updating throws`, async () => {
          const context: Record<string, unknown> = {
            [state]: true,
            toast: { success: vi.fn(), error: vi.fn() },
            tick: vi.fn(async () => {}),
            formElement: {},
            publicationForm: {},
          };
          const callback = runInNewContext(
            ts.transpile(`const callback = ${code}; callback`),
            context,
          );
          await expect(
            callback({
              result: { type: 'error' },
              update: vi.fn().mockRejectedValue(new Error('navigation')),
            }),
          ).rejects.toThrow('navigation');
          expect(context[state]).toBe(false);
        });
      }
    });
  });
}

for (const file of [
  'vehicle/VehicleForm.svelte',
  'customer/CustomerForm.svelte',
  'task/TaskForm.svelte',
]) {
  it(file + ' clears the unsaved guard before applying a successful redirect', async () => {
    const markFormSaved = vi.fn();
    const callback = runInNewContext(
      ts.transpile('const callback = ' + callbacks('lib/components/' + file)[0] + '; callback'),
      {
        formElement: { isConnected: true },
        markFormSaved,
        onsaved: vi.fn(),
        onBusyChange: undefined,
        creating: false,
        submitting: true,
        tick: async () => {},
      },
    );
    const update = vi.fn(async () => {
      expect(markFormSaved).toHaveBeenCalledOnce();
    });
    await callback({ result: { type: 'redirect', location: '/saved' }, update });
    expect(update).toHaveBeenCalledWith({ reset: false, invalidateAll: false });
  });
}

it.each([
  { type: 'error', status: 500 },
  { type: 'failure', status: 503, data: { outcomeUnknown: true } },
])('keeps new-vehicle transport failures on the form for verification ($type)', async (result) => {
  const context = {
    formElement: {},
    creating: true,
    submitting: true,
    uncertain: false,
    creationAttempted: true,
    creationConflict: false,
    recoveryMessage: '',
    tick: async () => {},
    oncreationattempt: vi.fn(async () => {}),
  };
  const callback = runInNewContext(
    ts.transpile(
      'const callback = ' +
        callbacks('lib/components/vehicle/VehicleForm.svelte')[0] +
        '; callback',
    ),
    context,
  );
  const update = vi.fn();
  await callback({ result, update });
  expect(update).not.toHaveBeenCalled();
  expect(context).toMatchObject({ uncertain: true, submitting: false, creationAttempted: true });
  expect(context.oncreationattempt).toHaveBeenCalledOnce();
});
