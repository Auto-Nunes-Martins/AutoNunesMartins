<script lang="ts">
  import { onMount } from 'svelte';
  import { invalidateAll } from '$app/navigation';
  import { Moon, Sun, ArrowRight, RotateCcw } from 'lucide-svelte';
  import AccountProfile from '$lib/components/account/AccountProfile.svelte';
  import { brand } from '$lib/brand/config';
  import { selectionTrack } from '$lib/interactions/selectionTrack';
  import { crmPath } from '$lib/paths';
  import { theme } from '$lib/stores/theme';
  import LimitPreference from './LimitPreference.svelte';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();
  const admin = $derived(data.currentUser?.role === 'ADMIN');
  let retrying = $state(false);
  let ready = $state(false);
  onMount(() => {
    ready = true;
  });
  let remembered = $state<boolean>();
  let appliedTheme = $state<'light' | 'dark'>();
  function choose(value: 'light' | 'dark') {
    theme.set(value);
    appliedTheme = value;
    try {
      remembered = localStorage.getItem('app-theme') === value;
    } catch {
      remembered = false;
    }
  }
  async function retry() {
    if (retrying) return;
    retrying = true;
    try {
      await invalidateAll();
    } finally {
      retrying = false;
    }
  }
</script>

<svelte:head>
  <title>Conta e preferências · {brand.name}</title>
</svelte:head>

<section class="preferences" aria-label="Preferências">
  <div class="preferences-body">
    <div class="appearance">
      <div>
        <h2 id="theme-title">Tema do CRM</h2>
        <p id="theme-note">A escolha fica guardada neste navegador.</p>
      </div>
      <div
        class="choose-theme crm-switch"
        use:selectionTrack
        role="group"
        aria-labelledby="theme-title"
        aria-describedby="theme-note"
      >
        <button
          type="button"
          disabled={!ready}
          aria-pressed={$theme === 'light'}
          onclick={() => choose('light')}><Sun size={17} aria-hidden="true" />Claro</button
        >
        <button
          type="button"
          disabled={!ready}
          aria-pressed={$theme === 'dark'}
          onclick={() => choose('dark')}><Moon size={17} aria-hidden="true" />Escuro</button
        >
      </div>
      {#if remembered === false && appliedTheme === $theme}
        <p class="storage" role="status">
          O tema está aplicado. Este navegador não permitiu guardar a escolha.
        </p>
      {/if}
    </div>
    {#if admin}
      {#if data.error}
        <div class="appearance unavailable">
          <div>
            <h3>Alertas de stock</h3>
            <p role="alert">Não foi possível consultar o limite definido para a equipa.</p>
          </div>
          <button type="button" disabled={retrying} aria-busy={retrying} onclick={retry}
            ><RotateCcw size={15} aria-hidden="true" />Tentar novamente</button
          >
        </div>
      {:else if !data.settings.length}
        <p class="unavailable">Não há definições da equipa disponíveis para editar.</p>
      {:else}
        {#each data.settings as setting (setting.key)}
          <LimitPreference {setting} />
        {/each}
      {/if}
    {/if}
  </div>
</section>
{#if admin || !data.accountNotice}
  <nav class="direct" aria-label="Conta e acesso">
    {#if !data.accountNotice}
      <a href="#perfil">Perfil</a><a href="#acesso">Acesso e segurança</a><a href="#sessoes"
        >Sessões</a
      >
    {/if}
    {#if admin}
      <a class="people" href={crmPath('/equipa')}
        >Equipa e acessos <ArrowRight size={17} aria-hidden="true" /></a
      >
    {/if}
  </nav>
{/if}
<AccountProfile />

<style>
  .preferences-body {
    padding: 0 clamp(16px, 2.4vw, 27px);
    background: var(--color-bg-1);
    border-radius: 24px;
  }
  .appearance,
  .unavailable button,
  .direct,
  .direct a {
    display: flex;
    align-items: center;
  }
  .appearance {
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 12px;
    padding-block: 21px;
  }
  .unavailable {
    border-top: 1px solid var(--color-border);
    padding-block: 18px;
  }
  h2,
  h3 {
    font: 660 16px/1.35 var(--font-sans);
  }
  p {
    color: var(--color-text-muted);
    font: 490 14px/1.5 var(--font-sans);
    margin-top: 4px;
  }
  .choose-theme {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    background: var(--color-bg-3);
    padding: 3px;
    border-radius: 26px;
    min-width: 208px;
  }
  .choose-theme button {
    min-width: 0;
    gap: 8px;
    padding: 0 12px;
    font-size: 14px;
  }
  .choose-theme:global([data-travel])::before {
    background: var(--color-text);
  }
  .choose-theme button[aria-pressed='true'] {
    color: var(--color-bg-1);
  }
  .storage {
    width: 100%;
    margin: 0;
    color: var(--color-warning);
  }
  .direct {
    gap: 4px 20px;
    flex-wrap: wrap;
    padding-top: 12px;
  }
  .unavailable button,
  .direct a {
    gap: 9px;
    min-height: 44px;
    color: var(--color-text);
    font: 620 14px/1.45 var(--font-sans);
  }
  .unavailable button {
    padding-inline: 15px;
    border-radius: 26px;
    background: var(--color-bg-2);
  }
  .direct a[href^='#'] {
    color: var(--color-text-muted);
  }
  .people {
    margin-left: auto;
  }
  @media (hover: hover) {
    .direct a:hover {
      color: var(--brand-text);
      text-decoration: underline;
      text-underline-offset: 5px;
    }
    .unavailable button:hover {
      background: var(--color-bg-3);
    }
  }
  .direct a:global([data-crm-press]) {
    color: var(--brand-text);
  }
  @container personal (max-width:660px) {
    .appearance {
      padding-block: 17px;
    }
    .choose-theme {
      width: 100%;
      min-width: 0;
    }
    p {
      font-size: 13px;
    }
    .direct {
      gap: 0 16px;
    }
    .direct a {
      font-size: 13px;
    }
    .people {
      margin-left: 0;
    }
  }
  :global(.settings-area :is(#acesso, #perfil, #sessoes)) {
    scroll-margin-top: 94px;
  }
</style>
