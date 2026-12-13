<script lang="ts">
  import { untrack } from 'svelte';
  import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-svelte';
  import Button from '$lib/components/common/Button.svelte';
  import { enhance } from '$lib/auth/enhance';
  import type { PageProps } from './$types';

  let { data, form }: PageProps = $props();
  let saving = $state(false);
  const initial = untrack(() => data.settings);
  let mode = $state(initial.mode);
  let fixedSeller = $state(initial.mode === 'fixed' ? (initial.sellers[0] ?? '') : '');
  let sequence = 0;
  let stages = $state(initial.stages.map((stage) => ({ ...stage, key: stage.id })));
  const users = new Map(initial.users.map((user) => [user.id, user]));
  let sellers = $state([
    ...initial.sellers.filter((id) => users.has(id)),
    ...initial.users.map(({ id }) => id).filter((id) => !initial.sellers.includes(id)),
  ]);
  let enabled = $state(initial.sellers.filter((id) => users.has(id)));
  let paused = $state(initial.paused);
  let fixedPaused = $state(
    initial.mode === 'fixed' && !!initial.sellers[0] && initial.paused.includes(initial.sellers[0]),
  );

  function move<T>(items: T[], from: number, dist: number) {
    const reordered = [...items];
    const to = from + dist;
    if (to < 0 || to >= items.length) return items;
    [reordered[from], reordered[to]] = [reordered[to]!, reordered[from]!];
    return reordered;
  }
</script>

<svelte:head><title>Definições de oportunidades | Auto Nunes Martins</title></svelte:head>

<section class="settings pt-8" aria-labelledby="opportunity-settings-title">
  <h2 id="opportunity-settings-title" class="section-title">Oportunidades</h2>
  <form
    method="POST"
    use:enhance={() => {
      saving = true;
      return async ({ result, update }) => {
        try {
          await update({ reset: false });
          if (result.type === 'success')
            stages = data.settings.stages.map((stage) => ({ ...stage, key: stage.id }));
        } finally {
          saving = false;
        }
      };
    }}
  >
    <input type="hidden" name="revision" value={data.settings.revision} />
    <section class="panel" aria-labelledby="allocation">
      <h3 id="allocation">Atribuição de novos pedidos</h3>
      <label class="stack"
        >Modo de atribuição
        <select name="mode" bind:value={mode}>
          <option value="manual">Manual</option>
          <option value="fixed">Vendedor fixo</option>
          <option value="rotation">Rodízio</option>
        </select>
      </label>
      {#if mode === 'manual'}
        <p>Os novos pedidos ficam sem responsável até alguém os assumir ou atribuir.</p>
      {:else if mode === 'fixed'}
        <label class="stack"
          >Vendedor
          <select
            name="fixedSeller"
            required
            bind:value={fixedSeller}
            onchange={() => (fixedPaused = false)}
          >
            <option value="">Escolher vendedor</option>
            {#each data.settings.users as user (user.id)}<option value={user.id}>{user.name}</option
              >{/each}
          </select>
        </label>
        {#if fixedSeller}<label class="check"
            ><input type="checkbox" name="paused" value={fixedSeller} bind:checked={fixedPaused} /> Pausar
            atribuição automática</label
          >{/if}
      {:else}
        <p>Selecione os vendedores e ajuste a ordem. Os vendedores em pausa são ignorados.</p>
        <ol class="rows">
          {#each sellers as id, i (id)}
            <li class="seller">
              <input type="hidden" name="sellerOrder" value={id} />
              <label class="check"
                ><input type="checkbox" name="sellers" value={id} bind:group={enabled} />
                {users.get(id)?.name}</label
              >
              <label class="check pause"
                ><input
                  type="checkbox"
                  name="paused"
                  value={id}
                  bind:group={paused}
                  disabled={!enabled.includes(id)}
                /> Em pausa</label
              >
              <div class="row-buttons">
                <button
                  type="button"
                  aria-label={'Subir ' + users.get(id)?.name}
                  disabled={i === 0}
                  onclick={() => (sellers = move(sellers, i, -1))}
                  ><ArrowUp size={16} aria-hidden="true" /></button
                >
                <button
                  type="button"
                  aria-label={'Descer ' + users.get(id)?.name}
                  disabled={i === sellers.length - 1}
                  onclick={() => (sellers = move(sellers, i, 1))}
                  ><ArrowDown size={16} aria-hidden="true" /></button
                >
              </div>
            </li>
          {/each}
        </ol>
      {/if}
    </section>
    <section class="panel" aria-labelledby="stages">
      <h3 id="stages">Etapas comerciais</h3>
      <p>A primeira etapa recebe os novos pedidos.</p>
      <ol class="rows">
        {#each stages as stage, i (stage.key)}
          <li class="stage">
            <input type="hidden" name="stageId" value={stage.id} />
            <label class="stack">
              <span class="sr-only">Nome da etapa {i + 1}</span>
              <input
                name="stageName"
                bind:value={stage.name}
                required
                maxlength="60"
                placeholder="Nome da etapa"
              />
            </label>
            <div class="row-buttons">
              <button
                type="button"
                aria-label={'Subir etapa ' + (i + 1)}
                disabled={i === 0}
                onclick={() => (stages = move(stages, i, -1))}
                ><ArrowUp size={16} aria-hidden="true" /></button
              >
              <button
                type="button"
                aria-label={'Descer etapa ' + (i + 1)}
                disabled={i === stages.length - 1}
                onclick={() => (stages = move(stages, i, 1))}
                ><ArrowDown size={16} aria-hidden="true" /></button
              >
              <button
                type="button"
                aria-label={'Remover etapa ' + (i + 1)}
                disabled={stages.length === 1}
                onclick={() => (stages = stages.filter((entry) => entry.key !== stage.key))}
                ><Trash2 size={16} aria-hidden="true" /></button
              >
            </div>
          </li>
        {/each}
      </ol>
      <Button
        variant="outline"
        size="sm"
        disabled={stages.length >= 20}
        onclick={() => {
          stages = [...stages, { id: '', name: '', key: 'new-' + sequence++ }];
        }}
      >
        <Plus size={16} aria-hidden="true" /> Adicionar etapa
      </Button>
    </section>

    <section class="panel mail" aria-labelledby="mail">
      <h3 id="mail">Email comercial</h3>
      <p>
        Envio pelo CRM · <strong>{data.email.outgoing ? 'Configurado' : 'Por configurar'}</strong>
      </p>
      <p>
        Receção de respostas · <strong
          >{data.email.inboundConfigured ? 'Credenciais configuradas' : 'Por configurar'}</strong
        >
      </p>
      {#if data.email.standMailbox}<p>Caixa do stand · {data.email.standMailbox}</p>{/if}
    </section>

    <div class="save">
      <Button type="submit" size="lg" loading={saving}>Guardar definições</Button>
      {#if form && 'error' in form}<p class="feedback problem" role="alert">{form.error}</p>{/if}
      {#if form && 'saved' in form}<p class="feedback" role="status">Definições guardadas.</p>{/if}
    </div>
  </form>
</section>

<style>
  .settings {
    overflow-wrap: anywhere;
    container: opportunity-settings / inline-size;
  }
  form {
    margin-top: 18px;
    display: grid;
    align-items: start;
    gap: 16px;
  }
  .panel {
    width: 100%;
    background: var(--color-bg-elevated);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-panel, 0.85rem);
    padding: clamp(14px, 2vw, 24px);
  }
  .section-title {
    font: 730 24px/1.2 var(--font-display);
  }
  h3 {
    font-size: 18px;
    font-weight: 700;
    margin-bottom: 12px;
  }
  p {
    color: var(--color-text-muted);
    font-size: 15px;
    margin: 0.35rem 0;
  }
  .stack {
    font-size: 15px;
    font-weight: 625;
    display: grid;
    gap: 0.35rem;
    min-width: 0;
  }
  .panel > .stack + .stack {
    margin-block: 0.6rem;
  }
  select,
  input:not([type='checkbox']) {
    width: 100%;
    min-width: 0;
    min-height: 44px;
    background: var(--color-bg);
    border: 1px solid var(--color-border-strong);
    border-radius: 0.45rem;
    padding: 0.4rem 0.55rem;
    color: var(--color-text);
    font-size: 16px;
  }
  .rows {
    display: grid;
    gap: 0.45rem;
    margin: 0.7rem 0;
    padding: 0;
    list-style: none;
  }
  .rows li {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 0.3rem 0.6rem;
    align-items: center;
  }
  .rows .seller {
    grid-template-columns: minmax(0, 1fr) auto auto;
    padding: 0.2rem 0.4rem;
    border: 1px solid var(--color-border);
    border-radius: 0.4rem;
  }
  .check {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    font-size: 14px;
    min-height: 44px;
  }
  input[type='checkbox'] {
    accent-color: var(--color-red);
  }
  .row-buttons {
    display: flex;
    gap: 0.15rem;
  }
  .row-buttons button {
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    border: 1px solid var(--color-border);
    border-radius: 0.4rem;
  }
  .row-buttons button:disabled {
    opacity: 0.35;
  }
  .row-buttons button:hover:not(:disabled) {
    background: color-mix(in srgb, currentColor 8%, transparent);
  }
  .feedback {
    border: 1px solid var(--color-border-strong);
    border-radius: 0.45rem;
    padding: 0.55rem 0.65rem;
  }
  .problem {
    color: var(--color-danger);
  }
  .save {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px 16px;
  }
  @container opportunity-settings (min-width: 850px) {
    form {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    .mail,
    .save {
      grid-column: 1 / -1;
    }
  }
  @media (max-width: 600px) {
    select,
    input:not([type='checkbox']) {
      font-size: 16px;
    }
    .rows .seller {
      grid-template-columns: minmax(0, 1fr) auto;
    }
    .seller .pause {
      grid-column: 1;
      grid-row: 2;
    }
    .seller .row-buttons {
      grid-column: 2;
      grid-row: 1 / 3;
    }
  }
  @media (max-width: 380px) {
    .rows .stage {
      grid-template-columns: minmax(0, 1fr);
    }
    .stage .row-buttons {
      justify-self: end;
    }
  }
</style>
