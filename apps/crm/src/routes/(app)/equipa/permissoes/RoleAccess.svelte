<script lang="ts">
  import { tick, untrack } from 'svelte';
  import { invalidateAll } from '$app/navigation';
  import { Check, ShieldCheck } from 'lucide-svelte';
  import { enhance } from '$lib/auth/enhance';
  import { formFeedback, markFormSaved, refreshFormFeedback } from '$lib/forms/formFeedback';
  import StaffAvatar from '$lib/components/common/StaffAvatar.svelte';
  import Button from '$lib/components/common/Button.svelte';
  import type { PageData } from './$types';

  let { item, result = '' }: { item: PageData['items'][number]; result?: string } = $props();
  const controls = [
    ['createVehicle', 'Adicionar viaturas', 'Criar fichas de entrada em stock.'],
    [
      'editCatalog',
      'Editar catálogo e publicar no site',
      'Alterar fichas, fotografias, destaques e campanhas.',
    ],
    [
      'socialPublishing',
      'Publicar nas redes sociais',
      'Gerir os pedidos de publicação no Facebook.',
    ],
  ] as const;
  let editor: HTMLFormElement;
  let baseline = $state.raw(untrack(() => item));
  let draft = $state(untrack(() => ({ ...item.access })));
  let saving = $state(false);
  let conflict = $state(false);
  let error = $state('');
  let changed = $state(false);
  const stale = $derived(conflict || item.revision !== baseline.revision);
  const count = $derived(
    controls.filter(([key]) => draft[key] !== baseline.access[key]).length +
      Number(draft.dashboard !== baseline.access.dashboard),
  );

  async function restore() {
    if (saving) return;
    saving = true;
    error = '';
    changed = true;
    try {
      if (stale) await invalidateAll();
      baseline = item;
      draft = { ...item.access };
      conflict = false;
      saving = false;
      await tick();
      markFormSaved(editor);
      editor.querySelector<HTMLInputElement>('input[type="checkbox"]')?.focus();
    } catch {
      error = 'Não foi possível consultar o perfil. Volte a tentar.';
    } finally {
      saving = false;
      await tick();
      refreshFormFeedback(editor);
    }
  }
</script>

<form
  class="permissions crm-entry"
  bind:this={editor}
  method="POST"
  aria-label={'Permissões de ' + item.label}
  use:formFeedback
  oninput={() => {
    changed = true;
    error = '';
  }}
  use:enhance={({ cancel }) => {
    if (saving || stale || !count) {
      cancel();
      return;
    }
    saving = true;
    error = '';
    return async ({ result: response, update }) => {
      try {
        if (response.type === 'success') {
          await update({ reset: false });
          baseline = item;
          draft = { ...item.access };
          changed = false;
          saving = false;
          await tick();
          markFormSaved(editor);
        } else {
          conflict = response.status === 409;
          error =
            response.type === 'failure' && typeof response.data?.message === 'string'
              ? response.data.message
              : 'Não foi possível confirmar a gravação. Verifique o perfil antes de repetir.';
        }
      } catch {
        error = 'Não foi possível atualizar o perfil. Verifique as permissões.';
      } finally {
        saving = false;
        await tick();
        refreshFormFeedback(editor);
      }
    };
  }}
>
  <aside>
    <div class="role-title">
      <ShieldCheck size={24} aria-hidden="true" />
      <h2>{item.label}</h2>
    </div>
    {#if item.affected}
      <p>
        {item.affected.length === 1
          ? 'Aplica-se a uma pessoa ativa'
          : item.affected.length
            ? 'Aplica-se a ' + item.affected.length + ' pessoas ativas'
            : 'Sem pessoas ativas neste perfil'}
      </p>
      {#if item.affected.length}<ul>
          {#each item.affected as person}
            <li><StaffAvatar {...person} size={29} /><span>{person.name}</span></li>
          {/each}
        </ul>{/if}
    {:else}
      <p>
        As alterações aplicam-se a todas as pessoas com este perfil. Não foi possível consultar a
        lista.
      </p>
    {/if}
  </aside>
  <div class="choices">
    <input type="hidden" name="role" value={item.role} />
    <input type="hidden" name="revision" value={baseline.revision ?? ''} />
    <fieldset data-save-lock disabled={saving}>
      <legend class="sr-only">Acessos do perfil</legend>
      {#each controls as [key, title, description]}
        <label class:modified={draft[key] !== baseline.access[key]}>
          <span><strong>{title}</strong><small>{description}</small></span>
          <span class="toggle">
            <input
              type="checkbox"
              role="switch"
              name={key}
              bind:checked={draft[key]}
              aria-label={title}
            />
            <i aria-hidden="true"><Check size={14} strokeWidth={3} /></i>
          </span>
        </label>
      {/each}
      <label class="dashboard" class:modified={draft.dashboard !== baseline.access.dashboard}>
        <span
          ><strong>Hoje</strong><small
            >Na vista pessoal, cada pessoa vê os seus pedidos, vendas, tarefas e atividade.</small
          ></span
        >
        <select name="dashboard" bind:value={draft.dashboard} aria-label="Acesso a Hoje">
          <option value="personal">Pessoal</option><option value="off">Sem acesso a Hoje</option>
        </select>
      </label>
    </fieldset>
    <footer class:pending={!!count || !!error || stale}>
      <div
        role="status"
        aria-atomic="true"
        class:changed={count > 0 && !stale && !error && !saving}
      >
        {#if stale}Este perfil foi alterado entretanto. Reponha os dados para rever os acessos.
        {:else if error}{error}
        {:else if saving}A atualizar o perfil…
        {:else if count}{count}
          {count === 1 ? 'alteração' : 'alterações'}<span class="unsaved">&nbsp;por guardar</span>
        {:else if result && !changed}{result}
        {:else}Sem alterações{/if}
      </div>
      <div class="commit">
        {#if count || stale}<button
            type="button"
            class="restore"
            disabled={saving}
            onclick={restore}>{stale ? 'Repor dados' : 'Cancelar'}</button
          >{/if}
        <Button type="submit" loading={saving} disabled={!count || stale}
          >Guardar<span class="sr-only">&nbsp;permissões</span></Button
        >
      </div>
    </footer>
  </div>
</form>

<style>
  .permissions {
    display: grid;
    grid-template-columns: minmax(242px, 0.45fr) minmax(0, 1fr);
    gap: clamp(22px, 4vw, 70px);
    align-items: start;
    line-height: 1.45;
  }
  aside {
    display: grid;
    gap: 12px;
    padding-top: 12px;
  }
  .role-title,
  ul,
  li,
  .commit,
  footer,
  label,
  .toggle,
  i {
    display: flex;
    align-items: center;
  }
  .role-title {
    gap: 9px;
  }
  h2 {
    font: 715 23px/1.2 var(--font-display);
    letter-spacing: -0.02em;
  }
  aside p,
  small,
  footer {
    font: 490 14px/1.5 var(--font-sans);
    color: var(--color-text-muted);
  }
  ul {
    gap: 12px;
    flex-direction: column;
    align-items: flex-start;
    margin-top: 8px;
  }
  li {
    font: 600 14px/1.45 var(--font-sans);
    gap: 9px;
    min-width: 0;
    max-width: 100%;
  }
  li span {
    overflow-wrap: anywhere;
  }
  .choices {
    min-width: 0;
    border-radius: 26px;
    background: var(--color-bg-1);
    --inset: clamp(16px, 2.4vw, 28px);
  }
  fieldset {
    margin-inline: var(--inset);
    min-width: 0;
  }
  label {
    position: relative;
    cursor: pointer;
    gap: 16px;
    justify-content: space-between;
    padding: 22px 0;
  }
  label + label {
    border-top: 1px solid var(--color-border);
  }
  .modified::before {
    content: '';
    position: absolute;
    inset: 25% auto 25% calc(0px - var(--inset));
    width: 4px;
    border-radius: 0 6px 6px 0;
    background: var(--action-edge);
  }
  label strong {
    font: 660 16px/1.4 var(--font-sans);
  }
  small {
    display: block;
    margin-top: 3px;
  }
  fieldset :is(label, input, select) {
    scroll-margin-block: 96px 175px;
  }
  .toggle {
    position: relative;
    min-width: 48px;
    height: 44px;
  }
  .toggle input {
    position: absolute;
    cursor: pointer;
    inset: 0;
    opacity: 0;
    z-index: 1;
  }
  i {
    width: 48px;
    height: 28px;
    border-radius: 28px;
    background: var(--color-text-muted);
    color: transparent;
    position: relative;
    transition:
      background 0.16s ease,
      color 0.16s ease;
  }
  i :global(svg) {
    margin-left: 6px;
  }
  i::after {
    content: '';
    position: absolute;
    top: 3px;
    left: 3px;
    width: 22px;
    height: 22px;
    border-radius: 18px;
    background: var(--color-bg-1);
    transition:
      transform 0.23s var(--ease-brand),
      width 0.17s ease;
  }
  input:checked + i {
    background: var(--action);
    color: var(--action-ink);
  }
  input:checked + i::after {
    background: var(--action-ink);
    transform: translateX(20px);
  }
  input:focus-visible + i {
    outline: 2px solid var(--brand-focus);
    outline-offset: 3px;
  }
  label:active:hover i::after {
    width: 26px;
  }
  label:active:hover input:checked + i::after {
    transform: translateX(16px);
  }
  .dashboard select {
    max-width: 100%;
    height: 46px;
    color: var(--color-text);
    background: var(--color-control);
    border-radius: 14px;
    padding: 0 14px;
    font: 550 15px var(--font-sans);
    cursor: pointer;
  }
  footer {
    border-top: 1px solid var(--color-border);
    padding: 14px var(--inset);
    background: var(--color-bg-1);
    justify-content: space-between;
    gap: 8px 12px;
    border-radius: 0 0 26px 26px;
  }
  footer.pending {
    position: sticky;
    bottom: calc(var(--crm-bottom-space, 0px) + 10px);
    color: var(--color-text);
    z-index: 5;
    box-shadow: 0 -8px 16px -12px color-mix(in srgb, var(--color-text) 20%, transparent);
  }
  .commit {
    gap: 6px;
  }
  .restore {
    min-height: 44px;
    padding-inline: 12px;
    border-radius: 24px;
    color: var(--color-text);
    font-weight: 620;
    white-space: nowrap;
  }
  @media (hover: hover) {
    .restore:hover {
      background: var(--color-interaction-hover);
    }
    label:hover strong {
      color: var(--brand-text);
    }
  }
  @media (max-width: 920px) {
    .permissions {
      grid-template-columns: minmax(0, 1fr);
      gap: 17px;
    }
    aside {
      gap: 7px;
      padding-top: 0;
    }
    ul {
      flex-direction: row;
      flex-wrap: wrap;
      margin-top: 2px;
      gap: 8px 18px;
    }
    h2 {
      font-size: 20px;
    }
  }
  @media (max-width: 767px) {
    footer.pending {
      bottom: calc(84px + env(safe-area-inset-bottom));
    }
  }
  @media (max-width: 590px) {
    label {
      padding-block: 15px;
      gap: 12px;
    }
    label strong {
      font-size: 15px;
    }
    .dashboard {
      flex-direction: column;
      align-items: stretch;
    }
    .dashboard select {
      font-size: 16px;
    }
    small,
    aside p,
    li,
    footer {
      font-size: 13px;
    }
    footer {
      flex-wrap: wrap;
    }
    footer.pending {
      padding: 10px 12px;
      gap: 4px;
    }
    footer.pending::after {
      content: '';
      position: absolute;
      inset: 100% 0 auto;
      height: 20px;
      background: linear-gradient(to bottom, var(--color-bg-1), var(--color-bg-0));
      pointer-events: none;
    }
    .changed .unsaved {
      position: absolute;
      width: 1px;
      height: 1px;
      clip-path: inset(50%);
      overflow: hidden;
    }
    .restore {
      padding-inline: 6px;
    }
    .commit {
      gap: 2px;
    }
    .commit {
      margin-left: auto;
    }
    .commit :global(.crm-action) {
      padding-inline: 14px;
    }
    footer.pending {
      border-radius: 19px;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    i,
    i::after {
      transition: none;
    }
  }
  @media (forced-colors: active) {
    i {
      border: 2px solid ButtonText;
    }
    i::after {
      background: ButtonText;
    }
    input:checked + i::after {
      background: Highlight;
    }
  }
</style>
