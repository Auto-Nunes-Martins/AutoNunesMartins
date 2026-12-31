import type { LayoutId } from './layouts';

/** Strokes and marks start at the edge of the viewport, including graphs
 * created by a change of mode. Never hide content while waiting for JS. */
export function drawOnArrival(root:HTMLElement, design:LayoutId){
  if(!window.IntersectionObserver) return;
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  const watched=new Set<Element>();
  const panels = '.stock,.aging,.opportunities,.journal,.work,.overview,.receipts,.snapshot,.telemetry';
  const selector='[data-draw],'+panels;
  let active=design;
  const frames=new Set<Animation>();
  function reveal(target:Element){
    if(reduce.matches||active==='original'||!target.matches(panels)||!target.getClientRects().length)return;
    const steps=active==='galeria'
      ? [{opacity:.68,translate:'0 14px'},{opacity:1,translate:'0 0'}]
      : active==='agenda'
      ? [{opacity:.75,translate:'-6px 6px'},{opacity:1,translate:'0 0'}]
      : active==='panorama'
      ? [{opacity:.68,translate:'12px 0'},{opacity:1,translate:'0 0'}]
      : [{opacity:.65,translate:'0 10px'},{opacity:1,translate:'0 0'}];
    const animation=target.animate(steps,{duration:active==='cockpit'?385:560,easing:'cubic-bezier(.15,.78,.22,1)'});
    frames.add(animation);
    animation.onfinish=animation.oncancel=()=>frames.delete(animation);
  }
  function forget(item:Element){
    if(!watched.delete(item))return;
    if(item.hasAttribute('data-waiting'))item.removeAttribute('data-waiting');
    observer.unobserve(item);
  }
  const observer=new IntersectionObserver(entries=>{
    for(const entry of entries){
      if(!entry.isIntersecting||!watched.has(entry.target))continue;
      forget(entry.target);
      reveal(entry.target);
    }
  },{rootMargin:'0px 0px 12px'});
  function inspect(item:Element){
    if(watched.has(item)||reduce.matches)return;
    const plot=item.hasAttribute('data-draw');
    if(!plot&&active==='original')return;
    // Leave the opening in its final position for keyboard and deep links.
    const box=item.getBoundingClientRect();
    if(box.height&&box.top<window.innerHeight)return;
    if(plot)item.setAttribute('data-waiting','');
    watched.add(item);
    observer.observe(item);
  }
  const mutations=new MutationObserver(records=>{
    for(const entry of records)for(const child of entry.addedNodes){
      if(!(child instanceof Element)||!root.contains(child))continue;
      if(child.matches(selector))inspect(child);
      child.querySelectorAll(selector).forEach(inspect);
    }
    for(const item of watched)if(!item.isConnected)forget(item);
  });
  const listen=()=>{
    for(const a of frames)a.cancel();
    frames.clear();
    for(const item of watched)forget(item);
    mutations.disconnect();
    if(!reduce.matches){
      root.querySelectorAll(selector).forEach(inspect);
      mutations.observe(root,{childList:true,subtree:true});
    }
  };
  listen();
  reduce.addEventListener('change',listen);
  return {
    update(next:LayoutId){
      if(active===next)return;
      active=next;
      listen();
    },
    destroy(){
      reduce.removeEventListener('change',listen);
      observer.disconnect();
      mutations.disconnect();
      for(const a of frames)a.cancel();
      frames.clear();
    }
  };
}
