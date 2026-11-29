<script lang="ts">
  import { untrack } from 'svelte';
  import { ClipboardList } from 'lucide-svelte';
  import { crmPath } from '$lib/paths';
  import { enhance } from '$lib/auth/enhance';
  import DateInput from '$lib/components/common/DateInput.svelte';
  import Button from '$lib/components/common/Button.svelte';

  let { documents, vehicle, deliveryDate, taskId, created, error }: { documents: string[]; vehicle: string; deliveryDate: string|null; taskId: string|null; created: boolean; error?: string } = $props();
  const today = new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Lisbon'}).format(new Date());
  const initialDue = untrack(() => deliveryDate?.slice(0,10) ?? '');
  let due = $state(initialDue >= today ? initialDue : '');
  let customReminder = $state('');
  let previousDay = $derived(due ? new Date(Date.parse(due + 'T00:00:00Z') - 86400000).toISOString().slice(0,10) : '');
  let mode = $state<'previous'|'custom'|'none'>(untrack(() => previousDay >= today ? 'previous' : 'none'));
  $effect(() => { if (mode === 'previous' && previousDay < today) mode = 'none'; });
  let pending = $state(false);
</script>

<section id="documentos" class="doc-card" aria-labelledby="followup-heading">
  <div class="heading"><ClipboardList size={21} aria-hidden="true"/><div><h2 id="followup-heading">Documentos da venda</h2><p>{vehicle}</p></div></div>
  {#if documents.length}<ul>{#each documents as doc (doc)}<li>{doc}</li>{/each}</ul>{/if}
  {#if created}
    {#if taskId}<Button variant="outline" size="sm" href={crmPath('/tarefas/' + taskId + '/editar')}>Ver tarefa</Button>{:else}<p>Tarefa criada</p>{/if}
  {:else}
    <form method="POST" action="?/documentTask" use:enhance={({cancel})=>{
      if(pending){cancel();return;} pending=true;
      return async ({update})=>{try{await update({reset:false});}finally{pending=false;}};
    }}>
      <label>Prazo<DateInput name="dueDate" required bind:value={due}/></label>
      <label>Lembrete<select bind:value={mode}>
        {#if previousDay >= today}<option value="previous">Na véspera do prazo</option>{/if}
        <option value="custom">Escolher data</option><option value="none">Sem lembrete</option>
      </select></label>
      {#if mode === 'custom'}
        <label>Data do lembrete<DateInput name="reminderDate" required max={due || undefined} bind:value={customReminder}/></label>
      {:else if mode === 'previous' && previousDay >= today}
        <input type="hidden" name="reminderDate" value={previousDay}/>
      {/if}
      {#if error}<p role="alert">{error}</p>{/if}
      <div class="save"><Button type="submit" size="sm" loading={pending} disabled={pending}>Criar tarefa</Button></div>
    </form>
  {/if}
</section>

<style>
  .doc-card { display:grid; gap:.85rem; padding:clamp(1rem,2vw,1.5rem); border:1px solid var(--color-border); border-inline-start:3px solid var(--color-warning); border-radius:var(--radius-card); background:var(--color-bg-elevated); scroll-margin-top:5rem; }
  .heading { display:flex; align-items:center; gap:.7rem; }
  .heading :global(svg) { color:var(--color-warning); }
  h2 { font:italic 700 1.2rem var(--font-display); }
  p { font-size:.85rem; color:var(--color-text-muted); }
  ul { display:flex; gap:.45rem; flex-wrap:wrap; }
  li { border:1px solid var(--color-border); border-radius:.4rem; padding:.15rem .55rem; font-size:.78rem; }
  form { display:flex; align-items:end; flex-wrap:wrap; gap:.7rem; }
  label { display:grid; gap:.3rem; font-size:.8rem; min-width:10rem; flex:0 1 12rem; }
  label :global(input), select { color:var(--color-text); background:var(--color-bg-0); border:1px solid var(--color-border); border-radius:var(--radius-btn); padding:.5rem; min-height:42px; width:100%; }
  [role=alert] { color:var(--color-danger); }
  @media(max-width:520px){label { flex:1 1 9rem; min-width:0; } .save { flex-basis:100%; }}
</style>
