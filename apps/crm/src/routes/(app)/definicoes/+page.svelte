<script lang="ts">
  import { onMount } from 'svelte';
  import { invalidateAll } from '$app/navigation';
  import { Moon, Sun, ArrowUpRight, RotateCcw } from 'lucide-svelte';
  import AccountProfile from '$lib/components/account/AccountProfile.svelte';
  import { crmPath } from '$lib/paths';
  import { theme } from '$lib/stores/theme';
  import LimitPreference from './LimitPreference.svelte';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();
  const admin = $derived(data.currentUser?.role === 'ADMIN');
  let retrying = $state(false);
  let ready = $state(false);
  onMount(() => { ready = true; });
  let remembered = $state<boolean>();
  let appliedTheme = $state<'light'|'dark'>();
  function choose(value: 'light'|'dark') {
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
    try { await invalidateAll(); }
    finally { retrying = false; }
  }
</script>

<svelte:head>
  <title>Preferências e perfil · Auto Nunes Martins</title>
</svelte:head>

<nav class="direct" aria-label="Ir para a conta">
  <a href="#perfil">Perfil</a><a href="#acesso">Acesso e segurança</a><a href="#sessoes">Sessões</a>
</nav>
<section class="preferences" aria-labelledby="preferences-title">
  <header>
    <h2 id="preferences-title">Preferências</h2>
    {#if admin}
      <a href={crmPath('/equipa')}>Equipa e acessos <ArrowUpRight size={15} aria-hidden="true" /></a>
    {/if}
  </header>
  <div class="preferences-body">
    <div class="appearance">
      <div>
        <h3 id="theme-title">Tema</h3>
        <p id="theme-note">A escolha fica guardada neste navegador.</p>
      </div>
      <div class="choose-theme" role="group" aria-labelledby="theme-title" aria-describedby="theme-note">
        <button type="button" disabled={!ready} aria-pressed={$theme === 'light'} onclick={() => choose('light')}><Sun size={17} aria-hidden="true"/>Claro</button>
        <button type="button" disabled={!ready} aria-pressed={$theme === 'dark'} onclick={() => choose('dark')}><Moon size={17} aria-hidden="true"/>Escuro</button>
      </div>
      {#if remembered === false && appliedTheme === $theme}
        <p class="storage" role="status">O tema está aplicado. Este navegador não permitiu guardar a escolha.</p>
      {/if}
    </div>
    {#if admin}
      {#if data.error}
        <div class="appearance unavailable">
          <div>
            <h3>Alertas de stock</h3>
            <p role="alert">Não foi possível consultar o limite definido para a equipa.</p>
          </div>
          <button type="button" disabled={retrying} aria-busy={retrying} onclick={retry}><RotateCcw size={15} aria-hidden="true" />Tentar novamente</button>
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
<AccountProfile />

<style>
  .preferences {
    margin-bottom: 28px;
  }
  header,.appearance,header a,.appearance button {
    display:flex;
    align-items:center;
    gap:12px;
  }
  header,.appearance { justify-content:space-between; }
  header { margin-bottom:12px; }
  h2 { font:750 22px/1.2 var(--font-display);letter-spacing:-.018em; }
  header a,.unavailable button {
    font:600 13px/1.45 var(--font-sans);
    color:var(--color-text-muted);
    gap:5px;
    min-height:40px;
    margin-block:-6px;
    box-shadow:none;
    transition:color 145ms var(--ease-brand);
  }
  header a :global(svg){transition:transform 185ms var(--ease-brand)}
  .preferences-body{
    background:var(--color-bg-1);
    border-radius:var(--radius-card);
    padding:0 clamp(16px,2.1cqi,26px);
  }
  .appearance{min-width:0;flex-wrap:wrap;padding-block:17px}
  h3{font:625 15px/1.35 var(--font-sans);letter-spacing:-.01em;}
  p{color:var(--color-text-muted);font:400 13px/1.5 var(--font-sans);margin:4px 0 0}
  .choose-theme{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));position:relative;isolation:isolate;width:208px;max-width:100%;padding:3px;border-radius:var(--radius-card);background:var(--color-bg-0)}
  .choose-theme::before{
    content:'';position:absolute;inset:3px auto 3px 3px;
    width:calc(50% - 3px);
    z-index:-1;
    background:var(--color-bg-3);
    box-shadow:inset 0 0 0 1px var(--color-border);
    border-radius:var(--radius-btn);
    transition:transform 205ms var(--ease-brand);
  }
  :global(html[data-theme="dark"]) .choose-theme::before{transform:translateX(100%)}
  .choose-theme button{justify-content:center;min-height:38px;gap:8px;
    border-radius:var(--radius-btn);font:600 14px/1 var(--font-sans);
    box-shadow:none;color:var(--color-text-muted);transition:color 130ms ease}
  .choose-theme button[aria-pressed='true']{color:var(--color-text)}
  @media(prefers-reduced-motion:reduce){.choose-theme::before,.choose-theme button{transition:none}}
  .choose-theme button:focus-visible{outline-offset:0}
  .appearance button:disabled{opacity:.6}
  .storage{flex-basis:100%;color:var(--color-warning)}
  .unavailable{border-top:1px solid var(--color-border);padding-block:18px}
  @media(hover:hover) and (pointer:fine){
    header a:hover,.appearance button:hover,.unavailable button:hover{color:var(--color-text)}
    header a:hover :global(svg){transform:translate(1px,-1px)}
  }
  @container personal (max-width:555px){
    .appearance{align-items:flex-start;gap:12px;padding-block:16px}
    .choose-theme{width:100%}
    .choose-theme button{min-height:44px}
    h2{font-size:21px}
    .preferences{margin-bottom:22px}
    header {gap:6px;flex-wrap:wrap}
    header a{font-size:12px;min-height:44px;margin-block:-8px;}
    .unavailable button{min-height:44px;margin-block:0}
  }
  .direct{display:flex;align-items:center;gap:clamp(10px,4vw,25px);flex-wrap:wrap;margin-bottom:12px}
  .direct a{display:inline-flex;align-items:center;min-height:44px;font:550 14px/1.3 var(--font-sans);text-decoration:underline;text-underline-offset:4px;text-decoration-color:var(--color-border-strong)}
  .direct a:is(:hover,:focus-visible){color:var(--color-red);text-decoration-color:currentColor}
  @media(max-width:350px){.direct a{font-size:13px}}
  :global(.settings-area :is(#acesso,#perfil,#sessoes)){scroll-margin-top:94px}
</style>
