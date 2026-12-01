<script lang="ts">
  import Skeleton from '$lib/components/common/Skeleton.svelte';

  interface Props {
    rows?: number;
  }

  let { rows = 6 }: Props = $props();
</script>

<div class="crm-list-stack md:hidden">
  {#each Array(rows) as _, i (i)}
    <div class="crm-list-card space-y-1.5">
      <div class="flex items-center gap-3">
        <Skeleton
          width="clamp(62px, 19.5vw, 82px)"
          height="clamp(41.33px, 13vw, 54.67px)"
          class="shrink-0"
        />
        <div class="min-w-0 flex-1 space-y-1">
          <Skeleton width="75%" height="14px" />
          <Skeleton width="60%" height="11px" />
          <Skeleton width="50%" height="11px" />
        </div>
        <div class="w-11 shrink-0" aria-hidden="true"></div>
      </div>
      <Skeleton width="140px" height="22px" />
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
          Viatura
        </th>
        <th
          class="text-left px-4 py-3 crm-field-caption"
        >
          Ano
        </th>
        <th
          class="text-right px-4 py-3 crm-field-caption"
        >
          Km
        </th>
        <th
          class="text-right px-4 py-3 crm-field-caption"
        >
          Aquisição
        </th>
        <th
          class="text-right px-4 py-3 crm-field-caption"
        >
          PVP
        </th>
        <th
          class="text-left px-4 py-3 crm-field-caption"
        >
          Estado
        </th>
        <th class="w-10"></th>
      </tr>
    </thead>
    <tbody>
      {#each Array(rows) as _, i (i)}
        <tr>
          <td class="px-4 py-3">
            <div class="flex items-center gap-3">
              <Skeleton width="96px" height="64px" class="shrink-0" />
              <div class="flex flex-col gap-1.5 min-w-0 flex-1">
                <Skeleton width="60%" height="14px" />
                <Skeleton width="45%" height="10px" />
              </div>
            </div>
          </td>
          <td class="px-4 py-3"><Skeleton width="40px" height="12px" /></td>
          <td class="px-4 py-3 text-right"><Skeleton width="60px" height="12px" /></td>
          <td class="px-4 py-3 text-right"><Skeleton width="70px" height="12px" /></td>
          <td class="px-4 py-3 text-right"><Skeleton width="80px" height="14px" /></td>
          <td class="px-4 py-3"><Skeleton width="80px" height="20px" /></td>
          <td class="px-4 py-3"><Skeleton width="16px" height="16px" /></td>
        </tr>
      {/each}
    </tbody>
  </table>
</div>
