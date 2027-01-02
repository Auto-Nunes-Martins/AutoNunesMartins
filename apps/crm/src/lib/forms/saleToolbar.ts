/** Bottom edge of the sale tools after a field scrolls into view, in viewport CSS pixels. */
export function saleToolbarBottom(target: HTMLElement, scrollingDown = false) {
  const visual = window.visualViewport;
  const top = visual?.offsetTop ?? 0;
  const dock = target.closest('form')?.querySelector<HTMLElement>('.sale-documents');
  if (!dock) return top;
  if (getComputedStyle(dock).position !== 'sticky') {
    // When the mobile keyboard replaces the document tray, keep room for
    // the live amount only while editing an amount.
    return top + (document.activeElement?.matches('input[inputmode=decimal]') ? 56 : 0);
  }
  const header = document.querySelector<HTMLElement>('.topbar');
  const bar = header && getComputedStyle(header).position === 'fixed' ? header.offsetHeight : 0;
  const index = dock.querySelector<HTMLElement>('.sale-index');
  const balance = dock.querySelector<HTMLElement>('.pocket-balance.visible button');
  const offset = parseFloat(getComputedStyle(dock).getPropertyValue('--crm-sticky-offset')) || 0;
  // The topbar folds away on a phone when moving down. Validation and
  // upward navigation both bring it back, even if it is hidden right now.
  const above = Math.max(top, scrollingDown && bar ? 0 : Math.max(bar, offset));
  return above + (index?.offsetHeight ?? 0) + (balance?.offsetHeight ?? 0);
}
