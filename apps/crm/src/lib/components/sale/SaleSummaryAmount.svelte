<script lang="ts">
  import { untrack } from 'svelte';
  import { prefersReducedMotion } from 'svelte/motion';

  type Mode = 'initial' | 'replace' | 'arrive';
  type DigitUpdate = { digit: string; reduced: boolean; mode: Mode };

  let { value }: { value: string } = $props();
  let previous = untrack(() => value);
  const active = new Set<HTMLElement>();
  let mode = $state<Mode>('initial');
  $effect.pre(() => {
    if (value === previous) return;
    // A changed sign or number of places cannot share an outgoing face
    // with newly inserted digits without momentarily showing a mixed amount.
    const sameShape = previous.replace(/\d/g, '#') === value.replace(/\d/g, '#');
    mode = sameShape && !active.size ? 'replace' : 'arrive';
    previous = value;
  });
  const numeric = $derived(/\d/.test(value));

  function slide(track: HTMLElement, first: DigitUpdate) {
    let last = first.digit;
    let motion: Animation | undefined;
    const outgoing = track.firstElementChild as HTMLElement;

    function clear() {
      if (motion) {
        motion.onfinish = null;
        motion.cancel();
        motion = undefined;
      }
      delete track.dataset.moving;
      delete outgoing.dataset.previous;
      active.delete(track);
    }

    function arrive(from = '.26em', opacity = .68, duration = 340) {
      clear();
      track.dataset.moving = '';
      active.add(track);
      motion = track.animate([
        { transform: `translateY(${from})`, opacity },
        { transform: 'translateY(0)', opacity: 1 },
      ], {duration, easing: 'cubic-bezier(.22,.4,.36,1)', fill: 'both'});
      motion.onfinish = clear;
    }

    function replace(previousDigit: string) {
      outgoing.dataset.previous = previousDigit;
      track.dataset.moving = '';
      active.add(track);
      motion = track.animate([
        { transform: 'translateY(0)', opacity: 1 },
        { transform: 'translateY(-.19em)', opacity: .68 },
      ], {duration: 220, easing: 'cubic-bezier(.4,.1,.76,.58)', fill: 'both'});
      motion.onfinish = () => arrive('.26em', .68, 420);
    }

    if (first.mode !== 'initial' && !first.reduced) arrive();

    return {
      update({ digit, reduced, mode }: DigitUpdate) {
        if (reduced) clear();
        else if (mode === 'arrive' && outgoing.dataset.previous !== undefined) {
          // A second edit replaces every outgoing glyph immediately. Subsequent
          // keystrokes update the live digit during the same short settling motion.
          arrive('.14em', .84, 260);
        } else if (last !== digit && !motion) {
          if (mode === 'replace') replace(last);
          else arrive();
        }
        last = digit;
      },
      destroy: clear,
    };
  }
</script>

{#if numeric}
  {#each value as character, index (value.length - index)}
    {#if /\d/.test(character)}
      <span class="place"><span class="track" use:slide={{digit: character, reduced: prefersReducedMotion.current, mode}}
        ><span class="outgoing" aria-hidden="true"></span><span class="digit">{character}</span></span></span>
    {:else}<span>{character}</span>{/if}
  {/each}
{:else}
  <span>{value}</span>
{/if}

<style>
  .place { display: inline-block; position: relative; width: .94ch; text-align: center; }
  .track { display: inline-block; position: relative; width: 100%; }

  @media (prefers-reduced-motion: no-preference) {
    .outgoing:global([data-previous])::before { content: attr(data-previous); position: absolute; inset: 0; pointer-events: none; }
    .outgoing:global([data-previous]) + .digit { opacity: 0; }
  }
  @media (prefers-reduced-motion: reduce) {
    span { transition-property: none; }
  }
</style>
