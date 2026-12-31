<script lang="ts">
  import { tick } from 'svelte';
  import { ArrowUpRight, ArrowDown, ChevronDown } from 'lucide-svelte';
  import { crmPath } from '$lib/paths';
  import { formatInt,formatEUR } from '$lib/utils/format';
  import { bucketQuery, chartMoney, type Performance } from './performance';
  let {report,selected,onPick}:{report:Performance;selected:string;onPick:(key:string)=>void}=$props();
  const titles=['Data','Vendas','Faturação','Lucro','Despesas','Resultado'] as const;
  const keys=['key','count','revenue','profit','expenses','result'] as const;
  let sort=$state(0);
  let desc=$state(true);
  let body: HTMLDivElement;
  const id=$props.id();
  let hideBlank=$state(false);
  const pts=$derived.by(()=>{
    const key=keys[sort]!;
    return report.series.filter(p=>!hideBlank||p.count||p.expenses||p.profit||p.revenue)
      .sort((a,b)=>a[key]===b[key]?b.key.localeCompare(a.key):(a[key]<b[key]?-1:1)*(desc?-1:1));
  });
  const absolute=$derived(Math.max(.01,...report.series.map(row=>Math.abs(row.result))));
  const pct=new Intl.NumberFormat('pt-PT',{maximumFractionDigits:1,minimumFractionDigits:1});
  async function order(index:number){
    const bounds=new Map(Array.from(body.children).map(c=>[c,c.getBoundingClientRect().top]));
    desc=sort===index?!desc:true;
    sort=index;
    await tick();
    if(!body?.isConnected)return;
    const scrolled=body.scrollTop;
    body.scrollTop=0;
    if(scrolled>0||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    for(const child of body.children){
      const offset=(bounds.get(child)??0)-child.getBoundingClientRect().top;
      for(const effect of child.getAnimations())if(effect.id==='reorder')effect.cancel();
      if(offset)child.animate([{translate:'0 '+offset+'px'},{translate:'0 0'}],{id:'reorder',duration:440,easing:'cubic-bezier(.22,.75,.22,1)'});
    }
  }
  async function pick(key:string,trigger:HTMLButtonElement){
    onPick(selected===key?'':key);
    await tick();
    if(selected!==key||!trigger.isConnected)return;
    const box=trigger.getBoundingClientRect();
    const sheet=body.getBoundingClientRect();
    const area=trigger.nextElementSibling?.firstElementChild;
    const adjust=box.bottom+(area?.scrollHeight??0)-sheet.bottom;
    if(adjust>0)body.scrollBy({top:Math.min(adjust,box.top-sheet.top),behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth'});
  }
</script>

<section class="ledger" aria-label="Diário de vendas e despesas">
  <div class="columns headings">
    {#each titles as label,i}
      <button onclick={()=>order(i)} class:by={sort===i} class:ascending={!desc} aria-label={'Ordenar por '+label+(sort===i?(desc?', decrescente':', crescente'):'')}>
        {label}<ArrowDown size={13} aria-hidden="true"/>
      </button>
    {/each}
  </div>
  <div class="rows" bind:this={body}>
    {#each pts as row (row.key)}
      <div class="record">
        <button type="button" class="columns row" aria-expanded={selected===row.key} aria-controls={id+'-'+row.key} onclick={e=>pick(row.key,e.currentTarget)}>
          <span>{row.title}</span><span>{formatInt(row.count)}</span>
          <span>{chartMoney(row.revenue)}</span><span>{chartMoney(row.profit)}</span><span>{chartMoney(row.expenses)}</span>
          <strong class:loss={row.result<0} style:--fraction={Math.abs(row.result)/absolute}>{chartMoney(row.result)}</strong>
          <ChevronDown size={16} aria-hidden="true"/>
        </button>
        <div class="fold" id={id+'-'+row.key} inert={selected!==row.key}>
          <div>
            <div class="facts">
              <dl>
                <div class="small"><dt>Vendas</dt><dd>{row.count}</dd></div>
                <div class="compact"><dt>Lucro</dt><dd>{formatEUR(row.profit)}</dd></div>
                <div class="compact"><dt>Despesas</dt><dd>{formatEUR(row.expenses)}</dd></div>
                <div><dt>Preço médio</dt><dd>{row.ticket==null?'—':formatEUR(row.ticket)}</dd></div>
                <div><dt>Margem das vendas</dt><dd>{row.margin==null?'—':pct.format(row.margin)+'%'}</dd></div>
                <div><dt>Resultado por viatura</dt><dd>{row.unitResult==null?'—':formatEUR(row.unitResult)}</dd></div>
              </dl>
              <a href={crmPath('/vendas'+bucketQuery(row.key))}>Ver vendas <ArrowUpRight size={14}/></a>
              <a href={crmPath('/financeiro'+bucketQuery(row.key))}>Ver despesas <ArrowUpRight size={14}/></a>
            </div>
          </div>
        </div>
      </div>
    {:else}
      <p>Sem movimentos neste período.</p>
    {/each}
  </div>
  <div class="columns totals">
    <strong>Total</strong><span>{formatInt(report.current.count)}</span>
    <strong>{chartMoney(report.current.revenue)}</strong><span>{chartMoney(report.current.profit)}</span>
    <span>{chartMoney(report.current.expenses)}</span><strong>{chartMoney(report.current.result)}</strong>
  </div>
  <footer>
    <button class="blank" aria-pressed={hideBlank} onclick={()=>hideBlank=!hideBlank}><span></span>Só com movimentos</button>
    <span>Resultado após despesas operacionais</span>
  </footer>
</section>
<style>
  .ledger {min-width:0;container:ledger / inline-size;font-variant-numeric:tabular-nums;}
  .columns {display:grid;grid-template-columns:1fr .75fr 1.3fr repeat(3,1.15fr) 18px;gap:12px;align-items:center;text-align:right;padding-inline:10px;}
  .columns>:first-child {text-align:left;justify-content:flex-start;}
  .headings{border-bottom:1px solid var(--color-border-strong);}
  button {background:none;box-shadow:none;border:0;border-radius:0;font:inherit;color:inherit;}
  .rows {max-height:clamp(268px,44vh,540px);overflow-y:auto;scrollbar-width:thin;overflow-anchor:none;}
  button:focus-visible {outline-offset:-3px;}
  .headings button,.blank {display:flex;align-items:center;justify-content:flex-end;gap:4px;min-height:44px;font:550 13px/1.3 var(--font-sans);color:var(--color-text-muted);}
  .headings button :global(svg){opacity:0;}
  .headings button:not(:first-child) :global(svg) {order:-1;}
  .headings button:is(:hover,:focus-visible,.by){color:var(--color-red-soft);}
  .headings button:is(:hover,:focus-visible,.by) :global(svg){opacity:1;}
  .ascending :global(svg){rotate:180deg;}
  .row {width:100%;border-bottom:1px solid var(--dash-line);min-height:51px;line-height:1.35;font-size:14px;}
  .row span:first-child {font-weight:550;}
  .columns>* {min-width:0;overflow-wrap:anywhere;}
  .row:focus-visible,.row:hover,.row[aria-expanded=true] {background:var(--color-bg-1);}
  .row[aria-expanded=true] :global(svg){rotate:180deg;}
  .row strong {position:relative;font-weight:620;}
  .row strong::before {content:'';position:absolute;inset:auto 0 -7px auto;width:80%;background:var(--color-success);height:2px;scale:var(--fraction) 1;transform-origin:right;opacity:.62;}
  .row strong.loss {color:var(--color-danger);}
  .row strong.loss::before {background:currentColor;}
  .totals {border-block:1px solid var(--color-border-strong);min-height:58px;font-size:clamp(13px,1.36cqi,20px);}
  .totals strong:first-child {font:620 18px/1 var(--editorial);}
  .totals strong {font-weight:620;}
  .fold {display:grid;grid-template-rows:1fr;background:var(--color-bg-1);}
  .fold>div{overflow-wrap:anywhere;min-height:0;overflow:hidden;}
  .fold[inert]{grid-template-rows:0fr;visibility:hidden;}
  .facts,dl,a,footer {display:flex;align-items:center;flex-wrap:wrap;gap:6px clamp(14px,2.1cqi,36px);}
  .facts {padding:12px;border-bottom:1px solid var(--dash-line);}
  dl {flex:1;min-width:min(100%,360px);}
  .compact,.small {display:none;}
  dd,a {font:580 13px/1.3 var(--font-sans);}
  dt,footer,p {font:450 12px/1.4 var(--font-sans);color:var(--color-text-muted);}
  footer{justify-content:space-between;}
  p{padding:18px 10px;}
  a {min-height:40px;gap:5px;}
  .blank span {width:25px;height:14px;display:grid;align-items:center;background:var(--color-bg-3);border:1px solid var(--color-border);border-radius:8px;}
  .blank span::after {content:'';width:8px;height:8px;background:var(--color-text);border-radius:50%;translate:2px 0;}
  .blank[aria-pressed=true] span{background:var(--color-text);}
  .blank[aria-pressed=true] span::after{translate:13px 0;background:var(--color-bg-1);}
  a:hover,.blank:hover{color:var(--color-red-soft);}
  @container ledger (width < 790px){
    .columns{grid-template-columns:1fr .8fr 1.3fr 1.3fr 16px;gap:8px;padding-inline:5px;}
    .columns>:nth-child(4),.columns>:nth-child(5){display:none;}
    .compact {display:block;}
    .row {font-size:13px;}
  }
  @container ledger (width<520px){
    .columns{grid-template-columns:.94fr 1.16fr 1.16fr 14px;gap:5px;padding-inline:0;}
    .columns>:nth-child(2){display:none;}
    .small{display:block;}
    .row,.headings button,.totals{font-size:12px;}
    .headings button{gap:2px;}
    .totals strong:first-child{font-size:19px;}
    .row strong::before{bottom:-4px;}
    .facts{gap:8px 18px;}
    dl>div{width:calc(50% - 10px);}
  }
  @media(prefers-reduced-motion:no-preference){
    .row {transition:background .28s;}
    button :global(svg){transition:rotate .4s var(--ease-brand),opacity .24s;}
    .fold {transition:grid-template-rows .46s var(--ease-brand),opacity .36s;}
    .fold[inert] {opacity:0;transition:grid-template-rows .4s var(--ease-brand),opacity .24s,visibility 0s .4s;}
    .fold[inert] .facts {translate:0 -6px;}
    .facts,.blank span::after {transition:translate .43s var(--ease-brand),background .25s;}
  }
</style>
