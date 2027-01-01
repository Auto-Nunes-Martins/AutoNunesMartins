<script lang="ts">
  import { enhance } from '$lib/auth/enhance';
  import Button from '$lib/components/common/Button.svelte';
  import PageTitle from '$lib/components/brand/PageTitle.svelte';
  import type { PageProps } from './$types';
  let { data, form }: PageProps = $props();
  let saving = $state(false);
  const controls = [
    ['createVehicle', 'Adicionar viaturas', 'Criar uma ficha de entrada em stock.'],
    [
      'editCatalog',
      'Editar catálogo e publicar no site',
      'Gerir fichas existentes, fotografias, destaques e campanhas.',
    ],
    [
      'socialPublishing',
      'Publicar nas redes sociais',
      'Gerir os pedidos de publicação no Facebook.',
    ],
  ] as const;
</script>

<svelte:head><title>Permissões por perfil · Auto Nunes Martins</title></svelte:head>
<section class="policy pt-8">
  <header>
    <PageTitle text="Permissões" accent=" por perfil" />
    <p>As alterações aplicam-se a todas as pessoas com este perfil.</p>
  </header>
  {#each data.items as item (item.role)}
    <form
      method="POST"
      use:enhance={() => {
        saving = true;
        return async ({ update }) => {
          try {
            await update({ reset: false });
          } finally {
            saving = false;
          }
        };
      }}
    >
      <h2>{item.label}</h2>
      <input type="hidden" name="role" value={item.role} /><input
        type="hidden"
        name="revision"
        value={item.revision ?? ''}
      />
      {#each controls as [key, title, description]}
        <label
          ><span><strong>{title}</strong><small>{description}</small></span><span class="toggle"
            ><input type="checkbox" role="switch" name={key} checked={item.access[key]} /><i
              aria-hidden="true"
            ></i></span
          ></label
        >
      {/each}
      <label
        ><span
          ><strong>Hoje</strong><small
            >A vista pessoal inclui os pedidos, vendas, tarefas e atividade da pessoa.</small
          ></span
        >
        <select name="dashboard" value={item.access.dashboard}
          ><option value="personal">Pessoal</option><option value="off">Sem acesso a Hoje</option
          ></select
        >
      </label>
      <footer>
        {#if form?.message}<span role="status">{form.message}</span>{/if}<Button
          type="submit"
          loading={saving}>Guardar permissões</Button
        >
      </footer>
    </form>
  {/each}
</section>

<style>
  .policy {
    max-width: 780px;
    padding-bottom: 32px;
    margin-inline: auto;
    display: grid;
    gap: 24px;
  }
  form {
    padding: clamp(16px, 3vw, 32px);
    background: var(--color-bg-1);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-card);
  }
  h2 {
    font-size: 22px;
    font-weight: 650;
    margin-bottom: 12px;
  }
  label,
  footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    padding: 18px 0;
    border-top: 1px solid var(--color-border);
  }
  label {
    cursor: pointer;
  }
  label:hover {
    background: var(--color-bg-2);
  }
  strong,
  small {
    display: block;
  }
  small {
    color: var(--color-text-muted);
    margin-top: 4px;
  }
  header p {
    margin-top: 8px;
    color: var(--color-text-muted);
  }
  .toggle {
    position: relative;
    display: grid;
    align-items: center;
    width: 44px;
    min-height: 44px;
    flex: none;
  }
  .toggle input {
    position: absolute;
    inset: 0;
    opacity: 0;
    width: 100%;
    height: 100%;
    cursor: pointer;
  }
  .toggle i {
    display: block;
    width: 40px;
    height: 23px;
    border: 1px solid var(--color-border-strong);
    border-radius: 16px;
    background: var(--color-bg-2);
    pointer-events: none;
    transition: background 0.16s;
  }
  .toggle i::after {
    content: '';
    display: block;
    width: 15px;
    height: 15px;
    border-radius: 50%;
    margin: 3px;
    background: var(--color-text-muted);
    transition: transform 0.16s;
  }
  .toggle input:checked + i {
    background: var(--color-red);
    border-color: var(--color-red);
  }
  .toggle input:checked + i::after {
    background: white;
    transform: translateX(17px);
  }
  .toggle input:focus-visible + i {
    outline: 2px solid var(--color-text);
    outline-offset: 3px;
  }
  @media (prefers-reduced-motion: reduce) {
    .toggle i,
    .toggle i::after {
      transition: none;
    }
  }
  @media (max-width: 440px) {
    label:has(select) {
      align-items: flex-start;
      flex-direction: column;
    }
    select {
      width: 100%;
    }
  }
  select {
    padding: 8px;
    background: var(--color-bg-2);
    color: var(--color-text);
    border: 1px solid var(--color-border-strong);
    border-radius: var(--radius-btn);
  }
  footer {
    justify-content: flex-end;
    padding-bottom: 0;
  }
  footer span {
    margin-right: auto;
  }
  .toggle input:is(:focus-visible, :hover) + i {
    border-color: var(--color-text);
  }
  .toggle input:active + i::after {
    scale: 0.82;
  }
  @media (prefers-reduced-motion: no-preference) {
    .toggle i::after {
      transition:
        transform 0.16s,
        scale 0.1s;
    }
  }
  @media (max-width: 767px) {
    .policy {
      padding-top: 12px;
      gap: 12px;
    }
    form {
      background: transparent;
      border: 0;
      padding: 0;
    }
    form small {
      font-size: 13px;
      line-height: 1.45;
    }
    label {
      padding-block: 14px;
    }
  }
</style>
