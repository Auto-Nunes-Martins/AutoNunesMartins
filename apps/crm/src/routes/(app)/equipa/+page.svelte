<script lang="ts">
  import { fade, slide } from 'svelte/transition';
  import { prefersReducedMotion } from 'svelte/motion';
  import {
    Search,
    ChevronDown,
    ShieldCheck,
    KeyRound,
    UsersRound,
    UserPlus,
    X,
    Check,
  } from 'lucide-svelte';
  import { enhance } from '$lib/auth/enhance';
  import StaffAvatar from '$lib/components/common/StaffAvatar.svelte';
  import CollectionTitle from '$lib/components/common/CollectionTitle.svelte';
  import { brand } from '$lib/brand/config';
  import { selectionTrack } from '$lib/interactions/selectionTrack';
  import '$lib/styles/administration.css';
  import { crmPath } from '$lib/paths';
  import type { PageProps } from './$types';

  let { data, form }: PageProps = $props();
  let query = $state('');
  let view = $state('Ativos');
  let permissionsOpen = $state(false);
  const permissions = $derived([
    ['Clientes, vendas e tarefas', true],
    ['Consulta de stock e financeiro', true],
    ['Adicionar viaturas', data.policy?.createVehicle],
    ['Editar catálogo', data.policy?.editCatalog],
    ['Publicar nas redes sociais', data.policy?.socialPublishing],
    ['Hoje · agenda pessoal', data.policy ? data.policy.dashboard === 'personal' : undefined],
    ['Definições gerais do stand', false],
    ['Equipa, perfis e desempenho', false],
  ] as const);
  let selected = $state<string | null>(null);
  let saving = $state(false);
  let removing = $state(false);
  let confirming = $state(false);
  let search: HTMLInputElement;
  const motion = $derived(prefersReducedMotion.current ? 0 : 185);
  let chosen = $state('MANAGER');
  const label = { ADMIN: 'Administrador', MANAGER: 'Gerente' };
  const clean = (value: string) =>
    value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
  const active = $derived(data.items.filter((person) => !person.deactivatedAt));
  const admins = $derived(active.filter((person) => person.role === 'ADMIN').length);
  const filtered = $derived(
    data.items.filter(
      (person) =>
        (view === 'Ativos' ? !person.deactivatedAt : !!person.deactivatedAt) &&
        clean(person.name + ' ' + person.email + ' ' + label[person.role]).includes(clean(query)),
    ),
  );
  const date = new Intl.DateTimeFormat('pt-PT', { day: 'numeric', month: 'long', year: 'numeric' });
  function closeMember() {
    selected = null;
    confirming = false;
  }
</script>

<svelte:head><title>Equipa e acessos · {brand.name}</title></svelte:head>
<div class="admin-page people crm-entry">
  <header>
    <div class="page-title"><CollectionTitle title="Equipa" /></div>
    <div class="summary">
      <span>{active.length} {active.length === 1 ? 'membro ativo' : 'membros ativos'}</span>
      <span>{admins} {admins === 1 ? 'administrador' : 'administradores'}</span>
    </div>
    <div class="tools">
      <a class="config" aria-label="Configurar permissões" href={crmPath('/equipa/permissoes')}>
        <KeyRound size={17} aria-hidden="true" />
        <span><span class="config-verb">Configurar&nbsp;</span>permissões</span>
      </a>
      <a
        class="invite"
        class:local={!!data.accountNotice}
        aria-label={data.accountNotice ? 'Convites e contas de demonstração' : 'Adicionar pessoa'}
        href={crmPath('/equipa/adicionar')}
      >
        <UserPlus size={18} aria-hidden="true" />
        {#if data.accountNotice}Convites{:else}<span
            >Adicionar<span class="person-noun">&nbsp;pessoa</span></span
          >{/if}
      </a>
    </div>
  </header>
  <section class="directory" aria-label="Diretório de pessoas">
    <div class="bar">
      <div class="search-field">
        <Search size={17} aria-hidden="true" />
        <input
          bind:this={search}
          type="search"
          aria-label="Pesquisar na equipa"
          placeholder="Nome ou email"
          bind:value={query}
        />
        {#if query}<button
            type="button"
            aria-label="Limpar pesquisa"
            onclick={() => {
              query = '';
              search.focus();
            }}><X size={17} /></button
          >{/if}
      </div>
      <div
        class="switch crm-switch crm-mode"
        use:selectionTrack
        aria-label="Estado do perfil"
        role="group"
      >
        {#each ['Ativos', 'Desativados'] as option, i}
          <button
            type="button"
            aria-pressed={view === option}
            onclick={() => {
              if (view !== option) {
                view = option;
                closeMember();
              }
            }}
            >{option}<span aria-hidden="true"
              >{i ? data.items.length - active.length : active.length}</span
            ></button
          >
        {/each}
      </div>
      <button
        class="compare"
        type="button"
        aria-expanded={permissionsOpen}
        aria-controls="roles-table"
        onclick={() => (permissionsOpen = !permissionsOpen)}
        ><span>Comparar perfis</span><ChevronDown size={16} /></button
      >
    </div>
    {#if permissionsOpen}
      <div id="roles-table" class="permissions" transition:slide={{ duration: motion }}>
        <table>
          <caption class="sr-only">Permissões por perfil</caption><thead
            ><tr
              ><th scope="col">Permissões</th><th scope="col">Admin<span>istrador</span></th><th
                scope="col">Gerente</th
              ></tr
            ></thead
          >
          <tbody
            >{#each permissions as [name, manager]}<tr
                ><th scope="row">{name}</th><td><Check size={16} aria-label="Permitido" /></td><td
                  >{#if manager === undefined}Por confirmar{:else if manager}<Check
                      size={16}
                      aria-label="Permitido"
                    />{:else}<span aria-label="Reservado">—</span>{/if}</td
                ></tr
              >{/each}</tbody
          >
        </table>
      </div>
    {/if}

    {#if form && 'removed' in form && form.removed}<p class="result" role="status">
        {form.message}
      </p>{/if}
    <span class="sr-only" role="status"
      >{filtered.length} {filtered.length === 1 ? 'pessoa' : 'pessoas'}</span
    >
    {#if filtered.length}
      <div class="head grid-row" aria-hidden="true">
        <span>Nome e email</span><span>Perfil</span><span class="since">No CRM desde</span>
        <span class="stats"
          ><strong>Últimos 30 dias</strong><span>Vendas<br />registadas</span><span
            >Viaturas<br />adicionadas</span
          ><span>Tarefas<br />concluídas</span></span
        >
      </div>
      <div class="roster">
        {#each filtered as person (person.id)}
          {@const open = selected === person.id}
          {@const own = person.id === data.currentUser.id}
          {@const editable = !person.deactivatedAt && !own}
          <article class:open>
            <button
              class="person grid-row"
              type="button"
              aria-controls={open ? 'member-' + person.id : undefined}
              aria-expanded={open}
              onclick={() => {
                selected = open ? null : person.id;
                chosen = person.role;
                confirming = false;
              }}
            >
              <span class="identity">
                <StaffAvatar name={person.name} imageUrl={person.imageUrl} size={42} />
                <span
                  ><strong
                    >{person.name}{#if own}<span class="own">Eu</span>{/if}</strong
                  ><span class="email">{person.email}</span></span
                >
              </span>
              <span class="role"
                >{#if person.role === 'ADMIN'}<ShieldCheck size={16} />{:else}<UsersRound
                    size={16}
                  />{/if}{label[person.role]}</span
              >
              <span class="since"
                ><span class="sr-only">No CRM desde </span>{date.format(
                  new Date(person.createdAt),
                )}</span
              >
              <span class="stats">
                <span
                  >{person.sales}<span class="sr-only">
                    vendas registadas nos últimos 30 dias</span
                  ></span
                >
                <span
                  >{person.vehicles}<span class="sr-only">
                    viaturas adicionadas nos últimos 30 dias</span
                  ></span
                >
                <span
                  >{person.completions}<span class="sr-only">
                    tarefas concluídas nos últimos 30 dias</span
                  ></span
                >
              </span>
              <ChevronDown size={17} class="chevron" />
            </button>
            {#if open}
              <div
                class="inside"
                id={'member-' + person.id}
                transition:slide={{ duration: motion }}
              >
                <div class="details">
                  <section class="access">
                    <a
                      class="work-link"
                      href={crmPath('/atividade?actorId=' + encodeURIComponent(person.id))}
                      >Ver atividade</a
                    >
                    {#if !person.deactivatedAt}
                      <a
                        class="work-link"
                        href={crmPath(
                          '/oportunidades?filtro=abertas&responsavel=' +
                            encodeURIComponent(person.id),
                        )}>Pedidos a cargo</a
                      >
                    {/if}
                    <h2>
                      {editable ? 'Alterar perfil' : own ? 'A sua conta' : 'Perfil desativado'}
                    </h2>
                    <p>
                      {person.deactivatedAt
                        ? 'Acesso desativado em ' +
                          date.format(new Date(person.deactivatedAt)) +
                          '.'
                        : person.role === 'ADMIN'
                          ? 'Pode gerir a equipa, os acessos e as definições do stand.'
                          : 'Pode trabalhar com clientes, vendas e tarefas do stand.'}
                    </p>
                    {#if !person.deactivatedAt && person.id !== data.currentUser.id}
                      <form
                        method="POST"
                        action="?/role"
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
                        <input type="hidden" name="id" value={person.id} /><input
                          type="hidden"
                          name="previous"
                          value={person.role}
                        />
                        <select
                          disabled={saving}
                          aria-label={'Perfil de ' + person.name}
                          name="role"
                          bind:value={chosen}
                          ><option value="MANAGER">Gerente</option><option value="ADMIN"
                            >Administrador</option
                          ></select
                        >
                        <button class="save" disabled={saving || chosen === person.role}
                          >{saving ? 'A guardar…' : 'Guardar'}</button
                        >
                      </form>

                      {#if chosen !== person.role}<small class="impact" role="status"
                          >{chosen === 'ADMIN'
                            ? 'Ao guardar, esta pessoa poderá gerir a equipa e os acessos.'
                            : 'Ao guardar, esta pessoa perde o acesso à administração.'}</small
                        >{/if}
                      {#if form && 'id' in form && form.id === person.id && !saving && !('removed' in form)}<p
                          role="status"
                        >
                          {form.message}
                        </p>{/if}
                    {/if}
                  </section>
                  <section class="activity">
                    <h2>Atividade <span>Últimos 30 dias</span></h2>
                    <dl>
                      <div>
                        <dt>Vendas registadas</dt>
                        <dd>{person.sales}</dd>
                      </div>
                      <div>
                        <dt>Viaturas adicionadas</dt>
                        <dd>{person.vehicles}</dd>
                      </div>
                      <div>
                        <dt>Tarefas concluídas</dt>
                        <dd>{person.completions}</dd>
                      </div>
                    </dl>
                    <p class="joined">No CRM desde {date.format(new Date(person.createdAt))}</p>
                  </section>
                </div>
                {#if editable && person.role === 'MANAGER' && !data.accountNotice}
                  <div class="remove">
                    <button
                      class="remove-toggle"
                      type="button"
                      aria-expanded={confirming}
                      disabled={removing}
                      onclick={() => (confirming = !confirming)}
                      >{confirming ? 'Cancelar eliminação' : 'Eliminar conta'}</button
                    >
                    {#if confirming}<div transition:slide={{ duration: motion }}>
                        <p>
                          Esta pessoa perde o acesso ao CRM. As tarefas em aberto passam para Geral
                          e o histórico fica na equipa.
                        </p>
                        <form
                          method="POST"
                          action="?/remove"
                          use:enhance={() => {
                            removing = true;
                            return async ({ update }) => {
                              try {
                                await update();
                              } finally {
                                removing = false;
                              }
                            };
                          }}
                        >
                          <input type="hidden" name="id" value={person.id} />
                          <label
                            >Confirme o email de {person.name}<input
                              type="email"
                              required
                              name="email"
                              autocomplete="off"
                              placeholder={person.email}
                            /></label
                          >
                          <button class="danger" disabled={removing}
                            >{removing ? 'A eliminar…' : 'Eliminar definitivamente'}</button
                          >
                        </form>
                      </div>{/if}
                  </div>
                {/if}
              </div>
            {/if}
          </article>
        {/each}
      </div>
    {:else}
      <div class="empty" transition:fade={{ duration: prefersReducedMotion.current ? 0 : 100 }}>
        {query
          ? 'Nenhum membro corresponde à pesquisa.'
          : view === 'Ativos'
            ? 'Sem membros ativos.'
            : 'Sem perfis desativados.'}
        {#if query}<button
            type="button"
            onclick={() => {
              query = '';
              search.focus();
            }}>Limpar pesquisa</button
          >{/if}
      </div>
    {/if}
  </section>
</div>

<style>
  .people {
    container: team / inline-size;
    --pad: clamp(14px, 1.35cqw, 22px);
    font: 500 14px/1.45 var(--font-sans);
  }
  header,
  .tools,
  .summary,
  .bar,
  .search-field,
  .identity,
  .role,
  .remove form,
  .access form,
  .activity h2 {
    display: flex;
    align-items: center;
  }
  header {
    gap: 20px;
    flex-wrap: wrap;
    padding-bottom: 0;
  }
  .summary {
    gap: 10px;
    font-size: 13px;
    color: var(--color-text-muted);
  }
  .summary span + span {
    border-left: 1px solid var(--color-border-strong);
    padding-left: 10px;
  }
  .tools {
    margin-left: auto;
    gap: 22px;
  }
  a,
  button {
    transition:
      color 0.15s,
      background-color 0.15s,
      border-color 0.15s,
      opacity 0.12s;
  }
  a,
  .compare,
  .save,
  .danger,
  .remove-toggle,
  .switch button,
  .search-field button,
  .empty button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    min-height: 44px;
    font: 600 14px/1.25 var(--font-sans);
  }
  .invite,
  .save,
  .danger {
    background: var(--action);
    color: var(--action-ink);
    padding: 8px 17px;
    border-radius: 28px;
    font-weight: 650;
  }
  .save:disabled,
  .danger:disabled {
    background: var(--color-bg-3);
    color: var(--color-text-muted);
  }
  .config,
  .compare,
  .remove-toggle {
    color: var(--color-text-muted);
  }
  .config span,
  .compare span,
  .remove-toggle,
  .empty button {
    text-underline-offset: 4px;
  }
  .bar {
    margin: 18px 0 12px;
    gap: 14px;
  }
  .compare {
    margin-left: 6px;
    min-width: max-content;
    gap: 6px;
  }
  .compare[aria-expanded='true'] {
    color: var(--color-text);
  }
  .compare :global(svg),
  .person :global(.chevron) {
    transition:
      transform 0.18s var(--ease-brand),
      color 0.14s;
    flex: none;
  }
  .compare[aria-expanded='true'] :global(svg),
  .open :global(.chevron) {
    transform: rotate(180deg);
    color: var(--color-text);
  }
  .search-field {
    position: relative;
    border: 1px solid var(--color-border);
    border-radius: 24px;
    --color-control: var(--color-bg-1);
    min-width: 0;
    flex: 1;
    color: var(--color-text-muted);
  }
  .search-field :global(> svg) {
    position: absolute;
    left: 15px;
    pointer-events: none;
  }
  .search-field button {
    position: absolute;
    right: 2px;
    width: 44px;
  }
  .search-field input {
    width: 100%;
    min-width: 0;
    color: var(--color-text);
    padding-inline: 44px;
  }
  .search-field input::-webkit-search-cancel-button {
    display: none;
  }
  .switch {
    flex-shrink: 0;
  }
  .switch button {
    padding-inline: 13px;
    font-size: 14px;
  }
  .switch span {
    font-variant-numeric: tabular-nums;
    color: var(--color-text-muted);
    font-weight: 500;
  }
  .permissions {
    margin-bottom: 20px;
  }
  table {
    width: 100%;
    font-size: 14px;
  }
  th,
  td {
    padding: 10px 12px;
    border-bottom: 1px solid var(--color-border);
    text-align: left;
  }
  tbody th {
    font-weight: 500;
  }
  th:not(:first-child),
  td {
    text-align: center;
    width: 22%;
  }
  td :global(svg) {
    margin: auto;
  }
  .grid-row {
    display: grid;
    align-items: center;
    grid-template-columns: minmax(0, 1fr) 16% 18% minmax(282px, 27%) 20px;
    gap: 14px;
    padding: 0 var(--pad);
  }
  .head,
  .joined {
    color: var(--color-text-muted);
    font-size: 13px;
  }
  .head {
    min-height: 76px;
    align-items: end;
    padding-bottom: 12px;
    border-bottom: 1px solid var(--color-border);
  }
  .head .stats strong {
    grid-column: 1/-1;
    color: var(--color-text);
    font-weight: 620;
    letter-spacing: 0;
    padding-bottom: 5px;
    margin-bottom: 5px;
    border-bottom: 1px solid var(--color-border);
  }
  .head .stats {
    font-size: 12px;
  }
  .stats {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    text-align: center;
    font-variant-numeric: tabular-nums;
  }
  .roster article.open {
    background: var(--color-bg-1);
    border-radius: 20px;
  }
  .person {
    min-height: 77px;
    width: 100%;
    padding-block: 12px;
    text-align: left;
    position: relative;
  }
  article:first-child .person {
    border-radius: var(--radius-card) var(--radius-card) 0 0;
  }
  article:last-child:not(.open) .person {
    border-radius: 0 0 var(--radius-card) var(--radius-card);
  }
  .open .person {
    background: var(--color-bg-2);
  }
  .person:focus-visible {
    z-index: 1;
  }
  .identity {
    gap: 14px;
    min-width: 0;
  }
  .identity > span {
    min-width: 0;
    overflow-wrap: anywhere;
  }
  strong {
    display: block;
    font: 650 16px/1.35 var(--font-sans);
    letter-spacing: -0.02em;
  }
  .own {
    display: inline-block;
    font-size: 12px;
    font-weight: 500;
    color: var(--color-text-muted);
    letter-spacing: 0;
    margin-left: 10px;
  }
  .email,
  .person .since,
  .role,
  .person :global(.chevron) {
    color: var(--color-text-muted);
  }
  .email {
    display: block;
    font-size: 13px;
    font-weight: 450;
    margin-top: 3px;
  }
  .role {
    gap: 8px;
    color: var(--color-text);
  }
  .role :global(svg) {
    color: var(--color-text-muted);
  }
  .inside {
    padding: 20px var(--pad);
  }
  .details {
    display: grid;
    grid-template-columns: 1.2fr 1fr;
    gap: clamp(20px, 5cqw, 80px);
  }
  h2 {
    font: 650 16px/1.35 var(--font-sans);
  }
  .details p,
  .remove p,
  .impact,
  .activity h2 span {
    color: var(--color-text-muted);
    font: 450 14px/1.5 var(--font-sans);
    margin-top: 6px;
    display: block;
  }
  .details p[role='status'],
  .result {
    color: var(--color-text);
    margin-top: 12px;
  }
  .activity h2,
  .activity dl div {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
  }
  .activity h2 span {
    margin: 0;
  }
  dl {
    margin-top: 8px;
  }
  .activity dl div {
    line-height: 1.85;
  }
  .joined {
    display: none !important;
  }
  .remove {
    margin-top: 16px;
    border-top: 1px solid var(--color-border);
    padding-top: 6px;
    margin-bottom: -8px;
  }
  .remove-toggle {
    font-size: 13px;
  }
  .remove form,
  .access form {
    gap: 10px;
    margin: 12px 0 0;
    align-items: end;
    flex-wrap: wrap;
  }
  form select,
  form input {
    min-height: 44px;
    border-radius: var(--radius-btn);
    border: 1px solid var(--color-border-strong);
    background: var(--color-bg-1);
    padding: 8px 12px;
    max-width: 100%;
    min-width: 0;
  }
  form select {
    flex: 1;
    max-width: 320px;
  }
  form label {
    display: grid;
    gap: 5px;
    width: min(100%, 360px);
    overflow-wrap: anywhere;
  }
  .remove form {
    padding-bottom: 10px;
  }
  .empty {
    padding: 40px 10px;
    text-align: center;
    color: var(--color-text-muted);
  }
  .empty button {
    display: flex;
    margin: 8px auto;
    color: var(--color-text);
  }
  @media (hover: hover) and (pointer: fine) {
    .person:hover {
      background: var(--color-bg-2);
    }
    .person:hover :global(.chevron),
    .config:hover,
    .compare:hover,
    .switch button:hover,
    .search-field button:hover {
      color: var(--color-text);
    }
    .invite:hover,
    .save:enabled:hover,
    .danger:enabled:hover {
      background: var(--action-hover);
    }
    .config:hover > span,
    .compare:hover span,
    .remove-toggle:hover,
    .empty button:hover {
      text-decoration: underline;
    }
    .remove-toggle:hover {
      color: var(--color-danger);
    }
    .search-field input:hover,
    form select:hover {
      border-color: var(--color-border-strong);
    }
  }
  @container team (max-width:970px) {
    .summary {
      display: none;
    }
    .grid-row {
      grid-template-columns: minmax(0, 1fr) 142px minmax(276px, 33%) 20px;
    }
    .since {
      display: none;
    }
    .details .joined {
      display: block !important;
    }
    .tools {
      gap: 14px;
    }
  }
  @container team (max-width:760px) {
    .bar {
      display: grid;
      grid-template-columns: 1fr auto;
      gap: 10px;
    }
    .search-field {
      grid-column: 1/-1;
    }
    .switch {
      width: min(100%, 300px);
    }
    .stats,
    .head {
      display: none;
    }
    .person {
      grid-template-columns: minmax(0, 1fr) auto 18px;
      gap: 10px;
    }
    header {
      gap: 8px;
    }
    .tools {
      gap: 16px;
      flex-wrap: wrap;
    }
    .roster {
      margin-top: 18px;
    }
    .details {
      grid-template-columns: 1fr;
      gap: 18px;
    }
    .activity {
      border-top: 1px solid var(--color-border);
      padding-top: 16px;
    }
    .details p,
    .remove p,
    .impact,
    .activity h2 span {
      font-size: 13px;
    }
    input,
    form select,
    form input {
      font-size: 16px;
    }
  }
  @container team (max-width:540px) {
    .bar {
      grid-template-columns: 1fr;
      margin-top: 14px;
      margin-bottom: 0;
    }
    .tools {
      display: flex;
      gap: 12px;
      flex-wrap: nowrap;
    }
    .switch {
      width: 100%;
      display: grid;
      grid-template-columns: 1fr 1fr;
    }
    .switch button {
      font-size: 13px;
      padding-inline: 5px;
    }
    .config-verb,
    .person-noun {
      display: none;
    }
    .config > span::first-letter {
      text-transform: uppercase;
    }
    .tools a {
      font-size: 13px;
      gap: 5px;
    }
    .invite {
      padding-inline: 11px;
    }
    .config :global(svg) {
      display: none;
    }
    .compare {
      justify-self: end;
      margin: 0;
      font-size: 13px;
    }
    .roster {
      margin-top: 0;
    }
    .person {
      grid-template-columns: minmax(0, 1fr) 18px;
      gap: 3px 8px;
      min-height: 96px;
    }
    .person :global(.chevron) {
      grid-row: 1/3;
      grid-column: 2;
    }
    .role {
      font-size: 13px;
      padding-left: 56px;
      color: var(--color-text-muted);
    }
    .role :global(svg) {
      display: none;
    }
    .identity :global(.avatar) {
      align-self: flex-start;
    }
    .email {
      font-size: 13px;
      line-height: 1.4;
      margin-top: 2px;
    }
    .access form {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
    }
    .access select,
    .danger {
      width: 100%;
    }
    table {
      table-layout: fixed;
      font-size: 13px;
    }
    th,
    td {
      padding: 9px 5px;
    }
    th:not(:first-child),
    td {
      width: 24%;
    }
    th span {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
    }
  }
  @container team (max-width:340px) {
    .person-noun,
    .config-verb {
      display: none;
    }
    .tools {
      gap: 9px;
    }
    .tools a {
      font-size: 12px;
    }
    .access form {
      grid-template-columns: 1fr;
    }
    .access form button {
      width: 100%;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    button,
    a,
    .compare :global(svg),
    .person :global(.chevron) {
      transition: none;
    }
  }
  .work-link {
    display: inline-flex;
    align-items: center;
    margin-right: 15px;
    min-height: 44px;
    color: var(--brand-text);
    font: 590 14px var(--font-sans);
  }
  .work-link:hover {
    text-decoration: underline;
    text-underline-offset: 3px;
  }
  .roster .person:not(:hover, :focus-visible, [aria-expanded='true']) {
    background: none;
  }
  .roster {
    background: none;
    border: 0;
  }
  .roster article {
    border-bottom: 1px solid var(--color-border);
  }
  @media (max-width: 767px) {
    .roster .person {
      min-height: 88px;
      padding: 12px 0;
    }
    .person .role {
      font-weight: 550;
    }
  }
  .invite.local {
    background: var(--color-bg-1);
    color: var(--color-text);
  }
  .invite.local:is(:hover, :global([data-crm-press])) {
    background: var(--color-bg-3);
  }
  .invite:not(.local):global([data-crm-press]),
  .save:enabled:global([data-crm-press]) {
    background: var(--action-pressed);
  }
  .danger:enabled {
    color: var(--color-danger);
    background: color-mix(in srgb, var(--color-danger) 9%, var(--color-bg-1));
  }
  .danger:enabled:is(:hover, :global([data-crm-press])) {
    background: color-mix(in srgb, var(--color-danger) 14%, var(--color-bg-1));
  }
  .permissions {
    background: var(--color-bg-1);
    border-radius: 20px;
    padding: 8px 12px 12px;
  }
  .permissions th,
  .permissions td {
    overflow-wrap: anywhere;
  }
  .permissions tr:last-child > * {
    border-bottom: 0;
  }
  @container team (max-width:540px) {
    .permissions {
      padding: 4px 8px 8px;
    }
    .compare {
      justify-self: start;
    }
    .bar {
      row-gap: 6px;
      margin-top: 12px;
    }
    .person,
    .person .email {
      overflow-wrap: anywhere;
    }
    article.open {
      margin-inline: -8px;
    }
    article.open .person {
      padding-inline: 8px;
    }
  }
</style>
