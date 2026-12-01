<script lang="ts">
  import Skeleton from '$lib/components/common/Skeleton.svelte';

  interface Props {
    rows?: number;
  }

  let { rows = 6 }: Props = $props();
</script>

<div class="crm-list-stack md:hidden">
  {#each Array(rows) as _, i (i)}
    <div class="crm-list-card flex items-center gap-2">
      <Skeleton width="36px" height="36px" class="shrink-0" />
      <div class="min-w-0 flex-1 space-y-1">
        <Skeleton width="75%" height="14px" />
        <Skeleton width="60%" height="11px" />
        <Skeleton width="50%" height="11px" />
      </div>
      <Skeleton width="44px" height="44px" class="shrink-0" />
    </div>
  {/each}
</div>

<div class="crm-list-scroll hidden md:block overflow-x-auto">
  <table class="crm-table crm-list-table w-full text-[13px]">
    <thead>
      <tr>
        <th
          class="text-left px-4 py-3 crm-field-caption"
        >
          Cliente
        </th>
        <th
          class="text-left px-4 py-3 crm-field-caption"
        >
          NIF
        </th>
        <th
          class="text-left px-4 py-3 crm-field-caption"
        >
          Contacto
        </th>
        <th
          class="text-right px-4 py-3 crm-field-caption"
        >
          Compras
        </th>
        <th
          class="text-right px-4 py-3 crm-field-caption"
        >
          Último contacto
        </th>
        <th class="w-10"></th>
      </tr>
    </thead>
    <tbody>
      {#each Array(rows) as _, i (i)}
        <tr>
          <td class="px-4 py-3">
            <div class="flex items-center gap-3">
              <Skeleton width="40px" height="40px" />
              <div class="flex flex-col gap-1.5 min-w-0 flex-1">
                <Skeleton width="55%" height="14px" />
                <Skeleton width="70%" height="10px" />
              </div>
            </div>
          </td>
          <td class="px-4 py-3"><Skeleton width="70px" height="12px" /></td>
          <td class="px-4 py-3">
            <div class="flex flex-col gap-1.5">
              <Skeleton width="100px" height="12px" />
              <Skeleton width="120px" height="10px" />
            </div>
          </td>
          <td class="px-4 py-3 text-right"><Skeleton width="24px" height="18px" /></td>
          <td class="px-4 py-3 text-right"><Skeleton width="70px" height="12px" /></td>
          <td class="px-4 py-3"><Skeleton width="16px" height="16px" /></td>
        </tr>
      {/each}
    </tbody>
  </table>
</div>
