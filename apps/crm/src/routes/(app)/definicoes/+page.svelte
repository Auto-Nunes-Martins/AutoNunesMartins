<script lang="ts">
  import { numericField } from '$lib/forms/numericField';
  import { enhance } from '$lib/auth/enhance';
  import { toast } from 'svelte-sonner';
  import { crmPath } from '$lib/paths';
  import { ArrowUpRight, Moon, Palette, Settings as SettingsIcon, Sun } from 'lucide-svelte';
  import AccountProfile from '$lib/components/account/AccountProfile.svelte';
  import PageTitle from '$lib/components/brand/PageTitle.svelte';
  import Panel from '$lib/components/common/Panel.svelte';
  import PanelHeader from '$lib/components/brand/PanelHeader.svelte';
  import Button from '$lib/components/common/Button.svelte';
  import InlineNotice from '$lib/components/common/InlineNotice.svelte';
  import { theme } from '$lib/stores/theme';
  import type { PageData } from './$types';

  interface Props {
    data: PageData;
  }

  let { data }: Props = $props();
  let savingKey = $state<string | null>(null);
</script>

<svelte:head>
  <title>Definições · Auto Nunes Martins</title>
</svelte:head>

<section class="pt-8 pb-12 space-y-6">
  <div>
    <PageTitle text="Definições" size="lg" />
    <p
      class="mt-2 text-[13px] text-[var(--color-text-muted)]"
    >
      <span class="text-[var(--color-red)]">●</span>
      Preferências do painel e perfil do utilizador
    </p>
  </div>

  <!-- Appearance -->
  <Panel>
    <PanelHeader icon={Palette} title="Aparência" />
    <div class="p-5 flex flex-wrap items-center justify-between gap-4">
      <div class="min-w-0 flex-1">
        <div class="text-[14px] text-[var(--color-text)] mb-1">Tema</div>
        <div class="text-[12px] text-[var(--color-text-muted)]">
          Predefinido para escuro. A escolha fica guardada no navegador.
        </div>
      </div>
      <div class="flex items-center gap-2 flex-shrink-0">
        <button
          type="button"
          aria-pressed={$theme === 'light'}
          class:crm-secondary={$theme !== 'light'}
          onclick={() => theme.set('light')}
          class="inline-flex items-center gap-2 px-3 h-11 border text-[13px] font-medium transition-colors {$theme ===
          'light'
            ? 'border-[var(--color-red)] bg-[color-mix(in_oklab,var(--color-red)_15%,transparent)] text-[var(--color-red)]'
            : 'border-[var(--color-border)] text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:border-[var(--color-border-strong)]'}"
          style="border-radius: var(--radius-btn);"
        >
          <Sun class="h-3.5 w-3.5" />
          Claro
        </button>
        <button
          type="button"
          aria-pressed={$theme === 'dark'}
          class:crm-secondary={$theme !== 'dark'}
          onclick={() => theme.set('dark')}
          class="inline-flex items-center gap-2 px-3 h-11 border text-[13px] font-medium transition-colors {$theme ===
          'dark'
            ? 'border-[var(--color-red)] bg-[color-mix(in_oklab,var(--color-red)_15%,transparent)] text-[var(--color-red)]'
            : 'border-[var(--color-border)] text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:border-[var(--color-border-strong)]'}"
          style="border-radius: var(--radius-btn);"
        >
          <Moon class="h-3.5 w-3.5" />
          Escuro
        </button>
      </div>
    </div>
  </Panel>

  {#if data.currentUser?.role === 'ADMIN'}
  <a class="crm-secondary inline-flex items-center gap-2 px-4 py-3" href={crmPath('/equipa')}>Equipa e acessos <ArrowUpRight size={16}/></a>
  <Panel>
    <PanelHeader icon={SettingsIcon} title="Painel" />
    {#if data.error}
      <div class="p-4"><InlineNotice title={data.error} /></div>
    {:else if data.settings.length === 0}
      <div
        class="p-8 text-center text-[13px] text-[var(--color-text-muted)]"
      >
        Sem definições editáveis
      </div>
    {:else}
      <ul class="divide-y divide-[var(--color-border)]">
        {#each data.settings as setting (setting.key)}
          {@const isSaving = savingKey === setting.key}
          <li class="p-5">
            <form
              method="POST"
              action="?/updateSetting"
              use:enhance={() => {
                savingKey = setting.key;
                return async ({ result, update }) => {
                  try {
                    if (result.type === 'success') {
                      toast.success('Definição actualizada.');
                    } else if (result.type === 'failure') {
                      toast.error(
                        (result.data as { error?: string } | undefined)?.error ?? 'Falha.',
                      );
                    }
                    await update({ reset: false });
                  } finally {
                    savingKey = null;
                  }
                };
              }}
              class="flex items-end justify-between gap-4 flex-wrap"
            >
              <input type="hidden" name="key" value={setting.key} />
              <div class="min-w-0 flex-1">
                <label
                  class="block text-[14px] text-[var(--color-text)] mb-1"
                  for={`set-${setting.key}`}
                >
                  {setting.label}
                </label>
                <p class="text-[12px] text-[var(--color-text-muted)] max-w-prose">
                  {setting.description}
                </p>
              </div>
              <div class="flex items-center gap-2">
                <input
                  id={`set-${setting.key}`}
                  name="value"
                  type="text"
                  use:numericField={{ min: 1, max: 365 }}
                  inputmode="numeric"
                  required
                  value={setting.value}
                  class="h-10 w-28 px-3 bg-[var(--color-bg-1)] border border-[var(--color-border)] text-[14px] tabular-nums outline-none focus:border-[var(--color-red)]"
                  style="border-radius: var(--radius-btn);"
                />
                <Button variant="primary" size="sm" type="submit" loading={isSaving}>
                  Guardar
                </Button>
              </div>
            </form>
          </li>
        {/each}
      </ul>
    {/if}
  </Panel>

  {/if}
  <AccountProfile />
</section>
