<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import type { HTMLInputAttributes } from 'svelte/elements';

  type Props = Omit<HTMLInputAttributes, 'type' | 'value'> & {
    value?: string | null;
    input: HTMLInputElement;
    allowed: (date: string) => boolean;
    oncommit?: (iso: string) => void;
  };
  // This Svelte component forwards native input attributes. Only the linter compiles it as a custom element.
  // svelte-ignore custom_element_props_identifier
  let { value = $bindable(''), input = $bindable(), allowed, oncommit, ...props }: Props = $props();
  const uid = $props.id();
  const format = (iso: string) => iso.split('-').reverse().join('/');
  let lastDate = untrack(() => value || '');
  let committed = lastDate;
  let text = $state(format(lastDate));
  let ready = $state(false);
  let focused = $state(false);
  let caret = $state(0);
  const divider = '\u2002/\u2002';
  const compact = (entry: string) => entry.replace(/\s/g, '');
  const spaced = (entry: string) => entry.replaceAll('/', divider);
  function displayOffset(display: string, logical: number) {
    let pos = 0;
    for (let count = 0; pos < display.length && count < logical; pos++)
      if (display[pos]!.trim()) count++;
    if (display[pos - 1] === '/') while (pos < display.length && !display[pos]!.trim()) pos++;
    return pos;
  }
  const parts = $derived(text.split('/'));
  const section = $derived(Math.min(2, text.slice(0, caret).split('/').length - 1));
  const names = ['Dia', 'Mês', 'Ano'];

  function toDate(entry: string) {
    const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(entry);
    if (!match || match[3] === '0000') return '';
    const iso = match[3] + '-' + match[2]!.padStart(2, '0') + '-' + match[1]!.padStart(2, '0');
    const date = new Date(iso + 'T00:00:00Z');
    return Number.isFinite(date.getTime()) && date.toISOString().startsWith(iso + 'T') ? iso : '';
  }
  function validate() {
    input.setCustomValidity(!text ? '' : !lastDate ? 'Introduza uma data válida no formato dia/mês/ano.'
      : !allowed(lastDate) ? 'Escolha uma data dentro do intervalo permitido.' : '');
  }
  function trackCaret() {
    const offset = input.selectionStart ?? 0;
    const prefix = compact(input.value.slice(0, offset));
    caret = prefix.length;
  }
  function commit() {
    if (lastDate === committed || (text && !input.validity.valid)) return;
    committed = lastDate;
    oncommit?.(lastDate);
  }
  function keydown(event: KeyboardEvent & {currentTarget: EventTarget & HTMLInputElement}) {
    props.onkeydown?.(event);
    if (!event.defaultPrevented && event.key === 'Enter') commit();
    if (event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey ||
        input.selectionStart !== input.selectionEnd) return;
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    const index = compact(input.value.slice(0, input.selectionStart ?? 0)).length;
    const target = displayOffset(input.value, Math.max(0, index + (event.key === 'ArrowLeft' ? -1 : 1)));
    event.preventDefault();
    input.setSelectionRange(target, target);
    trackCaret();
  }
  function beforeEdit(event: InputEvent) {
    if (event.inputType === 'insertText' && event.data && /[^0-9/]/.test(event.data)
      && !/^\d{4}-\d{2}-\d{2}$/.test(event.data)) {
      event.preventDefault();
      return;
    }
    const start = input.selectionStart ?? 0;
    if (start !== input.selectionEnd) return;
    const index = compact(input.value.slice(0, start)).length;
    const backward = event.inputType === 'deleteContentBackward';
    const forward = event.inputType === 'deleteContentForward';
    if (!backward && !forward) return;
    if (backward && text[index - 1] !== '/' && !/\s/.test(input.value[start - 1] ?? '')) return;
    if (forward && text[index] !== '/' && !/\s/.test(input.value[start] ?? '')) return;
    event.preventDefault();
    let from = Math.max(0, index - 1), to = index;
    if (backward && text[index - 1] === '/') {
      from = Math.max(0, index - 2);
      to = index === text.length ? index : index - 1;
    } else if (forward) {
      from = text[index] === '/' && index + 1 < text.length ? index + 1 : index;
      to = from + 1;
    }
    input.value = text.slice(0, from) + text.slice(to);
    input.setSelectionRange(from, from);
    input.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: event.inputType }));
  }
  function edit(event: Event & {currentTarget: EventTarget & HTMLInputElement}) {
    const original = input.value;
    let next = compact(original);
    let end = compact(original.slice(0, input.selectionStart ?? original.length)).length;
    const atEnd = end === next.length;
    if (/^\d{4}-\d{2}-\d{2}$/.test(next)) next = format(next);
    else if (/^\d{8}$/.test(next)) next = next.slice(0, 2) + '/' + next.slice(2, 4) + '/' + next.slice(4);
    else if (atEnd && event instanceof InputEvent && event.inputType === 'insertText') {
      if (/^(?:\d{1,2}\/)?\d{2}$/.test(next)) next += '/';
      else if (next.endsWith('//')) next = next.slice(0, -1);
    }
    if (!/^\d{0,2}(?:\/\d{0,2}(?:\/\d{0,4})?)?$/.test(next)) {
      input.value = spaced(text);
      const previous = displayOffset(input.value, caret);
      input.setSelectionRange(previous, previous);
      return;
    }
    const display = spaced(next);
    if (display !== original) {
      input.value = display;
      end = displayOffset(display, atEnd ? next.length : end);
      input.setSelectionRange(end, end);
    }
    text = next;
    value = lastDate = toDate(text);
    validate();
    trackCaret();
    props.oninput?.(event);
  }
  $effect(() => {
    const external = value || '';
    if (external !== lastDate) {
      committed = lastDate = external;
      text = format(external);
    }
  });
  $effect(() => { if (input) validate(); });
  onMount(() => {
    ready = true;
    const form = input.form;
    const initial = lastDate;
    function submit(event: FormDataEvent) {
      if (input.name && !input.matches(':disabled') && event.formData.has(input.name))
        event.formData.set(input.name, lastDate);
    }
    function reset(event: Event) {
      queueMicrotask(() => {
        if (event.defaultPrevented || !input?.isConnected) return;
        value = committed = lastDate = initial;
        text = format(initial);
        input.value = spaced(text);
        validate();
      });
    }
    form?.addEventListener('formdata', submit);
    form?.addEventListener('reset', reset);
    return () => {
      form?.removeEventListener('formdata', submit);
      form?.removeEventListener('reset', reset);
    };
  });
</script>

<input {...props} bind:this={input} type={ready ? 'text' : 'date'} lang="pt-PT"
  class={['date-entry', props.class]} inputmode="numeric" maxlength={20}
  aria-describedby={[props['aria-describedby'],uid].filter(Boolean).join(' ')}
  value={ready ? spaced(text) : value} oninput={edit}
  onchange={event => {
    commit();
    props.onchange?.(event);
  }}
  onfocus={() => { focused = true; trackCaret(); }}
  onblur={() => { focused = false; commit(); if (lastDate) text = format(lastDate); }}
  onbeforeinput={beforeEdit} onkeydown={keydown}
  onselect={trackCaret} onkeyup={trackCaret} onclick={trackCaret} onpointerup={trackCaret}
/>
<span hidden id={uid}>Dia, mês e ano. Pode escrever os oito algarismos seguidos.</span>
{#if ready}
  <span class="entry-guide" aria-hidden="true">
    {#each names as name, index}
      {@const present = index < parts.length - 1 || !!parts[index]}
      <span class="hint" class:current={focused && index === section} class:painted={present}>{present ? parts[index] : name}</span>
      {#if index < 2}<span class="divider" class:painted={parts.length > index + 1}>{divider}</span>{/if}
    {/each}
  </span>
{/if}

<style>
  .date-entry, .entry-guide {
    font: 530 var(--crm-field-text-size)/1.5 var(--font-sans);
    font-variant-numeric: tabular-nums;
    letter-spacing: normal;
  }
  .date-entry { caret-color: var(--color-text); }
  .date-entry::selection { color: var(--color-bg-0); background: var(--color-text-muted); }
  .entry-guide {
    position: absolute;
    inset-inline-start: 13px;
    top: 50%;
    translate: 0 -50%;
    height: 1.5em;
    display: inline-flex;
    align-items: baseline;
    pointer-events: none;
    white-space: pre;
    text-transform: none;
  }
  .hint { color: var(--color-text-faint); }
  .hint.current { color: var(--color-text); }
  .painted { visibility: hidden; }
  .divider { color: var(--color-text-faint); }
  @media (prefers-reduced-motion: no-preference) {
    .hint { transition: color 100ms ease-out; }
  }
  @media (prefers-reduced-motion: reduce) {
    .hint { transition: none !important; }
  }
</style>
