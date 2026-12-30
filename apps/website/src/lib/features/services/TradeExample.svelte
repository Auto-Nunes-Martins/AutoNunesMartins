<script lang="ts">
  import { Minus, Plus } from 'lucide-svelte';
  import { euros, tradeExample } from './serviceTools';

  const { price, initial, step } = tradeExample;
  let trade = $state<number>(initial);
</script>

<dl class="trade">
  <div>
    <dt>Preço da viatura escolhida</dt>
    <dd>{euros(price)}</dd>
  </div>
  <div class="exchange">
    <dt>Valor da retoma</dt>
    <dd>
      <button
        type="button"
        aria-label={'Diminuir a retoma em ' + euros(step)}
        disabled={trade === 0}
        onclick={() => (trade = Math.max(0, trade - step))}
      >
        <Minus size={17} aria-hidden="true" />
      </button>
      <span>{euros(trade)}</span>
      <button
        type="button"
        aria-label={'Aumentar a retoma em ' + euros(step)}
        disabled={trade === price}
        onclick={() => (trade = Math.min(price, trade + step))}
      >
        <Plus size={17} aria-hidden="true" />
      </button>
    </dd>
  </div>
  <div class="balance" aria-live="polite" aria-atomic="true">
    <dt>Diferença a pagar</dt>
    <dd>{euros(price - trade)}</dd>
  </div>
</dl>
<div
  class="breakdown"
  style:--exchange={trade + 'fr'}
  style:--balance={price - trade + 'fr'}
  aria-hidden="true"
>
  <span></span><span></span>
</div>
<div class="example-info">
  <small>Valores ilustrativos</small>
  <button type="button" class="reset" disabled={trade === initial} onclick={() => (trade = initial)}>Repor exemplo</button>
</div>

<style>
  dl,
  dd,
  dt {
    margin: 0;
  }
  .trade > div {
    display: grid;
    grid-template-columns: minmax(0, 1fr) max-content;
    align-items: center;
    gap: 12px;
    padding-block: 15px;
    font-variant-numeric: tabular-nums;
  }
  .trade > div + div {
    border-top: 1px solid var(--line);
  }
  dt {
    letter-spacing: -0.025em;
    font-weight: 450;
  }
  dd {
    color: var(--text);
    font-size: 1.2em;
    line-height: 1.2;
    font-weight: 525;
    letter-spacing: -0.04em;
  }
  .balance dd {
    font-size: clamp(26px, 2.7vw, 44px);
    font-weight: 500;
    letter-spacing: -0.045em;
  }
  .balance dt {
    font-weight: 550;
    color: var(--text);
  }
  .exchange dd {
    display: flex;
    align-items: center;
    justify-content: space-between;
    text-align: center;
    gap: 6px;
  }
  .exchange span {
    min-width: 8ch;
  }
  button {
    display: inline-flex;
    justify-content: center;
    align-items: center;
    color: var(--text);
    background: transparent;
    border: 1px solid color-mix(in srgb, currentColor 32%, transparent);
    border-radius: 6px;
    min-height: 44px;
    min-width: 44px;
    cursor: pointer;
  }
  button:disabled {
    color: var(--muted);
    cursor: default;
  }
  button:enabled:is(:hover, :focus-visible) {
    background: var(--text);
    color: var(--bg);
  }
  .example-info { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; }
  .example-info small, .reset { font: 500 13px/1.35 var(--site-font); letter-spacing: -.012em; }
  .example-info small { color: var(--muted); }
  .reset { border: 0; padding-inline: 5px; }
  .reset:disabled { visibility: hidden; }
  @media (scripting: none) { button { display: none; } }
  .breakdown {
    display: grid;
    grid-template-columns: minmax(0, var(--exchange)) minmax(0, var(--balance));
    margin-block: 7px;
    height: 6px;
    gap: 3px;
  }
  .breakdown span {
    background: var(--text);
    border-radius: 1px;
  }
  .breakdown span:first-child {
    background: var(--red);
  }
  @media (max-width: 359px) {
    .trade .exchange {
      grid-template-columns: 1fr;
      gap: 6px;
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    .breakdown {
      transition: grid-template-columns 230ms ease-out;
    }
    button {
      transition:
        color 160ms ease,
        background 160ms ease;
    }
  }
</style>
