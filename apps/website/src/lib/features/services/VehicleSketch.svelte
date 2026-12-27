<script lang="ts" module>
  export type BodyStyle = 'berlina' | 'citadino' | 'carrinha' | 'suv';

  // Roof, glazing and coachwork in the same coordinate system as the wheel centres.
  const shapes = {
    berlina: {
      shell:
        'M80 214 89 190 85 183 Q133 185 178 178 C257 164 365 98 459 87 Q589 72 677 112 Q723 132 844 201',
      glass:
        'M241 185 Q352 115 452 102 Q573 83 670 124 Q747 163 803 207 Q508 194 299 195 Q258 195 241 185Z',
      rail: 'M157 191 Q264 162 356 120 T596 91 Q655 96 843 205',
      pillar: 'M283 151 369 104 314 192H296Z',
      rear: 'M352 125 311 204 Q300 215 303 242',
      finish: 'red',
    },
    citadino: {
      shell: 'M80 214 89 179 143 84 139 68 Q159 56 246 56 Q515 39 606 77 Q679 102 843 201',
      glass:
        'M151 167 186 88 Q195 78 229 76 C486 53 572 72 643 111 Q738 159 803 207 L240 191 Q159 185 151 167Z',
      rail: 'M172 70 Q483 28 606 80 Q689 117 845 204',
      pillar: 'M182 43 245 41 212 187H202Z',
      rear: 'M215 79 183 211 198 245',
      finish: 'red',
    },
    carrinha: {
      shell: 'M80 214 95 164 139 99 129 88 Q139 80 178 78 C378 62 550 57 646 102 Q725 137 844 201',
      glass:
        'M127 166 171 105 Q178 98 209 96 Q537 61 636 115 Q731 159 803 207 L180 188 Q146 185 127 166Z',
      rail: 'M154 90 C431 56 572 61 657 110 Q732 146 846 204',
      pillar: 'M302 70 336 71 303 202H286Z',
      rear: 'M314 86 283 203 300 243',
      finish: 'graphite',
    },
    suv: {
      shell: 'M80 214 93 164 159 71 147 61 Q230 42 468 42 C623 42 680 81 844 201',
      glass:
        'M166 151 220 79 Q238 69 271 68 C509 47 587 56 675 117 Q766 179 803 207 L210 182 Q166 178 166 151Z',
      rail: 'M180 64 Q486 17 608 71 Q692 106 845 204',
      pillar: 'M300 54 342 52 312 195H285Z',
      rear: 'M320 65 286 197 303 241',
      finish: 'silver',
    },
  } as const;
</script>

<script lang="ts">
  import AlloyWheel from './AlloyWheel.svelte';
  let { model = 'berlina', split }: { model?: BodyStyle; split?: number } = $props();
  const view = $derived(shapes[model]);
  const compact = $derived(model === 'citadino');
  const suv = $derived(model === 'suv');
  const stretch = $derived(compact ? 0.865 : suv ? 0.96 : 1);
  const position = $derived((1 - stretch) * 600);
  const profile = $derived('translate(' + position + ' 0) scale(' + stretch + ' 1)');
</script>

<svg
  class="profile"
  viewBox="0 0 1200 480"
  xmlns="http://www.w3.org/2000/svg"
  aria-hidden="true"
  focusable="false"
>
  <defs>
    <linearGradient id="anm-paint-red" x1="0" x2="0" y1="0" y2="1">
      <stop stop-color="#6c070e" /><stop offset=".12" stop-color="#c30516" />
      <stop offset=".29" stop-color="#76030b" /><stop offset=".39" stop-color="#f42a30" />
      <stop offset=".455" stop-color="#9d020b" /><stop offset=".51" stop-color="#66040c" />
      <stop offset=".56" stop-color="#7b040e" /><stop offset=".735" stop-color="#d41220" />
      <stop offset=".84" stop-color="#b40411" /><stop offset=".97" stop-color="#470009" /><stop
        offset="1"
        stop-color="#18090d"
      />
    </linearGradient>
    <linearGradient id="anm-paint-silver" x1="0" x2="0" y1="0" y2="1">
      <stop stop-color="#676a6d" /><stop offset=".12" stop-color="#eaeae9" />
      <stop offset=".29" stop-color="#6d7071" /><stop offset=".395" stop-color="#fff" />
      <stop offset=".455" stop-color="#b1b2b2" /><stop offset=".51" stop-color="#616468" />
      <stop offset=".56" stop-color="#6d7074" /><stop offset=".735" stop-color="#c2c3c4" />
      <stop offset=".84" stop-color="#989a9c" /><stop offset=".97" stop-color="#414448" /><stop
        offset="1"
        stop-color="#101218"
      />
    </linearGradient>
    <linearGradient id="anm-paint-graphite" x1="0" x2="0" y1="0" y2="1">
      <stop stop-color="#2c3034" /><stop offset=".12" stop-color="#787e83" />
      <stop offset=".29" stop-color="#171a1d" /><stop offset=".395" stop-color="#818993" />
      <stop offset=".455" stop-color="#393e42" /><stop offset=".51" stop-color="#181c20" />
      <stop offset=".56" stop-color="#202328" /><stop offset=".735" stop-color="#494e55" />
      <stop offset=".84" stop-color="#373b41" /><stop offset=".97" stop-color="#111316" /><stop
        offset="1"
        stop-color="#09090b"
      />
    </linearGradient>
    <linearGradient id="anm-glass" x1="0" y1=".88" x2=".28" y2=".02">
      <stop stop-color="#0b0c0e" /><stop offset=".48" stop-color="#25292c" />
      <stop offset=".62" stop-color="#383d42" /><stop offset="1" stop-color="#686d70" />
    </linearGradient>
    <linearGradient id="anm-clearcoat" x1=".03" y1=".55" x2=".98" y2=".46">
      <stop stop-color="#050506" stop-opacity=".5" /><stop
        offset=".09"
        stop-color="#fff"
        stop-opacity=".05"
      />
      <stop offset=".19" stop-color="#fff" stop-opacity=".21" /><stop
        offset=".28"
        stop-color="#1b1515"
        stop-opacity=".24"
      />
      <stop offset=".43" stop-color="#111" stop-opacity=".03" /><stop
        offset=".71"
        stop-color="#fff"
        stop-opacity=".045"
      />
      <stop offset=".87" stop-color="#fff" stop-opacity=".27" /><stop
        offset="1"
        stop-color="#101114"
        stop-opacity=".6"
      />
    </linearGradient>
    <linearGradient id="anm-sheen" x1="0" y1="0" x2=".84" y2=".25">
      <stop stop-color="#fff" stop-opacity=".42" /><stop
        offset=".7"
        stop-color="#fff"
        stop-opacity=".04"
      /><stop offset="1" stop-color="#fff" stop-opacity=".28" />
    </linearGradient>
    <radialGradient id="anm-ground">
      <stop stop-color="#090805" stop-opacity=".72" />
      <stop offset=".56" stop-color="#171615" stop-opacity=".44" />
      <stop offset="1" stop-color="#0c0d0e" stop-opacity="0" />
    </radialGradient>
    <linearGradient id="anm-edge" x2="0" y2="1">
      <stop stop-color="#202123" /><stop offset=".28" stop-color="#f9fafb" /><stop
        offset=".72"
        stop-color="#999b9b"
      /><stop offset="1" stop-color="#151515" />
    </linearGradient>
    <path
      id="anm-body"
      d={view.shell +
        ' C922 204 1018 215 1092 238 Q1137 256 1141 270 L1136 289 1144 312 1140 345 1145 368 Q1114 382 1045 382 L1040 335 Q1036 238 942 234 Q848 236 842 334 L838 383 366 383 362 335 Q358 235 258 234 Q163 236 156 335 L151 373 93 358 72 345 54 300 55 274 69 263Z'}
    />
    <clipPath id="anm-body-mask"><use href="#anm-body" /></clipPath>
    <path id="anm-window" d={view.glass} />
    <clipPath id="anm-glass-mask"><use href="#anm-window" /></clipPath>
    <path id="anm-handle" d="M0 0Q15 -4 39 -1L36 5 1 4Z" />
    <g id="anm-roller"><AlloyWheel /></g>
    <g id="anm-finish">
      <use
        href="#anm-body"
        fill="var(--finish)"
        stroke="#151719"
        stroke-width="2.1"
        stroke-linejoin="round"
      />
      <g clip-path="url(#anm-body-mask)">
        <use href="#anm-body" fill="url(#anm-clearcoat)" />
        <path
          d="M57 212 Q157 189 331 201 L841 212 1045 224 Q677 212 415 221 C258 213 175 213 50 240Z"
          fill="url(#anm-sheen)"
        />
        <path
          d="M117 192 C382 208 648 191 918 211 L1066 225 922 208 Q663 190 298 189Z"
          fill="#17181a"
          opacity=".3"
        />
        <path
          d="M379 298 C429 343 585 321 819 310 L814 349 401 363Z"
          fill="#080a0b"
          opacity=".14"
        />
        <path d="M365 361 Q589 352 833 320 L808 350Z" fill="url(#anm-sheen)" opacity=".8" />
        <path d="M314 361 Q628 360 857 328 L847 366 352 378Z" fill="#110913" opacity=".47" />
        <path d="M305 375 L862 358 843 392 353 392Z" fill="#080a0b" />
        <path d="M377 374 817 361 836 358 811 366 395 378Z" fill="url(#anm-edge)" opacity=".83" />
        <path d="M61 253 Q141 236 171 271 L152 343 63 334Z" opacity=".1" />
        <path d="M68 284 127 295 114 313 65 306 36 283Z" fill="#101315" />
        <path d="M69 287 123 295 73 296Z" fill="#ff3743" />
        <path d="M58 324 142 349 162 327 152 387 79 369Z" fill="#141617" />
        <path
          d="M64 335 128 350 108 358 70 347Z"
          fill="#030406"
          stroke="url(#anm-edge)"
          stroke-width="3"
        />
        <path
          d="M775 207 Q953 214 1052 233 L1098 246 C983 220 938 228 812 245Z"
          fill="#0b0a0c"
          opacity=".34"
        />
        <path
          d="M967 225 Q1040 230 1115 243 L1149 257 1149 278 Q1120 265 1094 268Z"
          fill="url(#anm-sheen)"
        />
        <path
          d="M1065 297 Q1098 288 1140 289 L1150 367 1024 392 1024 357 1082 355 1117 342 1096 307Z"
          opacity=".48"
        />
        <path d="M1080 311 Q1118 305 1143 311 L1137 341 1085 346Z" fill="#0c0e11" />
        <path
          d="M1082 317 1112 317M1085 325 1118 324M1088 333 1120 331"
          stroke="#313234"
          stroke-width="1.7"
        />
        <path d="M1120 307 1137 318 1131 342 1120 346Z" fill="#080808" />
        <path d="M1142 353 L1095 369 1037 368 1030 397 1159 383Z" fill="#050607" />
        <path
          d="M1037 373 Q1100 375 1148 356"
          stroke="url(#anm-edge)"
          fill="none"
          stroke-width="3"
        />
        <path
          d="M148 364 A113 114 0 1 1 364 367 M841 360 A107 111 0 1 1 1044 358"
          fill="none"
          stroke={suv ? '#161819' : '#090b0d'}
          stroke-width={suv ? 27 : 13}
          opacity={suv ? 1 : 0.19}
        />
        <path
          d="M121 298 Q184 176 351 248 L375 273 Q311 194 147 240Z"
          fill="url(#anm-sheen)"
          opacity=".83"
        />
        <path
          d="M835 275 Q920 165 1035 251 L1057 304 Q1007 215 902 236Z"
          fill="url(#anm-sheen)"
          opacity=".72"
        />
      </g>
    </g>
  </defs>
  <ellipse
    cx="600"
    cy={compact ? 418 : 425}
    rx={585 * stretch}
    ry="45"
    fill="url(#anm-ground)"
    opacity=".55"
  />
  <ellipse
    cx="600"
    cy={compact ? 418 : 425}
    rx={550 * stretch}
    ry="14"
    fill="url(#anm-ground)"
    opacity=".85"
  />
  <g transform={profile} fill="none" stroke-linecap="round" stroke-linejoin="round">
    <path
      d="M88 310 Q135 196 264 201 L931 202 Q1060 208 1098 333 L1059 377 989 374 838 383 815 384 371 384 337 370 119 365Z"
      fill="#141517"
    />
    <use href="#anm-finish" style:--finish={'url(#anm-paint-' + view.finish + ')'} />
    {#if split !== undefined}
      <clipPath id="anm-exchange"
        ><rect x="-5" y="0" width={57 + split * 1095} height="446" /></clipPath
      >
      <use
        href="#anm-finish"
        style:--finish="url(#anm-paint-graphite)"
        clip-path="url(#anm-exchange)"
      />
    {/if}
    <path d={view.rail} stroke="white" opacity=".65" stroke-width="1.25" />
    <path d={view.shell} stroke="#141619" stroke-width="2.5" />
    {#if model === 'carrinha' || suv}
      <path
        d={suv
          ? 'M212 51Q424 24 548 41L581 55 536 49Q398 31 228 57Z'
          : 'M203 74Q392 46 556 70L587 81 544 77Q440 59 210 81Z'}
        fill="url(#anm-edge)"
        stroke="#25272b"
      />
    {/if}
    <use href="#anm-window" fill="url(#anm-glass)" stroke="#101214" stroke-width="9" />
    <g clip-path="url(#anm-glass-mask)">
      <path d="M111 177Q290 157 451 166L839 189 828 217H96Z" fill="#0b0c0f" />
      <path
        d="M377 213 355 160 341 152 348 138 371 135 383 166 410 200ZM547 205 536 170 521 155 Q508 139 514 127 L554 124 568 171 579 181 596 209Z"
        fill="#101214"
      />
      <ellipse
        cx="733"
        cy="188"
        rx="12"
        ry="33"
        stroke="#0f1115"
        stroke-width="6"
        transform="rotate(22 733 188)"
      />
      <path d="M126 94Q384 33 692 74L719 131Q420 94 93 178Z" fill="#ccdaea" opacity=".13" />
      <path d="M573 42 341 196 533 203 682 90Z" fill="url(#anm-sheen)" opacity=".27" />
      <path d={view.pillar} fill="#111215" />
      <path d="M505 82 524 77 512 204 478 200Z" fill="#080a0c" />
      <path d="M505 82 482 201M497 201 518 73" stroke="#737475" opacity=".58" />
      <path d="M703 147 779 172 876 246 796 216Z" fill="#121416" />
    </g>
    <use href="#anm-window" stroke="url(#anm-edge)" stroke-width="2.7" />
    <path d="M223 195Q462 200 803 210M744 162 822 202" stroke="#101012" stroke-width="2.8" />
    <g stroke="#0d0e11" stroke-width="1.8" opacity=".78">
      <path d={view.rear} />
      <path
        d="M491 199 C494 221 485 296 490 350 L500 365 M762 211 C771 235 764 289 770 350 L763 360"
      />
      <path d="M375 364 760 358 M753 209 902 214 Q999 217 1061 240M66 265 133 267 154 288" />
      <path d="M358 243Q616 222 800 223" opacity=".46" />
    </g>
    <path d="M351 231Q509 217 746 221 L845 219" stroke="#fff" opacity=".73" stroke-width="1.3" />
    <path
      d="M743 209 723 196Q718 173 755 175L772 181 775 197 767 201 754 201 759 212Z"
      stroke="#111316"
      fill="#131619"
      stroke-width="2.1"
    />
    <path d="M725 189Q733 172 764 181L772 189Z" fill="url(#anm-edge)" />
    <path d="M733 192 771 191" stroke="#f1f3f5" stroke-width="1.5" />
    <path d="M786 265 829 269 815 278 808 326 797 277Z" fill="#121315" opacity=".63" />
    <path d="M788 264 827 267" stroke="#c6c7ca" stroke-width="2.3" />
    {#each [343, 544] as x}
      <g transform={'translate(' + x + ' 225)'}>
        <ellipse cx="17" cy="2" rx="22" ry="5" fill="#0a0a0a" opacity=".55" />
        <use href="#anm-handle" fill="url(#anm-edge)" stroke="#202225" stroke-width="1.2" />
      </g>
    {/each}
    <path
      d="M74 210 196 212 172 228Q152 238 76 236Z"
      stroke="#3b0a0e"
      stroke-width="3.1"
      fill="#6c0a10"
    />
    <path d="M78 215 186 216 163 226 92 226" stroke="#ff2533" stroke-width="5" />
    <path d="M79 214 179 215" stroke="#ffeeed" stroke-width="1.9" />
    <path
      d="M1041 242Q1115 248 1137 263 L1129 279 1077 266Z"
      fill="#0d1013"
      stroke="#111318"
      stroke-width="3"
    />
    <path d="M1050 247 1128 263 1122 270 1097 264" stroke="#ebf2fa" stroke-width="3" />
    <path
      d="M1078 253 1098 257 1090 263 1082 261Z M1110 258 1124 263 1113 269 1105 266Z"
      fill="url(#anm-edge)"
    />
    <path d="M109 250 Q196 212 290 222 M865 250Q941 199 1024 251" stroke="#fff" opacity=".45" />
  </g>
  {#each [258, 942] as axle}
    {@const center = position + axle * stretch}
    <ellipse
      cx={center}
      cy={compact ? 427 : suv ? 438 : 435}
      rx="130"
      ry="10"
      fill="url(#anm-ground)"
    />
    <g
      transform={'translate(' +
        center +
        ' 335) scale(' +
        (compact ? 0.835 : suv ? 0.94 : 0.908) +
        ')'}
    >
      <use href="#anm-roller" x="-112" y="-112" />
    </g>
  {/each}
</svg>

<style>
  .profile {
    display: block;
    width: 100%;
    overflow: visible;
  }
</style>
