import { disclosureMotion, followDisclosure } from '$lib/photos/reorderMotion';

export function revealPublication(opener: HTMLElement, panel: HTMLElement, duration = 320) {
  const toolbar = document.querySelector('.edit-save-top');
  const height =
    toolbar && getComputedStyle(toolbar).position === 'sticky'
      ? toolbar.getBoundingClientRect().height
      : 0;
  const shell = parseFloat(getComputedStyle(opener).getPropertyValue('--crm-sticky-offset')) || 76;
  followDisclosure(opener, panel, shell + height + 16, disclosureMotion(duration).duration);
}
