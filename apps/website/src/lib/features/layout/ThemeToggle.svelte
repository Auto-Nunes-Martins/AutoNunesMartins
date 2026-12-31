<script lang="ts">
  import { Sun, Moon } from 'lucide-svelte';
  let { dark, onchange }: { dark: boolean; onchange: () => void } = $props();
</script>

<button
  class="theme-command"
  data-theme-command
  type="button"
  aria-label={dark ? 'Mudar para tema claro' : 'Mudar para tema escuro'}
  title={dark ? 'Mudar para tema claro' : 'Mudar para tema escuro'}
  onclick={onchange}
>
  <span class="theme-icons" aria-hidden="true">
    <span class="theme-sun"><Sun size={19} strokeWidth={1.5} aria-hidden="true" /></span>
    <span class="theme-moon"><Moon size={19} strokeWidth={1.5} aria-hidden="true" /></span>
  </span>
</button>

<style>
  .theme-icons { display: inline-grid; flex: none; }
  .theme-sun, .theme-moon { display: inline-flex; grid-area: 1 / 1; }
  .theme-moon, :global(html[data-theme='light']) .theme-sun {
    opacity: 0;
    transform: rotate(-24deg) scale(.7);
  }
  :global(html[data-theme='light']) .theme-moon { opacity: 1; transform: none; }
  .theme-command {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 44px;
    height: 44px;
    min-width: 44px;
    min-height: 44px;
    padding: 0;
    background: color-mix(in srgb, var(--text) 5%, transparent);
    border: 0;
    border-radius: 50%;
    color: var(--text);
    cursor: pointer;
    flex-shrink: 0;
  }
  @media (max-width: 700px) {
    .theme-command {
      width: 100%;
      justify-content: flex-start;
      background: transparent;
      padding-inline: 8px;
      border-radius: 6px;
      font: 520 15px/1.3 var(--site-font);
      letter-spacing: -.015em;
    }
    .theme-command::after { content: attr(aria-label); }
  }
  .theme-command:hover {
    background: color-mix(in srgb, var(--text) 9%, transparent);
  }
  .theme-command:focus-visible {
    outline: 2px solid var(--text);
    outline-offset: 3px;
  }
  @media (prefers-reduced-motion: no-preference) {
    .theme-sun, .theme-moon { transition: opacity 140ms, transform 180ms ease-out; }
    .theme-command {
      transition: background-color 180ms ease;
    }
  }
</style>
