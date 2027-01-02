<script lang="ts">
  import { brand } from '$lib/brand/config';
  import TaskForm from '$lib/components/task/TaskForm.svelte';
  import { taskReturn } from '../taskReturn.svelte';
  import type { PageData } from './$types';
  let { data }: { data: PageData } = $props();
  const back = taskReturn();
</script>

<svelte:head><title>Nova tarefa · {brand.name}</title></svelte:head>
<section class="task-composer">
  <h1>Nova tarefa</h1>
  {#key data.currentUser.id + ':' + (data.contactKey ?? data.noticeId ?? '')}
    <TaskForm
      creating
      initial={data.draft ?? {}}
      back={back()}
      vehicle={data.draft?.vehicle}
      contactKey={data.contactKey}
      users={data.users}
      currentUserId={data.currentUser?.id ?? null}
      submitLabel="Criar tarefa"
    />
  {/key}
</section>

<style>
  .task-composer {
    margin: 14px auto 42px;
    max-width: 980px;
    color: var(--color-text);
    letter-spacing: 0;
  }
  h1 {
    font: 740 clamp(29px, 3.8vw, 48px)/1.18 var(--font-display);
    letter-spacing: -0.03em;
    margin-bottom: 16px;
  }
</style>
