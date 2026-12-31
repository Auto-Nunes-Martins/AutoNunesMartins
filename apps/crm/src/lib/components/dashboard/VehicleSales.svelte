<script lang="ts">
  import { tick } from 'svelte';
  import { ArrowUpRight, CarFront, ChevronLeft, ChevronRight, RotateCw } from 'lucide-svelte';
  import { sessionFetch } from '$lib/auth/session';
  import { crmPath } from '$lib/paths';
  import { photoFallback } from '$lib/photos/vehicleImage';
  import type { SaleMovements } from './movement';
  import { chartMoney,bucketQuery,type Performance, type Metric } from './performance';
  import SelectionRail from './SelectionRail.svelte';
  import Amount from '../sale/SaleSummaryAmount.svelte';

  let {point,metric,open}:{point:Performance['series'][number];metric:Metric;open:boolean}=$props();
  const options=[['saleDate','Recentes'],['salePrice','Maior preço'],['realProfit','Maior lucro']] as const;
  type Order=(typeof options)[number][0];
  const suggested=$derived(metric==='profit'||metric==='result'?'realProfit':metric==='revenue'?'salePrice':'saleDate');
  let chosen=$state<{metric:Metric;sort:Order}>();
  const sort=$derived(chosen?.metric===metric?chosen.sort:suggested);
  const scope=$derived(point.key+'-'+sort);
  let page=$state<{scope:string;index:number}>();
  const number=$derived(page?.scope===scope?page.index:1);
  const request=$derived(new URLSearchParams({data:point.key,pagina:String(number),ordem:sort}).toString());
  let response=$state<{key:string;data:SaleMovements}>();
  let failed=$state('');
  let refresh=$state(0);
  let selected=$state('');
  let list=$state<HTMLDivElement>();
  const pageData=$derived(response?.key===request?response.data:null);
  // Page controls stay mounted while the selected page is loading.
  const pages=$derived(pageData?.totalPages??Math.ceil(point.count/6));
  const active=$derived(pageData?.items.find(s=>s.id===selected)??pageData?.items[0]);
  const waiting=$derived(!pageData && failed!==request);
  const currency=(n:string)=>chartMoney(Number(n));
  const pct=new Intl.NumberFormat('pt-PT',{maximumFractionDigits:1,minimumFractionDigits:1});
  const dayFormat=new Intl.DateTimeFormat('pt-PT',{day:'numeric',month:'short',timeZone:'UTC'});
  const label=(key:string)=>dayFormat.format(new Date(key+'T12:00:00Z'));

  $effect(()=>{
    if(!open || !point.count)return;
    const key=request;
    refresh;
    const controller=new AbortController();
    const {signal}=controller;
    // Do not start a financial request for every month crossed while scrubbing.
    const task=setTimeout(async()=>{
      try{
        const res=await sessionFetch(crmPath('/dashboard/movimentos?'+key),{signal,cache:'no-store'});
        const data=res.ok?await res.json():null;
        if(!Array.isArray(data?.items))throw new Error('movimentos');
        if(signal.aborted)return;
        response={key,data};
        if(data.totalPages>0 && number>data.totalPages)page={scope,index:1};
      }catch{if(!signal.aborted){response=undefined;failed=key;}}
    },155);
    failed='';
    return ()=>{clearTimeout(task);controller.abort();};
  });
  async function highlight(i:number,focus=false){
    const row=pageData?.items[i];
    if(!row)return;
    selected=row.id;
    await tick();
    const target=list?.children[i] as HTMLButtonElement|undefined;
    if(!list||!target)return;
    if(focus)target.focus({preventScroll:true});
    const left=target.offsetLeft,width=target.offsetWidth;
    list.scrollTo({
      left:left<list.scrollLeft?left:Math.max(list.scrollLeft,left+width-list.clientWidth),
      behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'
    });
  }
  function traverse(e:KeyboardEvent,i:number){
    if(e.ctrlKey||e.altKey||e.metaKey||!pageData)return;
    const last=pageData.items.length-1;
    const to=({ArrowLeft:i-1,ArrowRight:i+1,Home:0,End:last} as Record<string,number>)[e.key];
    if(to===undefined)return;
    e.preventDefault();
    void highlight(Math.max(0,Math.min(last,to)),true);
  }
  function change(index:number){
    if(index<1 || index>pages)return;
    page={scope,index};
    selected='';
  }
</script>

<div class="transactions">
  <header>
    <div role="group" aria-label="Ordenar vendas" class="sort">
      <SelectionRail value={sort}/>
      {#each options as [key,title]}
        <button type="button" aria-pressed={key===sort} onclick={()=>chosen={metric,sort:key}}>{title}</button>
      {/each}
    </div>
    {#if pages>1}
      <div class="turn">
        <button type="button" aria-disabled={number<=1} aria-label="Vendas anteriores" onclick={()=>change(number-1)}><ChevronLeft size={17}/></button>
        <span>{number} / {pages}</span>
        <button type="button" aria-disabled={number>=pages} aria-label="Vendas seguintes" onclick={()=>change(number+1)}><ChevronRight size={17}/></button>
      </div>
    {/if}
    <a class="out" href={crmPath('/vendas'+bucketQuery(point.key))}>Lista de vendas <ArrowUpRight size={15}/></a>
  </header>
  <div class="results" aria-busy={waiting}>
    {#if pageData && active}
      {#if pageData.total!==point.count}<p role="status">A lista foi atualizada entretanto. O gráfico ainda mostra {point.count} {point.count===1?'venda':'vendas'}.</p>{/if}
      <div class="cars" role="group" aria-label={'Viaturas vendidas · '+point.title} bind:this={list}>
        {#each pageData.items as sale,i (sale.id)}
          {@const v=sale.car}
          <button type="button" aria-pressed={active.id===sale.id} tabindex={active.id===sale.id?0:-1}
            onclick={()=>highlight(i)} onkeydown={e=>traverse(e,i)} style:--n={i}>
            <span class="frame">
              <CarFront size={27} strokeWidth={1.3} aria-hidden="true"/>
              {#if v.thumbnail}
                <img src={v.thumbnail} alt="" decoding="async" loading="lazy"
                  use:photoFallback={v.original} onerror={e=>e.currentTarget.classList.add('sale-photo-unavailable')}
                  onload={e=>e.currentTarget.classList.remove('sale-photo-unavailable')}/>
              {/if}
              <time datetime={sale.day}>{label(sale.day)}</time>
            </span>
            <b title={v.brand+' '+v.model}>{v.brand} {v.model}</b>
            <span class="sub">{sort==='realProfit'?'Lucro · ':''}{currency(sort==='realProfit'?sale.profit:sale.price)}</span>
          </button>
        {/each}
      </div>
      <div class="reading" aria-live="polite" aria-atomic="true">
        <a href={crmPath('/vendas/'+active.id)}>
          <span>{#key active.id}<b>{active.car.brand} <em>{active.car.model}</em></b>{/key}Ver venda</span><ArrowUpRight size={18} aria-hidden="true"/>
        </a>
        <dl>
          {#each [['Venda',active.price],['Aquisição',active.purchase],['Despesas',active.costs],['IVA',active.tax],['Comissão',active.commission],['Lucro',active.profit]] as [title,raw]}
            <div><dt>{title}</dt><dd class:loss={title==='Lucro'&&Number(raw)<0}><Amount value={currency(raw!)} subtle/></dd></div>
          {/each}
          <div><dt>Margem</dt><dd><Amount value={Number(active.price)>0?pct.format(active.margin)+'%':'—'} subtle/></dd></div>
        </dl>
      </div>
    {:else if failed===request}
      <div class="status" role="alert">Não foi possível consultar estas vendas.
        <button type="button" onclick={()=>refresh++}><RotateCw size={15} aria-hidden="true"/> Tentar novamente</button>
      </div>
    {:else if waiting}
      <div class="loading" role="status"><span class="sr-only">A consultar vendas…</span>{#each Array(Math.min(point.count,6)) as _}<i></i>{/each}</div>
    {:else}
      <div class="status" role="status">Sem vendas ativas nesta data.</div>
    {/if}
  </div>
</div>

<style>
  .transactions{container:movement / inline-size;padding-block:4px 8px;min-width:0;}
  header,.turn,.sort,button,a,.status {display:flex;align-items:center;}
  header{gap:16px;flex-wrap:wrap;justify-content:space-between;margin-bottom:16px;}
  .sort{position:relative;gap:20px;margin-right:auto;}
  button,a,.turn,.status,p{color:var(--color-text-muted);font:500 13px/1.35 var(--font-sans);}
  a,button{gap:6px;min-height:40px;}
  button{border:0;box-shadow:none;background:none;border-radius:0;padding:0;}
  button[aria-pressed=true], button:not([aria-disabled=true]):is(:hover,:focus-visible),a:is(:hover,:focus-visible){color:var(--color-text);}
  .turn{gap:5px;font-variant-numeric:tabular-nums;font-size:12px;}
  .turn button {width:38px;justify-content:center;}
  .turn button[aria-disabled=true]{opacity:.33;cursor:default;}
  .turn button[aria-disabled=false]:hover,.status button{background:var(--color-interaction-hover);}
  .out{padding-inline:6px;}
  .cars,.loading{position:relative;display:grid;grid-auto-flow:column;grid-auto-columns:minmax(max(144px,calc((100% - 60px)/6)),1fr);gap:12px;scroll-snap-type:x proximity;overflow:auto;overscroll-behavior-x:contain;scrollbar-width:thin;padding:2px 2px 4px;}
  .cars button{min-width:0;display:grid;grid-template-columns:minmax(0,1fr);gap:6px;text-align:left;align-content:start;padding-bottom:12px;scroll-snap-align:start;position:relative;}
  .cars button::after{content:'';position:absolute;inset:auto 0 0;background:var(--color-red-soft);height:2px;scale:0 1;transform-origin:left;}
  .cars [aria-pressed=true]::after{scale:1;}
  .cars button:focus-visible {outline:1px solid currentColor;outline-offset:1px;}
  .frame,.loading i{position:relative;display:grid;place-items:center;overflow:clip;height:clamp(100px,10.5cqi,186px);background:var(--color-bg-2);color:var(--color-text-muted);}
  img{position:absolute;width:100%;height:100%;object-fit:cover;inset:0;filter:saturate(.6);opacity:.84;}
  img:global(.sale-photo-unavailable){visibility:hidden;}
  time {position:absolute;left:8px;bottom:8px;font-size:12px;background:#0b0b0ec9;color:#fff;padding:3px 6px;}
  b{font-weight:620;letter-spacing:-.02em;color:var(--color-text);}
  .cars b,.sub{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:100%;}
  .cars b{font-size:clamp(14px,1.3cqi,18px);padding-top:4px;}
  .cars button:is(:hover,:focus-visible,[aria-pressed=true]) img {opacity:1;filter:saturate(1);}
  .cars:has(button:only-child){grid-auto-columns:min(100%,290px);}
  .cars:has(button:nth-child(2):last-child){grid-auto-columns:min(max(144px,calc((100% - 12px)/2)),340px);}
  .reading {display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,6.8fr);gap:20px;align-items:center;padding-top:16px;}
  .reading a{justify-content:space-between;overflow-wrap:anywhere;line-height:1.55;}
  .reading b{display:block;font-size:16px;}
  .reading a :global(svg){flex:none;}
  em{color:var(--color-red-soft);font-style:normal;}
  dl {display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:16px;font-variant-numeric:tabular-nums;}
  dt {font-size:13px;color:var(--color-text-muted);}
  dd {font:570 clamp(14px,1.35cqi,20px)/1.4 var(--font-sans);letter-spacing:-.018em;overflow-wrap:anywhere;}
  dl div:nth-last-child(-n+2) dd{font-weight:720;}
  dd.loss{color:var(--color-danger);}
  .status{min-height:120px;gap:15px;justify-content:center;flex-wrap:wrap;}
  .status button{padding-inline:14px;color:var(--color-text);}
  .loading{padding-bottom:72px;}
  .loading i {opacity:.55;}
  /* Fold a single car and its breakdown onto the same line. */
  @container movement (width >= 790px){
    .results:has(.cars button:only-child){display:grid;grid-template-columns:minmax(0,1fr) minmax(0,3fr);gap:clamp(24px,3cqi,80px);}
    .results:has(.cars button:only-child) .reading{padding-top:0;align-content:center;grid-template-columns:1fr;}
    .results:has(.cars button:only-child) dl{grid-template-columns:repeat(4,minmax(0,1fr));}
    .results:has(.cars button:only-child) p{grid-column:1/-1;}
  }
  @container movement (width < 1080px){
    .reading{grid-template-columns:1fr;gap:12px;}
    .reading a span{display:flex;align-items:baseline;gap:12px;flex-wrap:wrap;}
    dl{grid-template-columns:repeat(4,minmax(0,1fr));}
  }
  @container movement (width < 590px) {
    .cars,.loading{grid-auto-columns:minmax(155px,45%);}
    .cars:has(button:only-child){grid-auto-columns:min(100%,220px);}
    .sort{width:100%;gap:12px;justify-content:space-between;}
    header{gap:6px;margin-bottom:8px;}
    header .out{margin-left:auto;}
    .sort button{font-size:12px;white-space:nowrap;}
    dl{grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;}
    .reading a span{display:block;}
  }
  @media (prefers-reduced-motion:no-preference) {
    button,a,img,.cars button::after{transition:scale .38s var(--ease-brand),color .25s,opacity .36s,filter .4s,background-color .28s;}
    .cars button,.reading b,.reading dl{animation:land .49s var(--ease-brand) both;}
    .cars button{animation-delay:calc(35ms * var(--n));}
    .loading i{animation:breathe 1.15s ease-in-out infinite alternate;}
    @keyframes land{from{opacity:0;translate:0 8px;}}
    @keyframes breathe{to{opacity:.98;}}
  }
</style>
