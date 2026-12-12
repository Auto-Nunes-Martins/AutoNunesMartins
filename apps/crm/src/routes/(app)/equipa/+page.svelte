<script lang="ts">
  import { fade, slide } from 'svelte/transition';
  import { prefersReducedMotion } from 'svelte/motion';
  import {
    Search,
    ChevronDown,
    ShieldCheck,
    KeyRound,
    UsersRound,
    ArrowUpRight,
    Check,
  } from 'lucide-svelte';
  import { enhance } from '$lib/auth/enhance';
  import { crmPath } from '$lib/paths';
  import type { PageProps } from './$types';

  let { data, form }: PageProps = $props();
  let query = $state('');
  let view = $state('Ativos');
  let permissionsOpen = $state(false);
  const permissions = [
    ['Clientes, vendas e tarefas', true],
    ['Consulta de stock e financeiro', true],
    ['Definições gerais do stand', false],
    ['Equipa, perfis e desempenho', false],
  ] as const;
  let selected = $state<string | null>(null);
  let saving = $state(false);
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
  function initials(name: string) {
    return name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0])
      .join('')
      .toUpperCase();
  }
</script>

<svelte:head><title>Equipa e acessos · Auto Nunes Martins</title></svelte:head>
<div class="workspace">
  <header class="mast">
    <img class="building" src={crmPath('/equipa-stand.jpg')} alt="" />
    <div class="mast-copy">
      <div class="eyebrow"><i></i> Administração</div>
      <h1>Equipa <span>e acessos</span></h1>
      <div class="summary">
        <span
          ><strong>{active.length}</strong>
          {active.length === 1 ? 'membro ativo' : 'membros ativos'}</span
        ><b> / </b><span
          ><strong>{admins}</strong> {admins === 1 ? 'administrador' : 'administradores'}</span
        >
      </div>
      <a class="compare invite" href={crmPath('/equipa/adicionar')}><UsersRound size={16}/> Adicionar pessoa</a>
      <a class="compare" href={crmPath('/equipa/permissoes')}><KeyRound size={16}/> Configurar permissões</a>
      <button
        class="compare"
        type="button"
        aria-expanded={permissionsOpen}
        aria-controls="roles-table"
        onclick={() => (permissionsOpen = !permissionsOpen)}
        ><ShieldCheck size={16} /> Comparar perfis <ChevronDown size={15} /></button
      >
    </div>
  </header>
  {#if permissionsOpen}
    <div
      id="roles-table"
      class="permissions"
      transition:slide={{ duration: prefersReducedMotion.current ? 0 : 180 }}
    >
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
                >{#if manager}<Check size={16} aria-label="Permitido" />{:else}<span
                    aria-label="Reservado">—</span
                  >{/if}</td
              ></tr
            >{/each}</tbody
        >
      </table>
    </div>
  {/if}

  <section class="directory" aria-label="Diretório de pessoas">
    <div class="bar">
      <div class="switch" aria-label="Estado do perfil" role="group">
        {#each ['Ativos', 'Desativados'] as option}
          <button
            type="button"
            class:current={view === option}
            aria-pressed={view === option}
            onclick={() => {
              view = option;
              selected = null;
            }}>{option}</button
          >
        {/each}
      </div>
      <div class="search-field">
        <Search size={16} aria-hidden="true" /><input
          type="search"
          aria-label="Pesquisar na equipa"
          placeholder="Pesquisar na equipa"
          bind:value={query}
        />
      </div>
    </div>
    {#if form && 'removed' in form && form.removed}<p class="result" role="status">{form.message}</p>{/if}
    {#each filtered as person (person.id)}
      {@const open = selected === person.id}
      <article class:open>
        <button
          type="button"
          class="person"
          aria-expanded={open}
          aria-controls={'member-' + person.id}
          onclick={() => {
            selected = open ? null : person.id;
            chosen = person.role;
          }}
        >
          <span class="avatar"
            >{initials(person.name)}{#if person.imageUrl}<img
                src={person.imageUrl}
                alt=""
                onerror={(e) => e.currentTarget.setAttribute('hidden', '')}
              />{/if}</span
          >
          <span class="identity"><strong>{person.name}</strong><small>{person.email}</small></span>
          <span class="role"
            >{#if person.role === 'ADMIN'}<ShieldCheck size={16} />{:else}<UsersRound
                size={16}
              />{/if}{label[person.role]}</span
          >
          <ChevronDown size={18} class="chevron" />
        </button>
        {#if open}
          <div
            class="inside"
            id={'member-' + person.id}
            transition:slide={{ duration: prefersReducedMotion.current ? 0 : 200 }}
          >
            <div class="details">
              <section>
                <div class="minor">
                  <h2>Atividade</h2>
                  <span>Últimos 30 dias</span>
                </div>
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
                    <dt>Conclusões de tarefas</dt>
                    <dd>{person.completions}</dd>
                  </div>
                </dl>
                <p class="joined">No CRM desde {date.format(new Date(person.createdAt))}</p>
              </section>
              <section class="access">
                <div class="minor">
                  <h2>Acesso ao CRM</h2>
                  <KeyRound size={16} />
                </div>
                <p>
                  {person.deactivatedAt
                    ? 'Perfil desativado.'
                    : person.role === 'ADMIN'
                      ? 'Gere a equipa, as definições do stand e a publicação no site.'
                      : 'Trata de clientes, vendas, tarefas e operações do stand.'}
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
                    <select aria-label={'Perfil de ' + person.name} name="role" bind:value={chosen}
                      ><option value="MANAGER">Gerente</option><option value="ADMIN"
                        >Administrador</option
                      ></select
                    >
                    <button class="save" disabled={saving || chosen === person.role}
                      >{saving ? 'A guardar…' : 'Guardar'}<ArrowUpRight size={15} /></button
                    >
                  </form>
                  {#if person.role === 'MANAGER'}
                    <details class="remove"><summary>Eliminar conta</summary>
                      <p>Esta pessoa perde o acesso ao CRM. As tarefas em aberto passam para Geral e o histórico fica na equipa.</p>
                      <form method="POST" action="?/remove" use:enhance>
                        <input type="hidden" name="id" value={person.id}/>
                        <label>Confirme o email de {person.name}<input type="email" required name="email" autocomplete="off" placeholder={person.email}/></label>
                        <button class="save">Eliminar definitivamente</button>
                      </form>
                    </details>
                  {/if}
                  {#if chosen !== person.role}<small class="impact"
                      >{chosen === 'ADMIN'
                        ? 'Ao guardar, esta pessoa poderá gerir a equipa e os acessos.'
                        : 'Ao guardar, esta pessoa perde o acesso à administração.'}</small
                    >{/if}
                  {#if form && 'id' in form && form.id === person.id}<p role="status">
                      {form.message}
                    </p>{/if}
                {:else if person.id === data.currentUser.id}<small class="own"
                    ><Check size={14} /> A tua conta</small
                  >{/if}
              </section>
            </div>
          </div>
        {/if}
      </article>
    {:else}
      <p class="empty" transition:fade={{ duration: prefersReducedMotion.current ? 0 : 120 }}>
        {query
          ? 'Nenhum membro corresponde à pesquisa.'
          : view === 'Ativos'
            ? 'Sem membros ativos.'
            : 'Sem perfis desativados.'}
      </p>
    {/each}
  </section>
</div>

<style>
  .workspace {
    max-width: 1180px;
    margin: 32px auto 60px;
    color: var(--color-text);
  }
  .mast {
    position: relative;
    isolation: isolate;
    overflow: hidden;
    border-radius: var(--radius-btn);
    background: #121314;
    color: #fff;
    box-shadow: 0 12px 32px #0002;
  }
  .building {
    mask-image: linear-gradient(to right, transparent, #000 38%);
    position: absolute;
    inset: 0 0 0 auto;
    width: 62%;
    height: 100%;
    object-fit: cover;
    object-position: center 55%;
    z-index: -2;
  }
  .mast::before {
    content: '';
    position: absolute;
    inset: 0;
    background: linear-gradient(90deg, #121314 24%, #121314ed 43%, #1213143b 80%);
    z-index: -1;
  }
  .mast-copy {
    padding: clamp(24px, 4vw, 48px);
  }
  .eyebrow {
    display: flex;
    align-items: center;
    gap: 12px;
    font: 550 11px/1.3 var(--font-mono);
    text-transform: uppercase;
    letter-spacing: 0.14em;
    color: #d4d4d4;
  }
  .eyebrow i {
    width: 26px;
    height: 2px;
    background: #ff263d;
  }
  h1 {
    font: italic 900 clamp(38px, 5vw, 68px)/1 var(--font-display);
    letter-spacing: -0.035em;
    text-transform: uppercase;
    margin: 20px 0;
  }
  h1 span {
    color: #ff4353;
  }
  .summary,
  .minor,
  .bar,
  .switch,
  .role,
  .own,
  form,
  .save {
    display: flex;
    align-items: center;
  }
  .summary {
    gap: 12px;
    color: #ddd;
    font-size: 14px;
  }
  .summary strong {
    color: white;
  }
  .summary b {
    color: #888;
  }
  .compare {
    margin-top: 16px;
    min-height: 44px;
    background: #ffffff0d;
    border: 1px solid #ffffff36;
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 0 12px;
    border-radius: var(--radius-btn);
    font-size: 13px;
    font-weight: 600;
    transition: background 0.16s;
  }
  .compare:hover {
    background: #ffffff20;
  }
  .permissions table {
    width: 100%;
    border-collapse: collapse;
    font-size: 14px;
  }
  .permissions th,
  .permissions td {
    padding: 10px 12px;
    border-bottom: 1px solid var(--color-border);
    text-align: left;
  }
  .permissions td,
  .permissions thead th:not(:first-child) {
    text-align: center;
  }
  .permissions td :global(svg) {
    display: inline-block;
    color: var(--color-text);
  }
  .permissions tbody th {
    font-weight: 500;
  }
  .permissions thead th {
    padding-top: 18px;
  }
  .permissions td span {
    color: var(--color-text-muted);
  }
  @media (max-width: 560px) {
    .permissions th,
    .permissions td {
      padding: 9px 5px;
    }
    .permissions thead th span {
      display: none;
    }
  }
  .directory {
    margin-top: 32px;
  }
  .bar {
    justify-content: space-between;
    gap: 16px;
    margin-bottom: 12px;
    border-bottom: 1px solid var(--color-border);
    padding-bottom: 14px;
  }
  .switch {
    gap: 3px;
  }
  .switch button,
  .save,
  select {
    min-height: 44px;
    border-radius: var(--radius-btn);
  }
  .switch button {
    padding: 0 15px;
    color: var(--color-text-muted);
    background: transparent;
  }
  .switch .current {
    background: var(--color-bg-elevated);
    color: var(--color-text);
    box-shadow: inset 0 0 0 1px var(--color-border-strong);
    font-weight: 650;
  }
  .search-field {
    position: relative;
    width: min(100%, 250px);
    color: var(--color-text-muted);
  }
  .compare.invite{background:var(--color-red);color:white;border-color:transparent}
  .compare + .compare{margin-inline-start:4px}
  .result{padding:12px 16px;color:var(--color-text)}
  .remove{margin-top:18px}.remove summary{cursor:pointer;color:var(--color-text-muted);width:fit-content}.remove label{display:grid;gap:4px}.remove input{max-width:100%;padding:8px}.remove form{flex-wrap:wrap}
  .search-field::after{content:'';position:absolute;inset:auto 10px 0;height:2px;background:var(--color-red);border-radius:4px;transform:scaleX(0);transition:transform 240ms cubic-bezier(.2,.8,.2,1.1);pointer-events:none}
  .search-field:focus-within::after{transform:scaleX(1)}
  .search-field:hover input[type='search']{border-color:var(--color-border-strong)}
  @media(prefers-reduced-motion:reduce){.search-field::after{transition:none}}
  .search-field :global(svg) {
    position: absolute;
    left: 13px;
    top: 50%;
    transform: translateY(-50%);
    pointer-events: none;
  }
  .search-field input[type='search'] {
    width: 100%;
    height: 44px;
    padding-inline: 38px 12px;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-btn);
    background: var(--color-bg-1);
    color: var(--color-text);
  }
  article {
    border-bottom: 1px solid var(--color-border);
  }
  .person {
    width: 100%;
    display: grid;
    grid-template-columns: 44px 1fr auto 18px;
    gap: 16px;
    align-items: center;
    text-align: left;
    padding: 17px 14px;
    border-radius: var(--radius-btn);
    transition: background 0.16s;
  }
  .person:hover,
  .open .person {
    background: color-mix(in srgb, var(--color-text) 6%, var(--color-bg-0));
  }
  .avatar {
    width: 44px;
    height: 44px;
    border: 1px solid var(--color-border-strong);
    border-radius: 50%;
    position: relative;
    overflow: hidden;
    background: var(--color-bg-elevated);
    display: grid;
    place-items: center;
    font: 700 16px var(--font-display);
  }
  .avatar img {
    position: absolute;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  .identity {
    min-width: 0;
    display: grid;
    gap: 3px;
  }
  .identity strong {
    font: 700 20px/1.15 var(--font-display);
  }
  .identity small,
  .role,
  .minor span,
  .joined,
  .impact,
  .own,
  .access p {
    color: var(--color-text-muted);
  }
  .identity small {
    font-size: 13px;
    overflow-wrap: anywhere;
  }
  .role,
  .own {
    gap: 8px;
    font-size: 13px;
  }
  .person :global(.chevron) {
    transition: transform 0.18s;
  }
  .open .person :global(.chevron) {
    transform: rotate(180deg);
  }
  .details {
    display: grid;
    grid-template-columns: 1.2fr 1fr;
    gap: 28px;
    padding: 22px 18px 26px 74px;
  }
  .minor {
    justify-content: space-between;
    gap: 8px;
  }
  .minor h2 {
    font: 700 19px var(--font-display);
  }
  .minor span,
  .joined,
  .impact,
  .own {
    font-size: 12px;
  }
  dl {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 14px;
    margin: 15px 0;
  }
  dl div {
    display: flex;
    flex-direction: column-reverse;
    justify-content: end;
  }
  dt {
    font-size: 12px;
    color: var(--color-text-muted);
  }
  dd {
    font: 700 32px var(--font-display);
    font-variant-numeric: tabular-nums;
    margin: 0;
  }
  .access {
    border-left: 1px solid var(--color-border);
    padding-left: 24px;
  }
  .access p {
    font-size: 14px;
    line-height: 1.5;
    margin: 8px 0 14px;
  }
  form {
    gap: 8px;
    flex-wrap: wrap;
  }
  .access form select {
    width: auto;
    min-width: 0;
    flex: 1;
  }
  .access .save {
    flex-shrink: 0;
  }
  select {
    border: 1px solid var(--color-border-strong);
    padding-inline-start: 12px;
  }
  .save {
    padding: 0 14px;
    gap: 7px;
    background: var(--color-red);
    color: white;
    font-weight: 650;
  }
  .save:disabled {
    background: var(--color-interaction-hover);
    color: var(--color-text-muted);
  }
  .impact {
    display: block;
    margin-top: 8px;
  }
  .empty {
    padding: 40px 10px;
    text-align: center;
    color: var(--color-text-muted);
  }
  @media (max-width: 800px) {
    .details {
      grid-template-columns: 1fr;
      padding-left: 22px;
      gap: 18px;
    }
    .access {
      border-left: 0;
      border-top: 1px solid var(--color-border);
      padding: 16px 0 0;
    }
  }
  @media (max-width: 560px) {
    .workspace {
      margin: 18px auto;
    }
    .bar {
      align-items: stretch;
      flex-direction: column;
    }
    .search-field,
    .search-field input {
      width: 100%;
    }
    .person {
      grid-template-columns: 40px minmax(0, 1fr) 18px;
      column-gap: 12px;
      row-gap: 5px;
      padding: 14px 6px;
    }
    .avatar {
      grid-row: span 2;
      width: 40px;
      height: 40px;
    }
    .identity {
      grid-column: 2;
    }
    .role {
      grid-row: 2;
      grid-column: 2;
    }
    .person :global(.chevron) {
      grid-row: 1 / 3;
      grid-column: 3;
    }
    .building {
      width: 80%;
    }
    .mast::before {
      background: linear-gradient(90deg, #121314f5 4%, #121314d1 58%, #12131466);
    }
    .details {
      padding: 16px 6px 22px;
    }
    .summary {
      gap: 8px;
    }
    .directory {
      margin-top: 20px;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .person,
    .person :global(.chevron) {
      transition: none;
    }
  }
</style>
