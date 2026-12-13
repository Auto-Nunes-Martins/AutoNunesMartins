import { mount, unmount } from 'svelte';
import SimpleSelectOptions from '$lib/components/common/SimpleSelectOptions.svelte';
import { anchorSelectPanel } from './selectPanel';
import { simpleSelectMotion } from './simpleSelectMotion';

// The select owns the value, validation and form events. Its popup always opens below it.
export function installSimpleSelects() {
  let dismiss: (() => void) | undefined;
  let finishExit: (() => void) | undefined;
  let retiring: { select: HTMLSelectElement; motion: ReturnType<typeof simpleSelectMotion> } | undefined;
  let sequence = 0;

  function field(target: EventTarget | null) {
    return target instanceof HTMLSelectElement &&
      target.matches('select:not([multiple]):not([size]):enabled') &&
      !target.closest('.crm-date-popover')
      ? target
      : null;
  }

  function open(select: HTMLSelectElement, navigation: 'pointer' | 'keyboard') {
    if (select.getAttribute('aria-expanded') === 'true') {
      dismiss?.();
      return;
    }
    dismiss?.();
    const start = retiring?.select === select ? retiring.motion.progress : 0;
    finishExit?.();
    const options = Array.from(select.options).filter((option) => !option.hidden && !(option.disabled && !option.value));
    if (!options.length) return;
    const list = document.createElement('div');
    list.className = 'crm-simple-options';
    list.dataset.navigation = navigation;
    list.id = 'crm-simple-options-' + ++sequence;
    list.popover = 'manual';
    list.setAttribute('role', 'listbox');
    const label = select.labels?.[0];
    const caption =
      label &&
      Array.from(label.childNodes)
        .filter((node) => node !== select && !node.contains(select))
        .map((node) => node.textContent)
        .join(' ')
        .trim();
    list.setAttribute('aria-label', select.getAttribute('aria-label') || caption || 'Opções');
    let active = options.findIndex((option) => option.selected);
    const content = mount(SimpleSelectOptions, {
      target: list, props: { options, listId: list.id },
    });
    const rows = Array.from(list.querySelectorAll<HTMLElement>('[role="option"]'));
    const motion = simpleSelectMotion(list, start);
    (select.closest('dialog, [popover]') ?? document.body).append(list);
    const listeners = new AbortController();
    const { signal } = listeners;
    function activate(index: number | undefined, scroll = true) {
      if (index === undefined) return;
      const row = rows[index];
      if (!row || options[index]?.matches(':disabled')) return;
      if (!scroll && index === active) return;
      rows[active]?.removeAttribute('data-active');
      active = index;
      row.dataset.active = '';
      select.setAttribute('aria-activedescendant', row.id);
      if (scroll) {
        const pad = rows[0]!.offsetTop;
        if (row.offsetTop - pad < list.scrollTop) list.scrollTop = row.offsetTop - pad;
        else if (row.offsetTop + row.offsetHeight + pad > list.scrollTop + list.clientHeight)
          list.scrollTop = row.offsetTop + row.offsetHeight + pad - list.clientHeight;
      }
    }
    function close() {
      if (signal.aborted) return;
      listeners.abort();
      optionChanges.disconnect();
      select.removeAttribute('aria-expanded');
      select.removeAttribute('aria-activedescendant');
      select.removeAttribute('aria-controls');
      list.inert = true;
      list.setAttribute('aria-hidden', 'true');
      dismiss = undefined;
      function finish() {
        if (finishExit !== finish) return;
        finishExit = undefined;
        retiring = undefined;
        motion.stop();
        list.hidePopover();
        releaseAnchor();
        void unmount(content);
        list.remove();
      }
      finishExit = finish;
      retiring = { select, motion };
      motion.run(0, finish);
    }
    function choose(index: number) {
      const option = options[index];
      if (!option || option.matches(':disabled') || select.matches(':disabled')) return;
      const changed = !option.selected;
      select.selectedIndex = option.index;
      if (changed) {
        list.querySelector('[aria-selected="true"]')?.setAttribute('aria-selected', 'false');
        rows[index]?.setAttribute('aria-selected', 'true');
      }
      close();
      if (changed) {
        select.dispatchEvent(new Event('input', { bubbles: true }));
        select.dispatchEvent(new Event('change', { bubbles: true }));
      }
    }
    const optionChanges = new MutationObserver(close);
    optionChanges.observe(select, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['disabled', 'hidden', 'label', 'value', 'selected'],
    });
    dismiss = close;
    const releaseAnchor = anchorSelectPanel(select, list, options.length, close);
    select.setAttribute('aria-expanded', 'true');
    select.setAttribute('aria-controls', list.id);
    select.focus({ preventScroll: true });
    list.showPopover();
    activate(
      active >= 0 && !options[active]?.matches(':disabled')
        ? active
        : options.findIndex((o) => !o.matches(':disabled')),
    );
    motion.run(1);
    let prefix = '',
      typedAt = 0;
    select.addEventListener(
      'keydown',
      (event) => {
        const key = event.key;
        if (key === 'Tab') {
          close();
          return;
        }
        if (
          event.ctrlKey ||
          event.metaKey ||
          (key.length !== 1 &&
            ![
              'Escape',
              'Enter',
              'F4',
              'ArrowDown',
              'ArrowUp',
              'Home',
              'End',
              'PageUp',
              'PageDown',
            ].includes(key))
        )
          return;
        event.stopPropagation();
        event.preventDefault();
        list.dataset.navigation = 'keyboard';
        if (key === 'Escape' || key === 'F4' || (key === 'ArrowUp' && event.altKey)) {
          close();
          return;
        }
        if (key === 'Enter' || key === ' ') {
          choose(active);
          return;
        }
        const enabled = options.flatMap((o, i) => (o.matches(':disabled') ? [] : [i]));
        if (!enabled.length) return;
        const page = Math.max(1, Math.floor(list.clientHeight / (rows[active]?.offsetHeight || 44)));
        const step =
          ({ ArrowDown: 1, ArrowUp: -1, PageDown: page, PageUp: -page } as Record<string, number>)[
            key
          ] ?? 0;
        if (step)
          activate(
            enabled[Math.max(0, Math.min(enabled.length - 1, enabled.indexOf(active) + step))],
          );
        else if (key === 'Home') activate(enabled[0]);
        else if (key === 'End') activate(enabled[enabled.length - 1]);
        else if (key.length === 1 && !event.ctrlKey && !event.metaKey) {
          prefix = (performance.now() - typedAt < 700 ? prefix : '') + key.toLocaleLowerCase('pt');
          typedAt = performance.now();
          const match = enabled.find((i) =>
            options[i]?.label.toLocaleLowerCase('pt').startsWith(prefix),
          );
          if (match !== undefined) activate(match);
        }
      },
      { signal },
    );
    const indexOf = (event: Event) => {
      const row = event.target instanceof Element && event.target.closest<HTMLElement>('[role="option"]');
      return row ? rows.indexOf(row) : -1;
    };
    list.addEventListener(
      'pointermove',
      (event) => {
        if (event.pointerType === 'mouse' && (event.movementX || event.movementY)) {
          list.dataset.navigation = 'pointer';
          activate(indexOf(event), false);
        }
      },
      { signal },
    );
    list.addEventListener('scroll', () => {
      if (list.dataset.navigation !== 'pointer') return;
      const hovered = rows.findIndex(row => row.matches(':hover'));
      activate(hovered, false);
    }, { signal, passive: true });
    list.addEventListener('mousedown', (event) => event.preventDefault(), { signal });
    list.addEventListener(
      'click',
      (event) => {
        event.preventDefault();
        choose(indexOf(event));
      },
      { signal },
    );
    list.addEventListener(
      'toggle',
      () => {
        if (!list.matches(':popover-open')) close();
      },
      { signal },
    );
    document.addEventListener(
      'pointerdown',
      (event) => {
        if (event.target !== select && !list.contains(event.target as Node)) close();
      },
      { capture: true, signal },
    );
    select.addEventListener('blur', close, { signal });
    select.addEventListener('change', close, { signal });

  }

  const controller = new AbortController();
  const capture = { capture: true, signal: controller.signal };
  // A searchable combobox includes its arrow and icon in the same hit area.
  function controlFor(target: Element | null) {
    return field(target) ?? target?.closest<HTMLElement>('[data-select-control]');
  }
  // A phone may redirect a near miss to the closest control and even move
  // the synthetic click. Check the original touch while it is still available.
  document.addEventListener(
    'touchend',
    (event) => {
      const control = event.target instanceof Element && controlFor(event.target);
      if (!control || !event.cancelable || event.touches?.length) return;
      const point = event.changedTouches?.[0];
      if (!point) return;
      if (control.contains(document.elementFromPoint(point.clientX, point.clientY))) return;
      event.preventDefault();
      const focused = document.activeElement;
      if (focused instanceof HTMLElement && control.contains(focused)) focused.blur();
    },
    { ...capture, passive: false },
  );
  document.addEventListener(
    'mousedown',
    (event) => {
      if (event.button === 0 && field(event.target)) event.preventDefault();
    },
    capture,
  );
  document.addEventListener(
    'click',
    (event) => {
      // Keep the label as the accessible name, without forwarding clicks
      // from its caption or grid whitespace to the dropdown.
      const target = event.target;
      if (!(target instanceof Element)) return;
      const label = target.closest('label');
      const control = label && controlFor(label.control);
      if (control && !control.contains(target) && !target.closest('a, button, input, select, textarea')) {
        event.preventDefault();
        return;
      }
      const select = field(event.target);
      if (select) {
        event.preventDefault();
        open(select, 'pointer');
      }
    },
    capture,
  );
  document.addEventListener(
    'keydown',
    (event) => {
      const select = field(event.target);
      if (
        !select ||
        event.ctrlKey ||
        event.metaKey ||
        select.getAttribute('aria-expanded') === 'true'
      )
        return;
      if ([' ', 'Enter', 'F4', 'ArrowDown', 'ArrowUp'].includes(event.key)) {
        event.preventDefault();
        event.stopPropagation();
        open(select, 'keyboard');
      }
    },
    capture,
  );
  return () => {
    controller.abort();
    dismiss?.();
    finishExit?.();
  };
}
