<script lang="ts">
  import { untrack } from 'svelte';
  import { prefersReducedMotion } from 'svelte/motion';

  type Mode = 'initial' | 'rise' | 'fall' | 'arrive';
  type DigitUpdate = { digit: string; reduced: boolean; mode: Mode };

  let { value, subtle = false }: { value: string; subtle?: boolean } = $props();
  let previous = untrack(() => value);
  const active = new Set<HTMLElement>();
  let mode = $state<Mode>('initial');
  $effect.pre(() => {
    if (value === previous) return;
    // A changed sign or number of places cannot share an outgoing face
    // with newly inserted digits without momentarily showing a mixed amount.
    const sameShape = previous.replace(/\d/g, '#') === value.replace(/\d/g, '#');
    // With equal signs, separators and digit counts, the first different
    // character determines which way the entire number moves.
    const rising = (value > previous) !== /^[-−]/.test(value);
    mode = !sameShape || active.size || subtle ? 'arrive' : rising ? 'rise' : 'fall';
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

    function animate(from: string, duration: number, opacity = 1) {
      track.dataset.moving = '';
      active.add(track);
      motion = track.animate([
        { transform: `translateY(${from})`, opacity },
        { transform: 'translateY(0)', opacity: 1 },
      ], {duration, easing: 'cubic-bezier(.25,.12,.19,1)', fill: 'both'});
      motion.onfinish = clear;
    }

    function arrive() {
      clear();
      animate(subtle ? '.09em' : '.2em', 160, .72);
    }

    function roll(previousDigit: string, direction: 'rise' | 'fall') {
      outgoing.dataset.previous = previousDigit;
      outgoing.style.setProperty('--shift', direction === 'rise' ? '-100%' : '100%');
      // A single track keeps the two glyphs exactly one line apart.
      animate(direction === 'rise' ? '100%' : '-100%', 260);
    }

    if (first.mode !== 'initial' && !first.reduced) arrive();

    return {
      update({ digit, reduced, mode }: DigitUpdate) {
        if (reduced) clear();
        else if (mode === 'arrive' && outgoing.dataset.previous !== undefined) {
          // A second edit replaces every outgoing glyph immediately. Subsequent
          // keystrokes update the live digit during the same short settling motion.
          arrive();
        } else if (last !== digit && !motion) {
          if (mode === 'rise' || mode === 'fall') roll(last, mode);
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
  .place { display: inline-block; position: relative; width: 1.01ch; text-align: center; }
  .track { display: inline-block; position: relative; width: 100%; }

  @media (prefers-reduced-motion: no-preference) {
    .place:has(.track:global([data-moving])) { clip-path: inset(0 -.02em); }
    .outgoing:global([data-previous])::before {
      content: attr(data-previous);
      position: absolute;
      inset: 0;
      transform: translateY(var(--shift));
      pointer-events: none;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    span { transition-property: none; }
  }
</style>
