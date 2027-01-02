<script lang="ts">
  import TaskDialog from '$lib/components/task/TaskDialog.svelte';
  import type { OpportunityUser } from '@anm/types';
  let {
    revision,
    appointments = false,
    title,
    vehicleLabel,
    assigneeId,
    users,
    onclose,
  }: {
    revision: number;
    appointments?: boolean;
    title: string;
    vehicleLabel?: string | null;
    assigneeId: string;
    users: OpportunityUser[];
    onclose: (saved: boolean) => void;
  } = $props();
</script>

<TaskDialog
  initial={{ title, assigneeId }}
  {appointments}
  {vehicleLabel}
  {users}
  {onclose}
  formAction=""
>
  {#snippet fields()}
    <input type="hidden" name="action" value="task" />
    <input type="hidden" name="revision" value={revision} />
  {/snippet}
</TaskDialog>
