<script lang="ts">
  import type { Snippet } from 'svelte';
  // Keep the actual content in flow. The outside edge follows its measured height
  // even when a font loads, a list comes back from the API, or the user reverses.
  let { children, open=true, id, clip=false }:{ children:Snippet;open?:boolean;id?:string;clip?:boolean }=$props();
  let measured=$state<number>();
  let moving=$state(false);
  let previous:number|undefined;
  const height=$derived(!open?0:measured);
  $effect(()=>{
    const next=height;
    if(next===undefined)return;
    const animate=previous!==undefined && previous!==next && !matchMedia('(prefers-reduced-motion: reduce)').matches;
    previous=next;
    moving=animate;
    if(animate){
      const fallback=setTimeout(()=>moving=false,510);
      return ()=>clearTimeout(fallback);
    }
  });
</script>
<div class="aperture" {id} class:closed={!open} class:clipping={clip||moving} inert={!open}
  style:height={height===undefined?undefined:height+'px'}
  ontransitionend={e=>{if(e.target===e.currentTarget&&e.propertyName==='height')moving=false}}>
  <div class="content" bind:offsetHeight={measured}>{@render children()}</div>
</div>
<style>
  .aperture {min-width:0;overflow-anchor:none;}
  .content {display:flow-root;min-width:0;}
  .clipping, .closed {overflow:clip;}
  .closed {opacity:0;visibility:hidden;pointer-events:none;}
  @media (prefers-reduced-motion:no-preference) {
    .aperture {transition:height .47s cubic-bezier(.2,.8,.18,1), opacity .36s .04s, visibility 0s;}
    .closed {transition:height .42s cubic-bezier(.25,.68,.26,1),opacity .21s,visibility 0s .42s;}
    .content {transition:translate .46s var(--ease-brand);}
    .closed .content {translate:0 -8px;}
  }
</style>
