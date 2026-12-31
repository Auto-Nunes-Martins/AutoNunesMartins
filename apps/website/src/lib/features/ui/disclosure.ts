import './disclosure.css';

// Keep native summary activation and disclosure state. While a row is
// collapsing its contents can still be painted, but Tab must skip them.
export function disclosure(details: HTMLDetailsElement) {
  const panel = details.querySelector<HTMLElement>('.disclosure-body');
  if (!panel) return;
  const sync = () => { panel.inert = !details.open; };
  const observer = new MutationObserver(sync);
  observer.observe(details, { attributes: true, attributeFilter: ['open'] });
  sync();
  return { destroy: () => observer.disconnect() };
}
