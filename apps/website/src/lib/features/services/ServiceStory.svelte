<script lang="ts">
  import { scrollFrame } from '../motion/scrollFrame';
  import type { ServiceSlug } from './services';

  let { slug }: { slug: ServiceSlug } = $props();

  // Begin at the same pose on the server and during hydration.
  let progress = $state(0);
  let ink = $state<SVGPathElement>();
  const inkLength = $derived(ink?.getTotalLength() ?? 0);
  const clamp = (n: number) => Math.min(1, Math.max(0, n));

  function follow(node: HTMLElement) {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const frame = scrollFrame(() => {
      const rect = node.getBoundingClientRect();
      const centre = rect.top + rect.height / 2;
      // Use all the available travel even when a large screen opens midway down the scene.
      const start = Math.min(centre + window.scrollY, window.innerHeight * 0.98);
      const distance = Math.max(start * 0.62, start - window.innerHeight * 0.2);
      const next = clamp((start - centre) / Math.max(1, distance));
      return () => {
        progress = next;
      };
    });
    function disconnect() {
      frame.cancel();
      window.removeEventListener('scroll', frame.schedule);
      window.removeEventListener('resize', frame.schedule);
    }
    function update() {
      disconnect();
      if (reduced.matches) {
        progress = 0.5;
        return;
      }
      window.addEventListener('scroll', frame.schedule, { passive: true });
      window.addEventListener('resize', frame.schedule);
      frame.runNow(performance.now());
    }
    reduced.addEventListener('change', update);
    update();
    return {
      destroy() {
        disconnect();
        reduced.removeEventListener('change', update);
      },
    };
  }
</script>

{#snippet wheel(x: number, turn: number)}
  <g transform={'translate(' + x + ' 73)'}>
    <circle r="17" fill="var(--bg)" stroke-width="1.7" />
    <circle r="12.2" stroke-width="1" fill="var(--metal)" />
    <g transform={'rotate(' + turn + ')'} stroke-width="1.4">
      {#each [0, 72, 144, 216, 288] as angle}
        <path transform={'rotate(' + angle + ')'} d="M-1 -2 -3 -11 M1 -2 2 -11" />
      {/each}
    </g>
    <circle r="2.4" fill="var(--bg)" />
  </g>
{/snippet}

{#snippet motor(x: number, turn: number, estate: boolean)}
  <g transform={'translate(' + x + ' 33) scale(.92)'} stroke-width="1.65">
    <path
      fill="var(--bg)"
      d={estate
        ? 'M9 35 25 14Q27 11 42 11L125 12Q148 13 187 42L226 48Q253 53 255 61L258 75 252 80H224A21 21 0 1 0 183 80H75A21 21 0 1 0 34 80L12 78 5 71 8 60Z'
        : 'M9 40 38 36 81 18Q93 13 116 13 147 12 188 42L228 48Q252 53 255 61L258 75 252 80H224A21 21 0 1 0 183 80H75A21 21 0 1 0 34 80L12 78 5 71 8 60Z'}
    />
    <path
      fill={estate ? 'var(--metal)' : 'var(--paint)'}
      stroke="none"
      d="M10 44 185 46 246 56 220 54Q196 43 179 63L77 72Q68 44 42 53L8 54Z"
    />
    <path
      fill="var(--metal)"
      stroke-width="1.3"
      d={estate ? 'M24 37 34 17H123Q139 17 174 41Z' : 'M53 37Q83 18 105 18H124Q142 19 175 41Z'}
    />
    <path d="M115 18 118 40 M65 17 67 38" stroke-width="3" opacity={estate ? 1 : 0} />
    {#if !estate}<path d="M107 18 110 39" stroke-width="3.6" />{/if}
    <path d="M8 49 32 50 22 45 9 44Z" fill="var(--red)" stroke="var(--red)" />
    <path d="M222 52 251 57 248 62 232 59Z M257 68H241L235 76H257" />
    <path
      d="M29 45 186 46 236 52M78 75H179M77 69 175 65M163 42 168 39 176 40 172 44Z"
      stroke-width="1.1"
    />
    <path d="M69 51h8m54 1h8" stroke-linecap="round" stroke-width="1.8" />
    <path
      d="M67 39 63 45V52M116 40Q114 52 119 74M171 45 175 52V70L171 75"
      stroke-width="0.9"
      opacity=".6"
    />
    {@render wheel(54.5, turn)}
    {@render wheel(203.5, turn)}
  </g>
{/snippet}

<div class="story" use:follow aria-hidden="true">
  <svg
    viewBox="0 0 480 132"
    fill="none"
    stroke="currentColor"
    stroke-width="1.5"
    stroke-linecap="round"
    stroke-linejoin="round"
    focusable="false"
  >
    {#if slug === 'consultoria-automovel'}
      <g transform={'translate(' + -progress * 54 + ' 0)'} opacity=".34" stroke-width="1.3">
        <path
          d="M0 113V61H28V43L47 33 65 43V58H85V21H120V54L142 46 171 58V82H215V116M49 113V75H91V114M62 88H72V114M95 31H110M95 40H110M95 49H110M95 58H110M37 50H46V60H37Z M133 66h9v12h-9Z M154 66h9v12h-9Z"
        />
        <path d="M180 87Q251 26 318 67Q366 89 428 31Q465 8 565 50M270 89Q347 53 402 65T563 27" />
        {#each [347, 410, 486, 504] as x, i}
          <g transform={'translate(' + x + ' 114) scale(' + (i % 2 ? 0.75 : 1) + ')'}>
            <path d="M0 0V-25M0-12C-25-9 -10-33 0-57C9-34 25-8 0-12Z" fill="var(--bg)" />
          </g>
        {/each}
      </g>
      <circle cx="305" cy="21" r="12" stroke="var(--red)" opacity=".8" />
      <path d="M0 116H480" opacity=".58" />
      {@render motor(18 + progress * 206, progress * 755, false)}
    {:else if slug === 'retoma'}
      <path d="M0 116H480" opacity=".58" />
      {@const arrive = 395 * (1 - progress) ** 1.66}
      {@const depart = 395 * progress ** 1.66}
      <g transform="translate(24 11.6) scale(.9)">
        {@render motor(120 - arrive, -arrive * 3.66, false)}
        {@render motor(120 + depart, depart * 3.66, true)}
      </g>
    {:else if slug === 'revisao-e-preparacao'}
      {@const turn = progress * 92}
      <g transform="translate(217 65)">
        <path
          d="M-228-31 -103-36Q-74-37-61-49T-29-65M40-65 128-51Q175-44 186-31L205 34 182 47H62Q79 25 71 0C60-82-52-87-72-7L-77 43H-227M-220 34-88 30M80-36 185-30 170-17 108-21ZM202 11H157L151 35H195M86-51 138-42"
          opacity=".44"
        />
        <circle r="54" fill="var(--bg)" stroke-width="2" />
        <circle r="47" stroke-width="8" opacity=".15" />
        <circle r="41" fill="var(--metal)" />
        <g transform={'rotate(' + turn + ')'}>
          {#each Array(20) as _, i}
            <path transform={'rotate(' + i * 18 + ')'} d="M0 -36v-1M2 -32v-1" opacity=".65" />
          {/each}
          <circle r="18" fill="var(--bg)" />
          <circle r="8" />
          {#each [0, 72, 144, 216, 288] as angle}
            <circle transform={'rotate(' + angle + ')'} cx="0" cy="-13" r="1.7" />
          {/each}
        </g>
        <path
          d="M-44-20Q-50 0-43 21L-31 22-25 16V-17L-31-23Z"
          stroke="var(--red)"
          fill="var(--red)"
        />
        <g
          transform={'rotate(' + turn + ')'}
          opacity={1 - Math.sin(Math.PI * progress) * 0.86}
          fill="var(--bg)"
        >
          {#each [0, 72, 144, 216, 288] as angle}
            <path transform={'rotate(' + angle + ')'} d="M-4-9 -12-41 -8-42 0-19 6-43 10-42 4-9Z" />
          {/each}
          <circle r="10" />
        </g>
        <path
          d="M32 43Q53 28 54 0"
          stroke="var(--red)"
          stroke-width="3"
          transform={'rotate(' + (progress * 250 - 156) + ')'}
        />
      </g>
      <path d="M0 120H480" opacity=".5" />
    {:else if slug === 'garantia'}
      {@const signature = clamp((progress - 0.06) / 0.8)}
      {@const nib = ink?.getPointAtLength(signature * inkLength) ?? { x: 10, y: 24 }}
      {@const lift = clamp((progress - 0.86) / 0.14)}
      <g transform="translate(219 65) rotate(-5)">
        <rect
          x="-108"
          y="-35"
          width="216"
          height="90"
          rx="3"
          stroke-opacity=".35"
          fill="var(--bg)"
          transform="rotate(8)"
        />
        <rect x="-111" y="-47" width="222" height="97" rx="3" fill="var(--bg)" />
        <g transform="translate(-94 -34) scale(.148)" fill="var(--red)" stroke="none">
          <path
            d="M-21 101C57 72 102 83 165 51C230 19 265 15 350 45Q387 58 423 62C310 53 302 15 185 50Q237 23 299 25C173 1 152 77 -21 101ZM-4 114C79 74 144 62 221 76C338 97 400 74 563 109C439 58 422 83 302 63C204 47 127 48 -4 114Z"
          />
        </g>
        <path d="M-94-2H8M-94 8H-16M-94 18H0M-94 28H-27M15 31H95M45-26H95M62-18H95" opacity=".34" />
        <path
          bind:this={ink}
          d="M10 24C15 14 29 7 28 16S15 27 21 22S48-9 43 2S18 40 33 23S51 4 49 14S42 26 54 18S54 25 61 19S67 19 72 17L88 13"
          stroke="var(--red)"
          stroke-width="2.3"
          pathLength="1"
          stroke-dasharray="1"
          stroke-dashoffset={1 - signature}
        />
        <g
          transform={'translate(' +
            (nib.x + lift * 9) +
            ' ' +
            (nib.y - lift * 6) +
            ') rotate(' +
            (72 - progress * 4) +
            ')'}
        >
          <path d="M0 0 -4-19V-106Q0-110 4-106V-19Z" fill="var(--bg)" />
          <path d="M-4-19H4M-4-25H4M-4-62H4M-4-66H4M-4-99H7V-72" />
          <path d="M-3-93V-68" stroke="var(--red)" stroke-width="2" />
        </g>
      </g>
    {:else if slug === 'financiamento'}
      {@const day = progress * 21 + 3}
      <g transform="translate(128 25)">
        <path d="M3 73 -15 85H132L149 73" opacity=".5" />
        <rect width="149" height="86" rx="4" fill="var(--bg)" />
        <path d="M0 18H149" stroke="var(--red)" stroke-width="2.2" />
        {#each [15, 39, 63, 87, 111, 135] as x}
          <path transform={'translate(' + x + ' 0)'} d="M-4 4V-5A4 4 0 0 1 4-5V4" />
        {/each}
        {#each Array(28) as _, i}
          <g
            transform={'translate(' +
              (18 + (i % 7) * 19) +
              ' ' +
              (32 + Math.floor(i / 7) * 14) +
              ')'}
          >
            <path d="M-3 0H3" stroke-width="2" opacity={0.25 + 0.75 * clamp(day - i + 1)} />
            <rect
              x="-7"
              y="-5.5"
              width="14"
              height="11"
              rx="2"
              stroke="var(--red)"
              stroke-width="1.8"
              opacity={clamp(1 - Math.abs(i - day))}
            />
          </g>
        {/each}
      </g>
      <g
        transform={'translate(' + (306 - 28 * progress) + ' 10) rotate(' + (7 - 6 * progress) + ')'}
      >
        <rect width="87" height="106" rx="8" fill="var(--bg)" />
        <rect x="10" y="11" width="67" height="22" rx="2" fill="var(--metal)" />
        <g stroke-width="1.7" stroke="var(--red)">
          <path d="M44 16V28" stroke="currentColor" opacity=".22" />
          <g transform="translate(-36 0)" opacity={1 - 0.68 * progress}>
            <path d="M57 28 68 16" />
            <circle cx="58" cy="18.5" r="2.4" /><circle cx="67" cy="25.5" r="2.4" />
          </g>
          <path
            d="M68 16A7 7 0 1 0 68 28M56 20H66M56 24H65"
            opacity={0.32 + 0.68 * progress}
          />
        </g>
        {#each Array(16) as _, i}
          <rect
            x={10 + (i % 4) * 18}
            y={42 + Math.floor(i / 4) * 14}
            width="12"
            height="8"
            rx="1.5"
            opacity={i === 15 ? 1 : 0.65}
            stroke={i === 15 ? 'var(--red)' : 'currentColor'}
            fill={i === 15 ? 'var(--red)' : 'var(--metal)'}
          />
        {/each}
      </g>
    {:else}
      <path d="M0 114H480" opacity=".55" />
      <g transform="translate(295 19)">
        <path
          d="M0 95V13L82 1 181 15V95M11 95V42H72V95M93 95V42H171V95M31 44V95M54 45V95M118 43V95M144 44V95M0 17H181"
          opacity=".6"
        />
        <path d="M-1 21H179L188 41H-9Z" fill="var(--paint)" stroke="var(--red)" />
        <path d="M82 21V41M0 46H70M96 46H177" stroke="var(--red)" />
        <path
          d="M6 38Q25 37 37 30T66 33Q51 26 42 27Q33 27 22 33ZM96 38Q115 37 127 30T156 33Q141 26 132 27Q123 27 112 33Z"
          fill="var(--red)"
          stroke="none"
        />
      </g>
      <g transform="translate(304 34) scale(.69)">
        {@render motor(0, 0, false)}
      </g>
      <g transform="translate(26 11)">
        <rect width="56" height="104" rx="9" fill="var(--bg)" />
        <path d="M20 6h16M18 97h20" stroke-width="2" />
        <path
          d="M15 36Q12 36 13 40C15 53 24 64 40 66Q43 66 43 63V58Q43 56 41 56L35 54Q33 54 30 57Q25 54 22 49Q25 46 25 44L23 38Q23 36 21 36Z"
          stroke="var(--red)"
          fill="var(--paint)"
        />
      </g>
      <g stroke-width="2.6" stroke="var(--red)">
        {#each [2, 3, 7, 5, 12, 17, 7, 2, 4, 8, 14, 25, 31, 16, 6, 9, 15, 13, 9, 4, 6, 12, 23, 17, 10, 6, 3, 2, 4, 10, 14, 9, 7, 2, 4, 2] as amplitude, i}
          <path
            d={'M0 -' + amplitude + 'V' + amplitude}
            transform={'translate(' + (95 + i * 5.25) + ' 64)'}
            opacity={0.22 + 0.78 * clamp(1 - Math.abs(i - progress * 35) / 8)}
          />
        {/each}
      </g>
    {/if}
  </svg>
</div>

<style>
  .story {
    color: color-mix(in srgb, var(--text) 86%, var(--muted));
    --metal: color-mix(in srgb, var(--text) 10%, var(--bg));
    --paint: color-mix(in srgb, var(--red) 19%, var(--bg));
    overflow: hidden;
    margin-bottom: clamp(14px, 1.4vw, 22px);
    mask-image: linear-gradient(90deg, transparent, black 6%, black 94%, transparent);
  }
  svg {
    display: block;
    margin: 0 auto;
    width: 100%;
    max-width: 485px;
    aspect-ratio: 480 / 132;
  }
  @media (max-width: 820px) {
    .story {
      margin-bottom: 20px;
    }
  }
</style>
