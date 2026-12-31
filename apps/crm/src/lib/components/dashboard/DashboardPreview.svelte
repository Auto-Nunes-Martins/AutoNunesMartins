<script lang="ts">
  import type { LayoutId } from './layouts';
  let {layout}: {layout:LayoutId}=$props();
</script>

<svg viewBox="0 0 74 46" width="74" height="46" aria-hidden="true" data-preview={layout}>
  {#snippet car(x:number,y:number,scale:number)}
    <g transform={'translate('+x+' '+y+') scale('+scale+')'} fill="currentColor">
      <path d="M1 12 3 8 9 7 15 3 Q18 1.5 26 2 L32 3 40 7 48 9 50 12 49 15H2Z"/>
      <path d="m12 7 5-3 6-.6 1 4Zm14-3.6L31 4l6 3.6H27Z" fill="#141619"/>
      {#each [11,40] as cx}<circle {cx} cy="14" r="4.3" fill="#141619"/><circle {cx} cy="14" r="2" fill="#777d82"/>{/each}
    </g>
  {/snippet}
  <rect width="74" height="46" rx="3" fill="var(--paper)"/>
  {#if layout==='agenda'}
    <circle cx="7" cy="6" r="3.3" fill="none" stroke="#e4e6ea"/><path d="M7 3v3l2 1" stroke="#ff374a" fill="none"/>
    <path d="M14 6h13" stroke="white" stroke-width="2"/>
    <path d="M28 6h9M4 20h4" stroke="#ff374a" stroke-width="2"/>
    {#each Array(7) as _,i}
      <rect x={4+i*4.6} y="14" width="3" height="4" fill={i?'#86868e':'#ff2a3a'}/>
    {/each}
    {#each Array(3) as _,i}
      <circle cx="6" cy={26+i*7} r="1" fill="#c7c7c9"/>
      <path d={'M10 '+(26+i*7)+'h22'} stroke="#86868e"/>
    {/each}
    <path d="M43 13h23 M40 15h29" stroke="#65666c"/>
    <rect x="38" y="17" width="33" height="17" fill="#393a40"/>
    {@render car(40,20,.56)}
    <path d="M39 38h9" stroke="#eee" stroke-width="2"/><path d="M49 38h15" stroke="#ff3640" stroke-width="2"/>
  {:else}
    <rect x="4" y="4" width="18" height="2" fill="currentColor"/>
    <path d="M55 5h8m3 0h4" stroke="currentColor" opacity=".6"/>
    {#if layout==='original'}
      <rect x="4" y="10" width="66" height="19" fill="#2a2a31"/>
      <path d="M8 16h8" stroke="#eee" stroke-width="2"/><path d="M8 20h15" stroke="#ff394b" stroke-width="3"/>
      {@render car(34,14,.62)}
      {#each Array(4) as _,i}<rect x={4+i*17} y="32" width="14" height="4" fill="#656568"/>{/each}
      <path d="M4 40h40m3 0h23" stroke="#35363c" stroke-width="3"/>
    {:else if layout==='panorama'}
      <path d="M30 10H74V37H12Z" fill="#29282d"/>
      <path d="M0 37Q16 37 34 27L57 23" stroke="#fd3443" fill="none"/>
      <path d="M7 15h13l-1 4H6Z" fill="#fff"/><path d="M5 21h24l-1 5H4Z" fill="#fa2438"/>
      {@render car(34,14,.76)}
      <path d="M0 42h24m2 0h22m2 0h24" stroke="#494648" stroke-width="4"/><path d="M0 44h24" stroke="#ff303f"/>
    {:else if layout==='cockpit'}
      <path d="M3 10H38V31H3ZM39 10H71V31H39Z" fill="#262629"/>
      {@render car(5,14,.60)}
      <path d="M5 27h9M60 16h7m-7 4h7m-7 4h7" stroke="#bbb"/>
      <path d="M15 27h12" stroke="#ff394b" stroke-width="2"/>
      <path d="M46 26a7 7 0 1 1 8 0" fill="none" stroke="#eee" stroke-width="2.6"/>
      <path d="M56 21a7 7 0 0 1-2 5" fill="none" stroke="#ff394b" stroke-width="3"/>
      {#each Array(3) as _,i}
        <path d={'M'+(4+i*23)+' 35h8'} stroke="#a8a8ac" stroke-width="2"/>
        <path d={'M'+(13+i*23)+' 36l3 -2 4 1 3-2'} stroke="#ff394b" fill="none"/>
      {/each}
      <path d="M3 41h68" stroke="#49494a" stroke-width="3"/><path d="M3 42h16" stroke="#ff394b"/>
    {:else if layout==='galeria'}
      <path d="M3 10h39V34H3ZM44 10h13v24H44ZM59 10h12v24H59Z" fill="#52545a"/>
      {@render car(4,16,.72)}
      <path d="M44 21l8 -3h5v9H44ZM59 19h8l4 4v4H59Z" fill="#1b1b20"/>
      <path d="M4 39h8" stroke="currentColor" stroke-width="3"/><path d="M13 39h14m32 0h12" stroke="#ff394b" stroke-width="3"/>
    {:else}
      <path d="M4 16h21" stroke="#f9f8f6" stroke-width="5"/>
      <path d="M41 8h30v14H41z" fill="#36363a"/>{@render car(42,10,.54)}
      {#each Array(6) as _,i}
        <path d="M2 32Q8 31 12 27T22 27T35 25T46 27T58 30T72 24" fill="none"
          stroke={i?'#ff394b':'#ff9e92'} opacity={1-i*.15} transform={'translate(0 '+i*1.6+')'}/>
      {/each}
    {/if}
  {/if}
</svg>

<style>
svg{--paper:#0e0e10;display:block;color:#e3e1dc;border-radius:4px;box-shadow:0 0 0 1px #8884;width:100%;height:auto;}



</style>
