<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { watchLocalChanges } from '$lib/forms/formFeedback';
  import { Check, Undo2 } from 'lucide-svelte';
  import { enhance } from '$lib/auth/enhance';
  import NumericInput from '$lib/components/common/NumericInput.svelte';
  import type { AppSettingItem } from '$lib/server/settings';

  let { setting }: { setting: AppSettingItem } = $props();
  const id = $derived('set-' + setting.key);
  let draft = $state<string>();
  const confirmed = $derived(String(setting.value));
  const value = $derived(draft ?? confirmed);
  const dirty = $derived(confirmed !== value);
  let saving = $state(false);
  let saved = $state(false);
  let problem = $state('');

  onMount(() => watchLocalChanges(() => dirty));
  function restore() {
    if (saving) return;
    draft = undefined;
    problem = '';
    saved = false;
    document.getElementById(id)?.focus({ preventScroll: true });
  }
</script>

<form
  class="crm-entry"
  method="POST"
  action="?/updateSetting"
  aria-busy={saving}
  use:enhance={({ cancel, formData, formElement }) => {
    if (saving || !dirty || formData.get('value') !== value) {
      cancel();
      return;
    }
    const proposed = value;
    saving = true;
    saved = false;
    problem = '';
    return async ({ result, update }) => {
      try {
        if (result.type === 'failure') {
          problem = String(result.data?.error || 'Não foi possível guardar. Tente novamente.');
        } else if (result.type === 'error') {
          problem =
            'Não foi possível confirmar a alteração. Verifique a ligação antes de tentar novamente.';
        } else {
          await update({ reset: false });
          if (result.type === 'success') {
            if (confirmed === proposed) {
              draft = undefined;
              saved = true;
            } else {
              problem = 'O limite atual difere do valor enviado. Confirme a alteração.';
            }
          }
        }
      } finally {
        saving = false;
        await tick();
        if (
          formElement.isConnected &&
          (document.activeElement === document.body || formElement.contains(document.activeElement))
        ) {
          document.getElementById(id)?.focus({ preventScroll: true });
        }
      }
    };
  }}
>
  <input type="hidden" name="key" value={setting.key} />
  <div class="summary">
    <label for={id}>{setting.label.replace(/\s*\(dias\)$/i, '')}</label>
    <p>{setting.description}</p>
  </div>
  <div class="setting-controls">
    <div class="state">
      {#if dirty}
        <button
          type="button"
          class="reset"
          disabled={saving}
          onclick={restore}
          aria-label="Cancelar alteração do limite"
        >
          <Undo2 aria-hidden="true" size={16} /> <span>Cancelar</span>
        </button>
      {:else if saved}
        <span class="saved" role="status"><Check size={16} aria-hidden="true" /> Guardado</span>
      {/if}
    </div>
    <NumericInput
      {id}
      name="value"
      unit="dias"
      min={1}
      max={365}
      required
      {value}
      readonly={saving}
      onvalue={(next) => {
        draft = next;
        problem = '';
        saved = false;
      }}
      aria-invalid={problem ? 'true' : undefined}
      aria-describedby={problem ? id + '-issue' : undefined}
      oninvalid={() => {
        problem = 'Introduza um número de dias entre 1 e 365.';
      }}
      onkeydown={(e) => {
        if (e.key === 'Escape' && dirty) {
          e.preventDefault();
          restore();
        }
      }}
    />
    <button class="save" type="submit" disabled={!dirty || saving}
      >{saving ? 'A guardar…' : 'Guardar'}</button
    >
  </div>
  {#if problem}<p role="alert" id={id + '-issue'}>{problem}</p>{/if}
</form>

<style>
  form {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    gap: 12px 24px;
    padding-block: 17px;
    border-top: 1px solid var(--color-border);
  }
  label {
    font: 660 16px/1.35 var(--font-sans);
    letter-spacing: -0.01em;
    display: block;
  }
  p {
    margin: 4px 0 0;
    color: var(--color-text-muted);
    font: 490 14px/1.5 var(--font-sans);
    max-width: 66ch;
  }
  p[role='alert'] {
    grid-column: 1/-1;
    color: var(--color-danger);
    justify-self: end;
    margin: 0;
  }
  .setting-controls {
    display: grid;
    align-items: center;
    grid-template-columns: auto 102px 96px;
    gap: 10px;
  }
  .state {
    display: flex;
    justify-content: end;
    align-items: center;
  }
  .setting-controls :global(input[name='value']) {
    min-height: 44px;
    width: 100%;
    min-width: 0;
    background: var(--color-control);
    border: 1px solid var(--crm-field-edge);
    color: var(--color-text);
    border-radius: var(--crm-field-radius);
    font: 600 16px/1.4 var(--font-sans);
    font-variant-numeric: tabular-nums;
    padding-inline-start: 13px;
  }
  button,
  .saved {
    min-height: 46px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    border-radius: 24px;
    font: 620 14px/1.2 var(--font-sans);
    transition:
      color 130ms ease,
      background 150ms ease;
  }
  .reset {
    color: var(--color-text-muted);
    padding-inline: 6px;
  }
  .saved {
    color: var(--color-success);
    padding-inline: 6px;
  }
  .save {
    color: var(--action-ink);
    background: var(--action);
  }
  .save:global([data-crm-press]):enabled {
    background: var(--action-pressed);
  }
  .save:disabled {
    background: var(--color-bg-3);
    color: var(--color-text-muted);
    cursor: default;
  }
  @media (hover: hover) and (pointer: fine) {
    .save:not(:disabled):hover {
      background: var(--action-hover);
    }
    .reset:not(:disabled):hover {
      color: var(--color-text);
      background: var(--color-interaction-hover);
    }
  }
  @container personal (max-width:780px) {
    form {
      grid-template-columns: minmax(0, 1fr);
      padding-block: 16px;
    }
    .setting-controls {
      grid-template-columns: minmax(0, 1fr) auto 96px;
    }
    .state {
      grid-column: 2;
      grid-row: 1;
    }
    .setting-controls :global(.crm-number-control) {
      grid-column: 1;
      grid-row: 1;
      max-width: 140px;
    }
    .save {
      grid-column: 3;
    }
  }
  @container personal (max-width:385px) {
    .setting-controls {
      grid-template-columns: minmax(0, 1fr) minmax(44px, auto) 90px;
      gap: 6px;
    }
    .reset {
      width: 44px;
    }
    .reset span,
    .saved {
      font-size: 0;
      gap: 0;
      padding: 0;
    }
    .reset span {
      display: none;
    }
    .saved {
      width: 44px;
    }
  }
</style>
