<script lang="ts">
  const uid = $props.id();
  let { ready = false }: { ready?: boolean } = $props();
</script>

<!-- Vector illustration of a vehicle, independent of dealership stock. -->
<svg class:ready viewBox="0 0 640 400" fill="none" aria-hidden="true">
  <defs>
    <linearGradient id={uid + '-metal'} x2=".35" y2="1">
      <stop stop-color="#fff" stop-opacity=".33" />
      <stop offset=".18" stop-color="#fff" stop-opacity=".13" />
      <stop offset=".6" stop-color="#fff" stop-opacity=".025" />
      <stop offset="1" stop-color="#fff" stop-opacity="0" />
    </linearGradient>
    <linearGradient id={uid + '-edge'}>
      <stop stop-color="#fff" stop-opacity="0" />
      <stop offset=".35" stop-color="#fff" stop-opacity=".55" />
      <stop offset=".72" stop-color="#fff" />
      <stop offset="1" stop-color="#fff" stop-opacity=".25" />
    </linearGradient>
    <linearGradient id={uid + '-lamp'} x1="0" x2="1">
      <stop stop-color="var(--brand-bright)" stop-opacity="0" />
      <stop offset=".54" stop-color="var(--brand-bright)" stop-opacity=".46" />
      <stop offset="1" stop-color="var(--brand-bright)" />
    </linearGradient>
    <radialGradient id={uid + '-reflection'}>
      <stop stop-color="var(--brand-bright)" stop-opacity=".24" />
      <stop offset="1" stop-color="var(--brand-bright)" stop-opacity="0" />
    </radialGradient>
  </defs>
  <g stroke-linecap="round" stroke-linejoin="round">
    <ellipse cx="516" cy="210" rx="131" ry="56" fill={'url(#' + uid + '-reflection)'} />
    <path d="M22 287 Q211 290 332 290 T645 289" stroke={'url(#' + uid + '-edge)'} opacity=".46" />
    <path
      d="M-21 189 Q79 169 170 165 C203 161 221 129 309 110 Q372 99 448 117 L530 151 L583 159 L572 173 L582 189 L583 213 L588 221 L574 251 L510 271 L469 270 L467 250 Q449 155 344 253 L233 244 Q182 199 142 246 L-18 265Z"
      fill={'url(#' + uid + '-metal)'}
    />
    <path
      d="M22 187 C108 168 139 171 175 163 C207 156 250 116 327 108 Q373 102 440 115 L528 150 L583 159 L570 169"
      stroke={'url(#' + uid + '-edge)'}
      stroke-width="2.4"
    />
    <path
      d="M186 163 Q258 112 361 114 Q410 116 445 131 L483 151 L267 171 L187 170"
      fill="var(--night)"
      stroke="#fff"
      stroke-opacity=".48"
    />
    <path d="M219 155 L239 143 Q286 121 341 118 L294 159Z" fill="#ffffff0a" />
    <path d="M325 116 L315 168 L332 166 L340 114Z" fill="var(--night)" />
    <path d="M398 118 L420 157 H428 L411 120" fill="var(--night)" />
    <path
      d="M483 151 Q419 153 369 169 C377 176 431 158 514 171 Q552 177 568 171"
      stroke="#fff"
      stroke-opacity=".35"
    />
    <path
      d="M13 212 Q233 170 385 179 C422 183 454 210 469 212 Q511 216 554 215"
      stroke={'url(#' + uid + '-edge)'}
      stroke-width="1.7"
    />
    <path
      d="M567 167 L578 182 L581 210 L588 220 L574 250 L500 273 H468 M477 259 L550 245 L560 232 L579 227 M309 279 H93"
      stroke="#fff"
      stroke-opacity=".46"
    />
    <path
      d="M173 267 L287 258 L321 225 L337 178 M318 271 Q330 193 396 191 Q464 188 469 259"
      stroke="#fff"
      stroke-opacity=".31"
    />
    <path d="M273 187 L294 185 M354 182 L369 180" stroke="#ffffff6b" stroke-width="3" />
    <g transform="translate(397 242)">
      <ellipse rx="55" ry="51" fill="var(--night)" />
      {#each [43, 38, 10] as radius}
        <circle
          r={radius}
          stroke="#fff"
          stroke-opacity=".32"
          stroke-width={radius === 38 ? 2 : 1}
        />
      {/each}
      {#each Array(10) as _, i}
        <path
          transform={'rotate(' + i * 36 + ')'}
          d="M-2 -10 L-9 -32 L-2 -38 L4 -13"
          stroke="#fff"
          stroke-opacity=".15"
          fill="#ffffff09"
        />
      {/each}
    </g>
    <g class="running">
      <path
        d="M-13 207 Q279 174 395 179 L446 181 L567 183"
        stroke={'url(#' + uid + '-lamp)'}
        stroke-width="2.6"
      />
      <path
        d="M445 181 Q487 177 534 182 L560 181 L578 184 L569 191 L519 192 L483 188 L471 200 L454 199 L471 183"
        fill="var(--brand)"
        fill-opacity=".72"
      />
      <path
        d="M452 181 Q493 178 534 183 L561 182 L576 184 M461 196 L473 188 L501 189"
        stroke="var(--brand-bright)"
        stroke-width="4"
      />
      <path d="M510 190 L566 190" stroke="#fff" stroke-width="1.4" />
    </g>
    <path d="M380 302 H575 M29 254 L282 218" stroke="#fff" stroke-opacity=".06" />
    <path d="M360 307 H504" stroke={'url(#' + uid + '-lamp)'} stroke-opacity=".52" />
  </g>
</svg>

<style>
  svg {
    width: 100%;
    display: block;
  }
  .running {
    opacity: 0.82;
  }
  .ready .running,
  :global(.login-grid:focus-within) .running {
    opacity: 1;
    filter: drop-shadow(0 0 7px color-mix(in srgb, var(--brand-bright) 48%, transparent));
  }
  @media (prefers-reduced-motion: no-preference) {
    .running {
      transition:
        filter 0.42s ease-out,
        opacity 0.2s ease-out;
    }
    .ready .running {
      animation: light 0.57s ease-out;
    }
    @keyframes light {
      from {
        opacity: 0.48;
      }
      to {
        opacity: 1;
      }
    }
  }
</style>
