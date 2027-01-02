<script lang="ts">
  import { onMount } from 'svelte';
  import type { HTMLInputAttributes } from 'svelte/elements';
  import { displayNumber, normalizeDecimal, numericError, readNumber } from '$lib/forms/numericField';

  const units = { '€': 'euros', km: 'quilómetros', 'cm³': 'centímetros cúbicos', cv: 'cavalos-vapor', dias: 'dias' };
  type Props = Omit<HTMLInputAttributes, 'value' | 'min' | 'max' | 'type' | 'oninput'> & {
    value?: string | number | null;
    unit?: keyof typeof units;
    group?: boolean;
    min?: number;
    max?: number;
    onvalue?: (value: string, input: HTMLInputElement) => void;
  };
  // This Svelte component forwards native input attributes. Only the linter compiles it as a custom element.
  // svelte-ignore custom_element_props_identifier
  let { value = $bindable(), unit, group = true, min, max, onvalue,
    inputmode = unit === '€' ? 'decimal' : 'numeric', 'aria-describedby': description,
    ...attrs }: Props = $props();
  const uid = $props.id();
  let input: HTMLInputElement;
  let ready = $state(false);
  const decimal = $derived(inputmode === 'decimal');
  const canonical = $derived(normalizeDecimal(String(value ?? '')));
  const display = $derived(ready ? displayNumber(canonical, group) : canonical);
  let selection = [0, 0];

  function beforeEdit(event: InputEvent) {
    const start = input.selectionStart ?? 0, end = input.selectionEnd ?? start;
    selection = [start, end];
    if (event.inputType === 'insertText' && event.data && /[^\d.,]/.test(event.data)) {
      event.preventDefault();
    } else if (start === end) {
      const backward = event.inputType === 'deleteContentBackward' && input.value[start - 1] === '\u00a0';
      const forward = event.inputType === 'deleteContentForward' && input.value[start] === '\u00a0';
      if (backward || forward) {
        event.preventDefault();
        input.setRangeText('', backward ? start - 2 : start, forward ? start + 2 : start, 'start');
        input.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: event.inputType }));
      }
    }
  }

  function edited() {
    const text = input.value;
    const raw = readNumber(text, decimal);
    if (raw === null) {
      input.value = display;
      input.setSelectionRange(selection[0]!, selection[1]!);
      return;
    }
    const next = displayNumber(raw, group);
    if (next !== text) {
      // Digits to the right of the caret survive regrouping and insertion of a leading zero.
      const after = normalizeDecimal(text.slice(input.selectionStart ?? text.length)).length;
      let caret = next.length, remaining = after;
      while (caret && remaining) if (next[--caret] !== '\u00a0') remaining--;
      input.value = next;
      input.setSelectionRange(caret, caret);
    }
    value = raw;
    input.setCustomValidity(numericError(raw, min, max, decimal));
    onvalue?.(raw, input);
  }

  function paste(event: ClipboardEvent) {
    if (!event.clipboardData) return;
    const text = event.clipboardData.getData('text/plain');
    const pasted = readNumber(text.trim(), decimal, true);
    if (pasted === null) { event.preventDefault(); return; }
    const start = input.selectionStart ?? 0, end = input.selectionEnd ?? start;
    // A pasted decimal fragment after an integer supplies the fraction of that integer.
    const insert = start && /^[.,]/.test(text.trim()) ? pasted.replace(/^0\./, ',') : displayNumber(pasted, false);
    if (readNumber(input.value.slice(0, start) + insert + input.value.slice(end), decimal) === null) {
      event.preventDefault();
      return;
    }
    // Let the browser retain its native edit/undo history for ordinary clipboard text.
    if (insert === text) return;
    event.preventDefault();
    input.setRangeText(insert, start, end, 'end');
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }

  $effect(() => { input.setCustomValidity(numericError(canonical, min, max, decimal)); });
  onMount(() => {
    ready = true;
    const form = input.form;
    const resetValue = canonical;
    function submit(event: FormDataEvent) {
      if (input.name && !input.matches(':disabled') && event.formData.has(input.name))
        event.formData.set(input.name, normalizeDecimal(input.value));
    }
    function reset(event: Event) {
      queueMicrotask(() => {
        if (event.defaultPrevented || !input?.isConnected) return;
        value = resetValue;
        input.value = displayNumber(resetValue, group);
        input.setCustomValidity(numericError(resetValue, min, max, decimal));
        onvalue?.(resetValue, input);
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

<span class="crm-number-control" class:with-unit={unit}>
  <input {...attrs} bind:this={input} type="text" {inputmode} value={display}
    aria-describedby={[description, unit && uid].filter(Boolean).join(' ') || undefined}
    onbeforeinput={beforeEdit} oninput={edited} onpaste={paste} />
  {#if unit}
    {@const singularDay=unit==='dias'&&Number(canonical)===1}
    <span class="unit" aria-hidden="true">{singularDay?'dia':unit}</span>
    <span id={uid} hidden>{singularDay?'dia':units[unit]}</span>
  {/if}
</span>

<style>
  .crm-number-control { display: grid; align-items: center; position: relative; min-width: 0; max-width: 100%; }
  input { grid-area: 1 / 1; min-width: 0; width: 100%; font-variant-numeric: tabular-nums; }
  .with-unit input { padding-inline-end: 3.2em !important; }
  .unit { grid-area: 1 / 1; justify-self: end; position: relative; margin-inline-end: 12px; pointer-events: none;
    color: var(--color-text-muted); font: 500 12px/1 var(--font-sans); }
</style>
