<script lang="ts">
  import ItalicHero from '$lib/components/brand/ItalicHero.svelte';
  import Panel from '$lib/components/common/Panel.svelte';
  import TaskForm from '$lib/components/task/TaskForm.svelte';
  import type { PageData } from './$types';

  interface Props {
    data: PageData;
  }

  let { data }: Props = $props();
</script>

<svelte:head>
  <title>Nova Tarefa · Auto Nunes Martins</title>
</svelte:head>

<section class="crm-form-page pt-8 pb-12 space-y-6">
  <div>
    <ItalicHero text="Nova" accent=" Tarefa" size="lg" />
  </div>

  <Panel>
    <div class="p-6">
      {#key data.contactKey ?? data.noticeId}
        <TaskForm
          creating
          initial={data.draft ?? {}}
          vehicle={data.draft?.vehicle}
          contactKey={data.contactKey}
          users={data.users}
          currentUserId={data.currentUser?.id ?? null}
          submitLabel="Criar Tarefa"
        />
      {/key}
    </div>
  </Panel>
</section>
