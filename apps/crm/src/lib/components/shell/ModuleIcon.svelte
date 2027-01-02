<script lang="ts">
  import { Activity, BookOpen, Globe, Settings, UsersRound } from 'lucide-svelte';
  import type { Area } from './destinations';

  let {
    type,
    size,
    class: className = '',
  }: { type: Area; size?: number; class?: string } = $props();
  const resources = {
    atividade: Activity,
    guia: BookOpen,
    site: Globe,
    equipa: UsersRound,
    definicoes: Settings,
  };
</script>

{#if type === 'atividade' || type === 'guia' || type === 'site' || type === 'equipa' || type === 'definicoes'}
  {@const Glyph = resources[type]}
  <Glyph class={className} size={size ?? 21} strokeWidth={2} aria-hidden="true" data-area={type} />
{:else}
  <svg
    class={className}
    data-area={type}
    width={size ?? 22}
    height={size ?? 22}
    style:--glyph-size={size ? size + 'px' : undefined}
    viewBox="0 0 22 22"
    fill="none"
    stroke="currentColor"
    stroke-width="1.95"
    shape-rendering="geometricPrecision"
    stroke-linecap="round"
    stroke-linejoin="round"
    focusable="false"
    aria-hidden="true"
  >
    <g class="drawing" class:stamp={type === 'vendas'}>
      {#if type === 'dashboard'}
        <g fill="currentColor" stroke="none">
          <rect x="10" y="1" width="2" height="4" rx="1" />
          <rect x="4" y="3" width="2" height="4" rx="1" transform="rotate(-36 5 5)" />
          <rect x="16" y="3" width="2" height="4" rx="1" transform="rotate(36 17 5)" />
          <rect x="1.5" y="7.5" width="2" height="3.5" rx="1" transform="rotate(-70 2.5 9.25)" />
          <rect x="18.5" y="7.5" width="2" height="3.5" rx="1" transform="rotate(70 19.5 9.25)" />
        </g>
        <circle
          class="pin dawn"
          cx="11"
          cy="14.5"
          r="5.6"
          style="clip-path:inset(-20% -20% 50% -20%) fill-box"
        />
        <path d="M2 15h18" /><path d="M6.5 19h9" />
      {:else if type === 'oportunidades'}
        <rect
          x="2"
          y="3"
          width="18"
          height="14"
          rx="6.8"
          style="clip-path:polygon(-10% -10%,110% -10%,110% 110%,45% 110%,45% 58%,25% 58%,25% 110%,-10% 110%)"
        />
        <path d="M5.45 16.1 4.75 19.55 10 17" />
        <g class="pin chat" fill="currentColor" stroke="none">
          <circle cx="7" cy="10" r="1.25" /><circle cx="11" cy="10" r="1.25" /><circle
            cx="15"
            cy="10"
            r="1.25"
          />
        </g>
      {:else if type === 'viaturas'}
        <path
          d="M3.55 9.15 5 5.6A2.55 2.55 0 0 1 7.35 4h7.3A2.55 2.55 0 0 1 17 5.6l1.45 3.55M2 8.25 3.55 9M18.45 9 20 8.25"
        />
        <rect x="2" y="9" width="18" height="8" rx="2.6" />
        <g fill="currentColor" stroke="none">
          <rect x="2.6" y="16" width="3.2" height="4" rx="1.5" />
          <rect x="16.2" y="16" width="3.2" height="4" rx="1.5" />
        </g>
        <g class="pin lights"><path d="m5.4 12.75 2.1.4" /><path d="m16.6 12.75-2.1.4" /></g>
      {:else if type === 'clientes'}
        <circle cx="11" cy="6.8" r="4.25" />
        <path class="pin" d="M3.4 19.3c.55-3.75 3.5-5.5 7.6-5.5s7.05 1.75 7.6 5.5" />
      {:else if type === 'vendas'}
        <g class="ticket">
          <path
            d="M10.8 2H4.9A2.9 2.9 0 0 0 2 4.9v5.9c0 .88.35 1.7.96 2.3l6.16 6.16a2.52 2.52 0 0 0 3.56 0l6.58-6.58a2.52 2.52 0 0 0 0-3.56L13.1 2.96A3.25 3.25 0 0 0 10.8 2Z"
          />
          <circle
            class="pin"
            cx="7.15"
            cy="7.15"
            r="1.7"
            stroke-width="1.65"
            fill="currentColor"
            fill-opacity="0"
          />
          <path d="m10.4 14.9 4.5-4.5" />
        </g>
      {:else if type === 'tarefas'}
        <path d="M10.5 5H20" /><path d="M10.5 11H20" /><path d="M10.5 17h7.35" />
        <path class="pin" d="m2 4.72 1.65 1.67 3.2-3.18M2 10.72l1.65 1.67 3.2-3.18" />
        <circle cx="4.2" cy="17" r="1.4" fill="currentColor" stroke="none" />
      {:else if type === 'financeiro'}
        <rect x="1.95" y="5" width="18.1" height="12" rx="3" />
        <circle class="pin" cx="11" cy="11" r="3" />
        <path d="M5 11h.05m11.9 0H17" stroke-width="2.35" />
      {/if}
    </g>
  </svg>
{/if}

<style>
  svg {
    display: block;
    flex: none;
    width: var(--glyph-size, var(--nav-icon-size, 22px));
    height: var(--glyph-size, var(--nav-icon-size, 22px));
  }
  .pin:not(.chat) {
    stroke: var(--nav-pin, currentColor);
  }
  .chat {
    color: var(--nav-pin, currentColor);
  }
  .drawing,
  .ticket,
  .lights,
  .dawn,
  .chat {
    transform-origin: 11px 11px;
  }
  :global([data-crm-press]) .ticket circle {
    fill-opacity: 1;
    fill: var(--nav-pin, currentColor);
  }
  @media (prefers-reduced-motion: no-preference) {
    .drawing,
    .lights,
    .dawn,
    .chat {
      transition: transform 245ms var(--ease-brand);
    }
    .ticket circle {
      transition: fill-opacity 90ms;
    }
    :global([data-crm-press]) .drawing:not(.stamp) {
      transform: scale(0.91);
      transition-duration: 70ms;
    }
    /* A press stamps the tag on its original diagonal. Whole-pixel travel
       keeps both long edges clear when held, even at desktop scale. */
    :global([data-crm-press]) .stamp {
      transform: translateY(1px);
      transition-duration: 70ms;
    }
    :global([data-crm-press]) .dawn {
      transform: translateY(0.88px);
    }
    :global([data-crm-press]) .lights {
      transform: scaleX(1.22);
    }
    :global([data-crm-press]) .chat {
      transform: scaleX(0.74);
    }
    :global([data-crm-press]) :is(.lights, .dawn, .chat) {
      transition-duration: 80ms;
    }
  }
</style>
