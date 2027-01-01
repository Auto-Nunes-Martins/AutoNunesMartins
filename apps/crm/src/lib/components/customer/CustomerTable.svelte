<script lang="ts">
  import { crmPath } from '$lib/paths';
  import { linkedRow } from '$lib/lists/linkedRow';
  import { Phone, Mail, FileText } from 'lucide-svelte';
  import RowActions from '$lib/components/common/RowActions.svelte';
  import { formatDate } from '$lib/utils/format';
  import type { CustomerListItem } from '$lib/server/customers';

  interface Props {
    items: CustomerListItem[];
  }

  let { items }: Props = $props();

  function actionsFor(customer: CustomerListItem) {
    return [
      { label: 'Ver ficha', href: crmPath(`/clientes/${customer.id}`), icon: FileText },
      ...(customer.phone
        ? [{ label: 'Ligar', href: `tel:${customer.phone.replace(/\s/g, '')}`, icon: Phone }]
        : []),
      ...(customer.email
        ? [{ label: 'Enviar email', href: `mailto:${customer.email}`, icon: Mail }]
        : []),
    ];
  }
</script>

{#snippet rowActions(c: CustomerListItem, compact = false)}
  <RowActions
    label={c.name}
    editHref={crmPath(`/clientes/${c.id}/editar`)}
    actions={actionsFor(c)}
    {compact}
  />
{/snippet}

<div class="crm-list-stack md:hidden">
  {#each items as c (c.id)}
    <article use:linkedRow class="crm-list-card linked-row flex items-center gap-2">
      <a
        href={crmPath('/clientes/' + c.id)}
        class="row-link flex flex-1 min-w-0 items-center gap-2"
      >
        <div class="contact-summary">
          <strong class="crm-list-title">{c.name}</strong>
          <p>{c.phone || c.email || 'Sem contacto'} · NIF {c.nif}</p>
          <small
            >{c._count.sales === 0
              ? 'Sem compras'
              : c._count.sales === 1
                ? '1 compra'
                : c._count.sales + ' compras'}{#if c.lastContactDate}
              · Último contacto {formatDate(c.lastContactDate)}{/if}</small
          >
        </div>
      </a>
      {#if c.phone}<a
          class="direct-call"
          href={'tel:' + c.phone.replace(/[^+\d]/g, '')}
          aria-label={'Ligar a ' + c.name}><Phone size={18} /></a
        >{/if}
      <div>
        {@render rowActions(c, true)}
      </div>
    </article>
  {/each}
</div>

<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div
  class="crm-list-scroll hidden md:block overflow-x-auto"
  tabindex="0"
  role="region"
  aria-label="Clientes — tabela com deslocamento horizontal"
>
  <table class="crm-table crm-list-table w-full text-[13px]">
    <thead>
      <tr>
        <th class="text-left px-4 py-3 crm-field-caption"> Cliente </th>
        <th class="text-left px-4 py-3 crm-field-caption"> NIF </th>
        <th class="text-left px-4 py-3 crm-field-caption"> Contacto </th>
        <th class="text-right px-4 py-3 crm-field-caption"> Compras </th>
        <th class="text-right px-4 py-3 crm-field-caption"> Último contacto </th>
        <th class="w-36 px-4 py-3 text-right crm-field-caption">Ações</th>
      </tr>
    </thead>
    <tbody>
      {#each items as c (c.id)}
        <tr use:linkedRow class="linked-row">
          <td class="px-4 py-3">
            <a href={crmPath(`/clientes/${c.id}`)} class="row-link flex items-center gap-3">
              <div class="min-w-0">
                <div class="crm-list-title truncate">
                  {c.name}
                </div>
                {#if c.address}
                  <div class="text-[11px] text-[var(--color-text-faint)] truncate max-w-[280px]">
                    {c.address}
                  </div>
                {/if}
              </div>
            </a>
          </td>
          <td class="px-4 py-3 num-value text-[12.5px]">{c.nif}</td>
          <td class="px-4 py-3">
            <div class="flex flex-col gap-0.5">
              <a
                href={`tel:${c.phone.replace(/\s/g, '')}`}
                class="contact-link flex items-center gap-1.5 text-[12px]"
                aria-label={`Ligar para ${c.name}: ${c.phone}`}
              >
                <Phone class="h-3 w-3 text-[var(--color-text-faint)]" />
                <span class="font-mono">{c.phone}</span>
              </a>
              {#if c.email}
                <a
                  href={`mailto:${c.email}`}
                  class="contact-link flex items-center gap-1.5 text-[12px] text-[var(--color-text-muted)]"
                  aria-label={`Enviar email a ${c.name}: ${c.email}`}
                >
                  <Mail class="h-3 w-3 text-[var(--color-text-faint)]" />
                  {c.email}
                </a>
              {/if}
            </div>
          </td>
          <td class="px-4 py-3 text-right">
            <span class="num-value text-[14px]">
              {c._count.sales}
            </span>
          </td>
          <td class="px-4 py-3 tabular-nums text-[12px] text-right text-[var(--color-text-muted)]">
            {c.lastContactDate ? formatDate(c.lastContactDate) : '—'}
          </td>
          <td class="px-4 py-3 text-right">
            {@render rowActions(c)}
          </td>
        </tr>
      {/each}
    </tbody>
  </table>
</div>

<style>
  .contact-summary {
    display: grid;
    gap: 4px;
    overflow-wrap: anywhere;
    line-height: 1.35;
  }
  .contact-summary p,
  .contact-summary small {
    font-size: 12px;
    color: var(--color-text-muted);
  }
  .direct-call {
    flex: none;
    display: grid;
    place-items: center;
    min-height: 44px;
    width: 44px;
    background: var(--color-bg-2);
    border-radius: 50%;
  }
  .direct-call:is(:hover, :focus-visible) {
    background: var(--color-interaction-active);
    color: var(--color-red-soft);
  }
</style>
