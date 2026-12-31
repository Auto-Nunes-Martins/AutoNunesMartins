<script lang="ts">
  import {onMount} from 'svelte';
  const face = new Intl.DateTimeFormat('pt-PT',{timeZone:'Europe/Lisbon',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
  let now = $state(new Date());
  const hands=$derived(face.format(now).split(':').map(Number));
  const minutes=$derived((hands[1]??0)+(hands[2]??0)/60);
  onMount(()=>{
    let timer:number|undefined;
    function sync(){
      window.clearTimeout(timer);
      if(document.hidden)return;
      now=new Date();
      timer=window.setTimeout(sync,1000-now.getMilliseconds());
    }
    sync();
    document.addEventListener('visibilitychange',sync);
    return ()=>{window.clearTimeout(timer);document.removeEventListener('visibilitychange',sync)};
  });
</script>
<svg viewBox="-50 -50 100 100" aria-hidden="true">
  <circle r="48" stroke="currentColor" fill="var(--color-bg-1)" stroke-width="1.45" />
  {#each Array(60) as _,i}
    <path d={i%5?'M0 -43v3':'M0 -44v8'} transform={'rotate('+i*6+')'} stroke="currentColor" opacity={i%5?.4:1} stroke-width={i%5?1:2.5}/>
  {/each}
  <g stroke="currentColor" stroke-linecap="round">
    <path d="M0 5V-21" stroke-width="5.25" transform={'rotate('+(((hands[0]??0)%12+minutes/60)*30)+')'}/>
    <path d="M0 6V-32" stroke-width="3.25" transform={'rotate('+minutes*6+')'}/>
  </g>
  <g class="second" color="var(--color-red-soft)">
    <path d="M0 11V-38" transform={'rotate('+(hands[2]??0)*6+')'} stroke="currentColor" stroke-width="1.75" />
    <circle r="3" fill="currentColor"/>
  </g>
</svg>

<style>
svg{width:clamp(54px,5.4cqi,88px);flex:none;filter:drop-shadow(0 3px 1px #462b0d0f);}
@media (prefers-reduced-motion:reduce){.second{display:none;}}
@container dashboard (width < 700px){svg{width:45px}}
@container dashboard (width < 460px){svg{display:none}}
</style>
