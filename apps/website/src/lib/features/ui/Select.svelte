<script lang="ts">
  import type { Snippet } from 'svelte';
  import { tick } from 'svelte';
  import { Check, ChevronDown } from 'lucide-svelte';
  import { brandLogo } from '$lib/brandLogos';
  import { scrollFrame } from '../motion/scrollFrame';

  let {
    id,
    label,
    name,
    value,
    options,
    onChange,
    describedBy,
    hideLabel = false,
    subtle = false,
    disabled = false,
    showBrandLogos = false,
    nativeFallback = false,
    optionContent,
    boundary,
    placement = 'auto',
    heroSearch,
    menuStyle,
  }: {
    id: string;
    label: string;
    name?: string;
    value: string;
    options: { value: string; label: string }[];
    onChange: (value: string) => void;
    describedBy?: string;
    hideLabel?: boolean;
    subtle?: boolean;
    disabled?: boolean;
    showBrandLogos?: boolean;
    nativeFallback?: boolean;
    optionContent?: Snippet<[number]>;
    boundary?: string;
    placement?: 'auto' | 'below';
    heroSearch?: 'inline' | 'sheet';
    menuStyle?: 'makes' | 'years' | 'sort';
  } = $props();
  let root: HTMLDivElement;
  let trigger: HTMLButtonElement;
  let list = $state<HTMLDivElement>();
  let open = $state(false);
  let active = $state(0);
  let above = $state(false);
  let maxHeight = $state(280);
  let search = $state('');
  let field = $state<HTMLInputElement>();
  const searchable = $derived(menuStyle === 'makes' && options.length > 7);
  const normalize = (value: string) => value.normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const matches = $derived(options.map((_, i) => i).filter(i =>
    !searchable || !search.trim() ||
    (!!options[i]?.value && normalize(options[i]!.label).includes(normalize(search.trim())))));
  let typed = '';
  let lastTyped = 0;
  const selected = $derived(options.findIndex((option) => option.value === value));
  const text = $derived(options[selected]?.label ?? (value || options[0]?.label) ?? 'Selecionar');

  // External resets and dependent option changes must not leave a stale popup open.
  $effect(() => {
    value;
    options;
    disabled;
    open = false;
  });

  function revealMenu(node: HTMLElement) {
    if ((!menuStyle && !heroSearch) || matchMedia('(prefers-reduced-motion: reduce)').matches)
      return { duration: 0 };
    const above = node.classList.contains('above');
    if (heroSearch) {
      // The sheet grows in flow. Keep the list at full size for scrolling to the
      // selected item, while revealing only the part that fits during the slide.
      const sheet = heroSearch === 'sheet';
      const height = sheet ? node.offsetHeight : 0;
      return {
        duration: sheet ? 260 : 200,
        easing: (t: number) => 1 - (1 - t) ** 3,
        css: (t: number, u: number) => sheet
          ? 'opacity:' + t + ';margin-top:' + (8 * t) + 'px;margin-bottom:' + (-height * u) +
            'px;clip-path:inset(0 0 ' + (100 * u) + '% round 8px)'
          : 'opacity:' + t + ';transform:translateY(' + ((above ? 6 : -6) * u) +
            'px) scaleY(' + (1 - .025 * u) + ')',
      };
    }
    return {
      duration: 230,
      easing: (t: number) => 1 - (1 - t) ** 3,
      css: (t: number, u: number) =>
        'opacity:' + Math.min(t * 2, 1) + ';clip-path:inset(' +
        (above ? u * 100 + '% -20px -20px' : '0 -20px ' + u * 100 + '%') + ')',
    };
  }

  function measurePosition() {
    const bounds = trigger.getBoundingClientRect();
    const viewport = window.visualViewport;
    const region = boundary ? root.closest(boundary)?.getBoundingClientRect() : undefined;
    const origin = viewport?.offsetTop ?? 0;
    const top = Math.max(origin, region?.top ?? origin);
    const bottom = Math.min(origin + (viewport?.height ?? window.innerHeight), region?.bottom ?? Infinity);
    const below = bottom - bounds.bottom - 16;
    const over = bounds.top - top - 16;
    const limit = menuStyle === 'years' ? 266 : menuStyle === 'makes' ? 272 : menuStyle ? 284 : 280;
    const nextAbove = placement === 'auto' && below < Math.min(limit, options.length * 44 + 12) && over > below;
    const available = Math.max(44, Math.min(limit, nextAbove ? over : below));
    // The hero opens on whole 44px rows, with 5px padding and a 1px border.
    const nextHeight = heroSearch === 'inline' && available >= 100
      ? 12 + 44 * Math.floor((available - 12) / 44) : available;
    return () => {
      above = nextAbove;
      maxHeight = nextHeight;
    };
  }
  async function reveal(index = Math.max(0, selected)) {
    if (disabled || !options.length) return;
    // Make room for a few options on short screens before opening downwards.
    if (!heroSearch && placement === 'below' && !trigger.closest('dialog[open]')) {
      const viewport = window.visualViewport;
      const edge = (viewport?.offsetTop ?? 0) + (viewport?.height ?? window.innerHeight);
      const needed = trigger.getBoundingClientRect().bottom + Math.min(options.length, 3) * 44 + 28 - edge;
      if (needed > 0) window.scrollBy({ top: needed, behavior: 'instant' });
    }
    search = '';
    measurePosition()();
    active = index;
    open = true;
    await tick();
    if (open && matchMedia('(hover: hover)').matches) field?.focus({ preventScroll: true });
    scrollActive();
  }
  function scrollActive() {
    const option = list?.children[matches.indexOf(active)] as HTMLElement | undefined;
    if (!option || !list) return;
    if (option.offsetTop < list.scrollTop) list.scrollTop = option.offsetTop;
    else if (option.offsetTop + option.offsetHeight > list.scrollTop + list.clientHeight)
      list.scrollTop = option.offsetTop + option.offsetHeight - list.clientHeight;
  }
  async function move(index: number) {
    active = Math.min(options.length - 1, Math.max(0, index));
    await tick();
    scrollActive();
  }
  function commit(index = active, focus = true) {
    if (disabled) return;
    const option = options[index];
    open = false;
    if (focus) trigger.focus({ preventScroll: true });
    if (option && option.value !== value) onChange(option.value);
  }
  function keydown(event: KeyboardEvent) {
    if (disabled || !options.length) return;
    if (event.isComposing) return;
    if (event.key === 'Escape' && open) {
      event.preventDefault();
      event.stopPropagation();
      trigger.focus({ preventScroll: true });
      open = false;
      return;
    }
    if (event.key === 'Tab') {
      if (open && menuStyle) open = false;
      else if (open) commit(active, false);
      return; // Preserve native Tab / Shift+Tab navigation, never trap focus.
    }
    if (open && menuStyle === 'years' && event.key.startsWith('Arrow')) {
      event.preventDefault();
      const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 :
        event.key === 'ArrowUp' ? -2 : active === 0 ? 1 : 2;
      void move(active + step);
      return;
    }
    if (searchable && open) {
      if (event.key === 'Enter') {
        event.preventDefault();
        if (matches.includes(active)) commit();
        return;
      }
      if (!['ArrowUp','ArrowDown','Home','End'].includes(event.key)) return;
      if (search && ['Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      const last = matches.length - 1;
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? last :
        Math.min(last, Math.max(0, matches.indexOf(active) + (event.key === 'ArrowUp' ? -1 : 1)));
      if (matches[next] !== undefined) void move(matches[next]);
      return;
    }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (open) commit();
      else void reveal();
      return;
    }
    if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
      event.preventDefault();
      const index =
        event.key === 'Home' ? 0 : event.key === 'End' ? options.length - 1 : Math.max(0, selected);
      if (!open) void reveal(index);
      else
        void move(
          event.key === 'Home' || event.key === 'End'
            ? index
            : active + (event.key === 'ArrowDown' ? 1 : -1),
        );
      return;
    }
    if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault();
      const now = Date.now();
      typed = now - lastTyped > 700 ? event.key : typed + event.key;
      lastTyped = now;
      const query = normalize(typed);
      const repeated = [...query].every((letter) => letter === query[0]);
      const start = open ? active : selected;
      // A longer prefix can still match the active brand above its models.
      if (optionContent && open && !repeated && normalize(options[active]?.label ?? '').startsWith(query)) return;
      const candidates = options.map(
        (_, index) => (Math.max(0, start) + 1 + index) % options.length,
      );
      const index = candidates.find((index) =>
        normalize(options[index]!.label).startsWith(repeated ? query[0]! : query),
      );
      if (index !== undefined) {
        if (!open) void reveal(index);
        else void move(index);
      }
    }
  }
  $effect(() => {
    if (!open) return;
    const outside = (event: Event) => {
      if (!open || !(event.target instanceof Node) || root.contains(event.target)) return;
      // In the mobile sheet the second trigger moves as the first list collapses.
      if (heroSearch === 'sheet' && event.type !== 'click' && event.target instanceof Element &&
          event.target.closest('.select-trigger') && root.closest('form')?.contains(event.target)) return;
      open = false;
    };
    // Scroll bubbling from the list and viewport resize can arrive in one frame.
    // Read geometry once with the other scroll actions, before any of them write.
    const layout = scrollFrame(() => (open ? measurePosition() : undefined));
    const reposition = () => layout.schedule();
    document.addEventListener('pointerdown', outside);
    if (heroSearch === 'sheet') document.addEventListener('click', outside);
    document.addEventListener('focusin', outside);
    window.addEventListener('resize', reposition);
    window.addEventListener('scroll', reposition, true);
    window.visualViewport?.addEventListener('resize', reposition);
    return () => {
      layout.cancel();
      document.removeEventListener('pointerdown', outside);
      if (heroSearch === 'sheet') document.removeEventListener('click', outside);
      document.removeEventListener('focusin', outside);
      window.removeEventListener('resize', reposition);
      window.removeEventListener('scroll', reposition, true);
      window.visualViewport?.removeEventListener('resize', reposition);
    };
  });
</script>

<div class="site-select" class:open class:up={above} class:subtle class:refined={!!menuStyle} data-menu={menuStyle} bind:this={root}>
  <label for={id} class:sr-only={hideLabel}>{label}</label>
  {#if name && nativeFallback}
    <select class="native" {name} aria-label={label} {disabled}>
      {#each options as option}
        <option value={option.value} selected={option.value === value}>{option.label}</option>
      {/each}
    </select>
  {:else if name}
    <input type="hidden" {name} {value} {disabled} />
  {/if}
  <button
    {id}
    type="button"
    role="combobox"
    bind:this={trigger}
    class="select-trigger"
    aria-label={label}
    title={text}
    aria-expanded={open}
    aria-controls={open ? `${id}-list` : undefined}
    aria-haspopup="listbox"
    aria-activedescendant={open && !searchable ? `${id}-option-${active}` : undefined}
    aria-describedby={describedBy}
    disabled={disabled || !options.length}
    onclick={() => {
      if (open) open = false;
      else void reveal();
    }}
    onkeydown={keydown}
  >
    <span class="select-value"
      >{#if showBrandLogos && value && brandLogo(value)}<img
          class="option-logo"
          src={brandLogo(value)}
          alt=""
          width="30"
          height="22"
        />{/if}<span>{text}</span></span
    ><ChevronDown size={15} aria-hidden="true" />
  </button>
  {#if open && searchable}
    <input type="text" class="find-brand" aria-label="Pesquisar marca"
      role="combobox" aria-expanded="true" aria-controls={id + '-list'}
      aria-activedescendant={matches.length ? id + '-option-' + active : undefined}
      aria-autocomplete="list" placeholder="Pesquisar" autocomplete="off"
      bind:this={field} value={search} onkeydown={keydown}
      oninput={event => {
        search = event.currentTarget.value;
        active = matches[0] ?? 0;
        if (list) list.scrollTop = 0;
      }} />
  {/if}
  {#if open}<div
      id={`${id}-list`}
      role="listbox"
      aria-label={label}
      class="select-list"
      transition:revealMenu
      class:above
      bind:this={list}
      style={`max-height:${maxHeight}px`}
    >
      {#each matches as index (options[index]?.value)}
        {@const option = options[index]!}
        <button
          type="button"
          role="option"
          id={`${id}-option-${index}`}
          tabindex="-1"
          aria-selected={option.value === value}
          class:highlighted={active === index}
          onpointerdown={(event) => {
            if (event.pointerType === 'mouse') event.preventDefault();
          }}
          onclick={() => commit(index)}
          onkeydown={keydown}
        >
          {#if optionContent}
            {@render optionContent(index)}
          {:else}<span class="option-label"
            >{#if showBrandLogos && option.value && brandLogo(option.value)}<img
                class="option-logo"
                src={brandLogo(option.value)}
                alt=""
                width="30"
                height="22"
              />{/if}<span>{option.label}</span></span
          >{/if}{#if option.value === value}<Check size={14} aria-hidden="true" />{/if}
        </button>
      {:else}
        <div class="no-match" role="option" aria-disabled="true" aria-selected="false">Sem resultados</div>
      {/each}
    </div>{/if}
</div>

<style>
  .site-select {
    position: relative;
    min-width: 0;
    width: 100%;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 8px;
  }
  .native { display: none; }
  @media (scripting: none) {
    .native { display: block; }
    .native + .select-trigger { display: none; }
  }
  .site-select.open {
    z-index: 30;
  }
  * {
    box-sizing: border-box;
  }
  label {
    font-size: 12px;
    line-height: 1.5;
    color: var(--text);
  }
  button {
    font: inherit;
    color: var(--text);
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
  }
  .select-trigger {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    width: 100%;
    min-width: 0;
    max-width: 100%;
    min-height: 44px;
    padding: 10px 11px;
    border: 1px solid var(--line);
    border-radius: 3px;
    background: var(--surface);
    text-align: left;
    font-size: 13px;
    line-height: 1.5;
    transition: border-color 140ms;
  }
  .select-trigger > span {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .select-value,
  .option-label {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
  }
  .select-value > span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .option-label {
    flex: 1;
  }
  .option-logo {
    display: block;
    flex-shrink: 0;
    width: 30px;
    height: 22px;
    object-fit: contain;
  }
  :global(:where(html)[data-theme='dark']) .option-logo {
    filter: invert(1);
  }
  .select-trigger :global(svg) {
    flex-shrink: 0;
    color: var(--muted);
    transition: transform 140ms;
  }
  .open .select-trigger {
    border-color: var(--muted);
  }
  .open .select-trigger :global(svg) {
    transform: rotate(180deg);
    color: var(--red);
    filter: none;
  }
  .select-trigger:focus-visible {
    outline: 2px solid var(--red);
    outline-offset: 3px;
  }
  .select-trigger:disabled {
    cursor: default;
    opacity: 0.5;
  }
  .select-list {
    position: absolute;
    z-index: 1;
    top: calc(100% + 6px);
    left: 0;
    right: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
    padding: 5px;
    border: 1px solid var(--line);
    border-radius: 4px;
    background: var(--surface);
    box-shadow: 0 12px 28px #0003;
  }
  .select-list.above {
    top: auto;
    bottom: calc(44px + 6px);
  }
  .select-list button {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    width: 100%;
    min-height: 44px;
    border: 0;
    border-radius: 2px;
    padding: 10px 11px;
    background: transparent;
    text-align: left;
    font-size: 13px;
    line-height: 1.5;
  }
  .select-list button > span {
    overflow-wrap: anywhere;
    min-width: 0;
  }
  .select-list button :global(svg) {
    flex-shrink: 0;
    color: var(--red);
  }
  .select-list button[aria-selected='true'] {
    font-weight: 600;
  }
  .select-list button.highlighted {
    background: var(--line);
    box-shadow: inset 2px 0 var(--red);
  }
  @media (hover: hover) {
    .select-trigger:hover {
      border-color: var(--muted);
    }
    .select-list button:hover {
      background: var(--line);
    }
  }
  .subtle label {
    font-size: 11px;
    color: var(--muted);
  }
  .subtle .select-trigger {
    background: transparent;
  }
  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    margin: -1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
  /* News filters keep the label visible even when the value changes. */
  .refined {
    --panel: color-mix(in srgb, var(--bg) 96%, var(--text));
    --wash: color-mix(in srgb, var(--text) 6%, transparent);
    gap: 7px;
  }
  :global(html[data-theme='light']) .refined { --panel: #fff; }
  :global(html[data-theme='light'] .design.site) .refined .select-list {
    background: var(--panel);
    border-color: #dededa;
    box-shadow: 0 18px 48px -12px #08080c35, 0 2px 6px #0001;
  }
  .refined label { color: var(--muted); font-weight: 520; }
  .refined .select-trigger {
    border-radius: 9px;
    background: var(--site-panel-bg);
    font-weight: 480;
    letter-spacing: -.018em;
    padding-inline: 12px;
    gap: 6px;
  }
  /* The opened filter uses the field's own edges. Only the options scroll. */
  .refined.open .select-trigger {
    color: var(--text);
    background: var(--panel);
    border-color: color-mix(in srgb, var(--text) 29%, transparent);
    border-radius: 9px 9px 0 0;
    border-bottom-color: var(--line);
  }
  .refined.open.up .select-trigger {
    border-radius: 0 0 9px 9px;
    border-bottom-color: color-mix(in srgb, var(--text) 29%, transparent);
    border-top-color: var(--line);
  }
  .find-brand {
    position: absolute;
    bottom: 3px;
    height: 38px;
    inset-inline: 5px 30px;
    width: calc(100% - 35px);
    padding: 0 7px;
    color: var(--text);
    background: var(--panel);
    border: 0;
    outline: none;
    font: 480 13px var(--site-font);
    letter-spacing: -.025em;
  }
  .refined.open:has(.find-brand:focus) .select-trigger { border-inline-color: var(--muted); }
  .refined.open:has(.find-brand:focus) .select-list { border-inline-color: var(--muted); }
  .find-brand { caret-color: var(--red); }
  .refined .select-list button :global(.symbol svg) { color: var(--muted); }
  :global(html[data-theme='light'] .design.site) .refined.open .select-trigger {
    background: var(--panel);
    border-color: #dededa;
  }
  .find-brand::placeholder { opacity: 1; color: var(--muted); }
  .refined:has(.find-brand) .select-value { visibility: hidden; }
  .refined .select-list {
    top: 100%;
    width: 100%;
    box-sizing: border-box;
    padding: 5px;
    background: var(--panel);
    border: 1px solid color-mix(in srgb, var(--text) 29%, transparent);
    border-top: 0;
    border-radius: 0 0 9px 9px;
    box-shadow: 0 15px 25px -10px #0006;
    scrollbar-width: thin;
    scrollbar-color: color-mix(in srgb, var(--text) 23%, transparent) transparent;
  }
  .refined .select-list.above {
    top: auto;
    bottom: 44px;
    border-radius: 9px 9px 0 0;
    border-top: 1px solid color-mix(in srgb, var(--text) 29%, transparent);
    border-bottom: 0;
    box-shadow: 0 -14px 28px -12px #0007;
  }
  .refined:not(.open) .select-list { pointer-events: none; }
  .refined .select-list button, .no-match {
    min-height: 40px;
    padding: 7px 8px;
    gap: 8px;
    color: color-mix(in srgb, var(--text) 80%, var(--bg));
    font: 455 13px/1.26 var(--site-font);
    font-variant-numeric: tabular-nums;
    letter-spacing: -.016em;
    border-radius: 5px;
    box-shadow: none;
  }
  .refined .select-list button { cursor: pointer; }
  .no-match { display: flex; align-items: center; }
  .refined .select-list button > :global(svg) {
    stroke: var(--red);
    width: 15px;
    height: 15px;
    stroke-width: 2.6;
  }
  .refined .select-list button[aria-selected='true'] {
    color: var(--text);
    font-weight: 590;
    background: transparent;
  }
  .refined .select-list button.highlighted:not([aria-selected='true']) {
    background: var(--wash);
    outline: 1px solid var(--muted);
    outline-offset: -1px;
  }
  .refined[data-menu='years'] .select-list {
    display: grid;
    grid-template-columns: repeat(2, minmax(0,1fr));
    gap: 3px;
  }
  .refined[data-menu='years'] .select-list button:first-child { grid-column: 1/-1; }
  .refined[data-menu='years'] .select-list button:not(:first-child) {
    text-align: center;
    background: color-mix(in srgb, var(--text) 3%, transparent);
  }
  .refined[data-menu='years'] .select-list button:not(:first-child) .option-label { justify-content: center; }
  .refined[data-menu='years'] .select-list button[aria-selected=true]:not(:first-child) {
    box-shadow: inset 0 0 0 1px var(--text);
    background: var(--wash);
  }
  .refined[data-menu='years'] .select-list button:not(:first-child) :global(svg) { display:none; }
  @media (hover: hover) {
    .refined .select-list button[role='option']:hover {
      background: color-mix(in srgb, var(--text) 9%, transparent);
      color: var(--text);
    }
    .refined .select-list:has(button:hover) button.highlighted:not(:hover, [aria-selected='true']) {
      background: transparent;
      outline: none;
    }
  }
  @media (min-width: 701px) and (max-width: 820px) {
    .refined[data-menu='makes'] .select-value { gap: 5px; }
    .refined[data-menu='makes'] .select-value .option-logo { width: 18px; }
    .refined[data-menu='makes'] .select-trigger { padding-inline: 9px; }
  }
  @media (max-width: 700px) {
    .refined .select-trigger { padding: 9px 8px; gap: 4px; font-size: clamp(12px,3.3vw,14px); }
    .refined .select-value { gap: 5px; }
    .refined .select-value .option-logo { width: 22px; }
    .refined .select-value > span { white-space: normal; line-height: 1.25; }
    .refined .select-list button { min-height: 44px; padding: 7px 4px; font-size: 12.5px; gap: 4px; }
    .refined[data-menu='makes'] .select-list button :global(.symbol) { width: 20px; }
    .find-brand { font-size: 16px; padding-inline: 3px; }
    .refined[data-menu='makes'] .select-list button:first-child :global(.symbol) { display: none; }
    .find-brand::placeholder { font-size: 13px; }
  }
  @media (prefers-reduced-motion: no-preference) {
    .refined .select-trigger :global(svg) { transition: transform 210ms cubic-bezier(.22,.7,.25,1), color 140ms; }
    .refined .select-list button { transition: color 120ms, background-color 150ms; }
    .refined .select-list button > span { transition: transform 190ms cubic-bezier(.22,.7,.25,1); }
    @media (hover: hover) {
      .refined .select-list button:hover > span { transform: translateX(2px); }
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .select-trigger,
    .select-trigger :global(svg) {
      transition: none;
    }
  }
</style>
