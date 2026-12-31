<script lang="ts">
  import type { LayoutId } from './layouts';
  import DialClock from './DialClock.svelte';
  let {view='original'}: {view?:LayoutId}=$props();
  import PageTitle from '$lib/components/brand/PageTitle.svelte';
  import PageDate from '$lib/components/brand/PageDate.svelte';
  import { page } from '$app/stores';
  import { useClerkContext } from 'svelte-clerk';
  import CrmVersionBadge from '$lib/components/brand/CrmVersionBadge.svelte';
  import { formatGreeting } from '$lib/utils/format';

  const ctx = useClerkContext();
  // Avoid falling back to an email-derived single-token name.
  const name = $derived.by(() => {
    const u = ctx.user;
    if(view!=='original' && u?.firstName) return u.firstName;
    if (u?.username) return u.username;
    if (u?.firstName) return u.firstName;
    if (u?.fullName?.includes(' ')) return u.fullName.split(' ')[0];
    const saved = $page.data.currentUser?.name;
    return saved?.includes(' ') ? saved.split(' ')[0] : '';
  });
  let date = $state(new Date());
  let greeting = $state(formatGreeting());
  $effect(() => {
    const timer = setInterval(() => {
      date = new Date();
      greeting = formatGreeting();
    }, 60000);
    return () => clearInterval(timer);
  });
</script>

<div class="welcome" data-welcome={view}>
  {#if view==='agenda'}<DialClock/>{/if}
  <div class="wordmark">
  <div class="salutation">
    {#if view==='original'}
      <PageTitle text={name ? greeting + ', ' + name : greeting} size="md" />
    {:else}
      <h1>{greeting}{#if name}, <em>{name}</em>{/if}</h1>
    {/if}
    <CrmVersionBadge />
  </div>
  <PageDate {date} />
  </div>
</div>

<style>
  .welcome {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 18px;
    min-width: 0;
  }
  .salutation {
    display: flex;
    align-items: center;
    min-width: 0;
    gap: 10px;
  }
  .salutation :global(h1) {
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .welcome :global(time) {
    border-left: 1px solid var(--color-border-strong);
    padding-left: 18px;
  }
  @container dashboard (width < 1170px) {
    .welcome {
      flex-direction: column;
      align-items: flex-start;
    }
    .welcome :global(time) {
      border: 0;
      padding: 0;
    }
  }
  @container dashboard (width < 440px) {
    .salutation :global(h1) {
      font-size: clamp(21px, 6.65cqi, 26px);
    }
    .salutation {
      gap: 7px;
    }
    .welcome :global(time) {
      font-size: 12px;
    }
  }

  .wordmark {display:contents;}
  .welcome:not([data-welcome='original']) .wordmark {display:grid;gap:6px;min-width:0;}
  .welcome:not([data-welcome='original']) {flex-direction:row;align-items:center;flex-wrap:nowrap;}
  .welcome:not([data-welcome='original']) :global(time) {border:0;padding:0;font:500 13px/1.35 var(--font-sans);}
  .welcome:not([data-welcome='original']) h1 {font:600 clamp(26px,2.4cqi,40px)/1.13 var(--font-display);letter-spacing:-.043em;min-width:0;text-wrap:pretty;}
  .salutation em{font-style:normal;}
  .welcome[data-welcome='agenda'] h1 {font:670 clamp(29px,3.15cqi,58px)/1.07 var(--font-sans);letter-spacing:-.052em;}
  .welcome[data-welcome='agenda'] em {font-weight:550;color:var(--color-red-soft);}
  .welcome[data-welcome='agenda'] :global(time) {font-size:14px;}
  .welcome[data-welcome='agenda'] :global(.crm-version-badge) {border-radius:1px;align-self:start;margin-top:3px;background:none;}
  .welcome[data-welcome='cockpit'] {gap:12px;}
  .welcome[data-welcome='cockpit'] h1 {font:680 clamp(27px,2.4cqi,44px)/1.07 var(--font-sans);letter-spacing:-.04em;}
  .welcome[data-welcome='cockpit'] :global(time) {font-size:13px;}
  .welcome[data-welcome='panorama'] h1 {font:670 clamp(25px,2.4cqi,44px)/1.15 var(--font-sans);}
  .welcome[data-welcome='galeria'] h1 {font:450 clamp(32px,3.1cqi,58px)/1.14 var(--font-display);}
  .welcome[data-welcome='galeria'] em {font-weight:770;}
  .welcome[data-welcome='pulso'] h1 {font-weight:510;}
  .welcome[data-welcome='pulso'] em {color:var(--color-red-soft);font-weight:700;}
  @container dashboard (width < 600px){
    .welcome:not([data-welcome='original']) h1 {font-size:clamp(21px,6.35cqi,30px);}
    .welcome[data-welcome='agenda'] h1{font-size:clamp(24px,6.9cqi,32px);}
    .welcome:not([data-welcome='original']) :global(time){font-size:12px;}
    .welcome:not([data-welcome='original']) :global(.crm-version-badge){font-size:10px;padding:1px 4px;}
  }
</style>
