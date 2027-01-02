<script lang="ts">
  import { Trash2 } from 'lucide-svelte';
  import { enhance } from '$lib/auth/enhance';
  import { toast } from 'svelte-sonner';
  import { brand } from '$lib/brand/config';
  import { crmPath } from '$lib/paths';
  import Portrait from '$lib/components/common/Portrait.svelte';
  import CustomerForm from '$lib/components/customer/CustomerForm.svelte';
  import type { PageData } from './$types';

  interface Props {
    data: PageData;
  }

  let { data }: Props = $props();
  const c = $derived(data.customer);

  const initial = $derived({
    name: c.name,
    phone: c.phone,
    email: c.email ?? '',
    address: c.address ?? '',
    nif: c.nif,
    notes: c.notes ?? '',
  });

  let deleting = $state(false);
</script>

<svelte:head>
  <title>Editar {c.name} · {brand.name}</title>
</svelte:head>

<section class="edit-person">
  <header>
    <Portrait name={c.name} size={49} priority />
    <div>
      <p>Editar cliente</p>
      <h1>{c.name}</h1>
    </div>
  </header>
  <CustomerForm
    {initial}
    back={crmPath('/clientes/' + c.id)}
    editing
    submitLabel="Guardar alterações"
  >
    {#snippet extraActions()}
      <form
        method="POST"
        action="?/delete"
        use:enhance={({ cancel }) => {
          if (!window.confirm(`Eliminar definitivamente ${c.name}?`)) {
            cancel();
            return;
          }
          deleting = true;
          return async ({ result, update }) => {
            try {
              if (result.type === 'redirect') {
                toast.success('Cliente eliminado.');
              } else if (result.type === 'failure') {
                toast.error((result.data as { error?: string } | undefined)?.error ?? 'Falha.');
              }
              await update({ reset: false });
            } finally {
              deleting = false;
            }
          };
        }}
      >
        <button type="submit" disabled={deleting} class="remove">
          <Trash2 size={16} aria-hidden="true" />
          Eliminar cliente
        </button>
      </form>
    {/snippet}
  </CustomerForm>
</section>

<style>
  .edit-person {
    max-width: 976px;
    margin: 12px auto 40px;
    color: var(--color-text);
    letter-spacing: 0;
  }
  header {
    display: flex;
    align-items: center;
    gap: 14px;
    margin-bottom: 20px;
    overflow-wrap: anywhere;
  }
  h1 {
    font: 740 clamp(25px, 3.55vw, 43px)/1.2 var(--font-display);
    letter-spacing: -0.03em;
  }
  header p {
    font: 600 13px/1.45 var(--font-sans);
    color: var(--color-text-muted);
  }
  .remove {
    display: inline-flex;
    min-height: 44px;
    align-items: center;
    gap: 8px;
    font-size: 13px;
    font-weight: 650;
    color: var(--color-danger);
    padding-inline: 10px;
    border-radius: 22px;
  }
  .remove:focus-visible {
    outline: 2px solid var(--brand-focus);
  }
  .remove:global([data-crm-press]) {
    background: color-mix(in srgb, var(--color-danger) 19%, transparent);
  }
  @media (hover: hover) and (pointer: fine) {
    .remove:hover {
      background: color-mix(in srgb, var(--color-danger) 12%, transparent);
    }
  }
</style>
