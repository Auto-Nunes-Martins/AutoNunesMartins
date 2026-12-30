<script lang="ts">
  import { pushState } from '$app/navigation';
  import { page } from '$app/stores';
  import StandIntroduction from '../home/StandIntroduction.svelte';

  const vertical = $derived(
    ($page.state as { verticalStands?: boolean }).verticalStands ??
      $page.url.searchParams.get('stands') !== 'postal',
  );

  function choose(event: SubmitEvent) {
    if (!(event.submitter instanceof HTMLButtonElement)) return;
    event.preventDefault();
    const choice = event.submitter.value;
    if (vertical === (choice === 'verticais')) return;
    // Keep focus and scroll in place while making both choices addressable.
    const url = new URL(location.href);
    url.searchParams.set('stands', choice);
    url.hash = 'sobre';
    pushState(url, { ...$page.state, verticalStands: choice === 'verticais' });
  }
</script>

<StandIntroduction {vertical} teamHref="#a-nossa-equipa">
  <!-- Native GET works before hydration and with scripting disabled. -->
  <form class="stand-preview" method="get" action="/quem-somos#sobre" onsubmit={choose}>
    <span>Stands</span>
    <div class="layouts" role="group" aria-label="Apresentação dos stands">
      <button type="submit" name="stands" value="verticais" aria-pressed={vertical} aria-controls="stands-layout">Verticais</button>
      <button type="submit" name="stands" value="postal" aria-pressed={!vertical} aria-controls="stands-layout">Postal</button>
    </div>
  </form>
</StandIntroduction>

<style>
  .stand-preview {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 14px;
    width: var(--site-frame);
    max-width: var(--site-frame-max);
    margin: clamp(28px, 3vw, 46px) auto 16px;
    color: var(--muted);
    font: 520 14px/1.3 var(--site-font);
  }
  .layouts {
    display: flex;
    padding: 3px;
    background: var(--site-panel-bg);
    border: 1px solid var(--line);
    border-radius: 8px;
  }
  .layouts button {
    display: grid;
    place-items: center;
    min-height: 40px;
    padding-inline: clamp(10px, 1.05vw, 16px);
    border-radius: 5px;
    color: var(--muted);
    background: transparent;
    border: 0;
    cursor: pointer;
    font: 550 14px/1 var(--site-font);
  }
  .layouts button[aria-pressed="true"] { color: var(--bg); background: var(--text); }
  .layouts button:focus-visible { outline: 2px solid var(--red); outline-offset: -2px; }
  @media (hover: hover) {
    .layouts button[aria-pressed="false"]:hover { color: var(--text); }
  }
  @media (prefers-reduced-motion: no-preference) {
    .layouts button { transition: color .18s, background-color .18s; }
  }
  @media (max-width: 700px) {
    .layouts { flex: 1; }
    .layouts button { min-height: 42px; flex: 1; padding-inline: 3px; font-size: clamp(12px, 3.3vw, 15px); }
  }
</style>
