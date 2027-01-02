<script lang="ts">
  import { enhance } from '$lib/auth/enhance';
  import Button from '$lib/components/common/Button.svelte';
  import CollectionTitle from '$lib/components/common/CollectionTitle.svelte';
  import { crmPath } from '$lib/paths';
  import { selectionTrack } from '$lib/interactions/selectionTrack';
  import { MailPlus, UserPlus, Copy } from 'lucide-svelte';
  import type { PageProps } from './$types';
  let { data, form }: PageProps = $props();
  let direct = $state(false),
    busy = $state(false),
    copied = $state(false);
  async function copy(link: string) {
    try {
      await navigator.clipboard.writeText(link);
      copied = true;
    } catch {
      document.querySelector<HTMLInputElement>('.link input')?.select();
    }
  }
</script>

<svelte:head
  ><title>{data.accountNotice ? 'Convites' : 'Adicionar pessoa'} · Equipa</title><meta
    name="referrer"
    content="no-referrer"
  /></svelte:head
>
<div class="invitations crm-entry">
  <CollectionTitle title={data.accountNotice ? 'Convites' : 'Adicionar pessoa'} />
  {#if data.accountNotice}
    <section class="local">
      <h2>Contas de demonstração</h2>
      <p>{data.accountNotice}</p>
      <div class="actions">
        <Button href={crmPath('/equipa/permissoes')}>Configurar permissões</Button>
        <Button variant="outline" href={crmPath('/equipa')}>Ver equipa</Button>
      </div>
    </section>
  {:else}
    <div class="columns">
      <section>
        <div
          class="modes crm-switch crm-mode"
          use:selectionTrack
          role="group"
          aria-label="Como adicionar"
        >
          <button aria-pressed={!direct} onclick={() => (direct = false)}
            ><MailPlus size={17} />Convidar</button
          ><button aria-pressed={direct} onclick={() => (direct = true)}
            ><UserPlus size={17} />Criar conta</button
          >
        </div>
        <form
          method="POST"
          use:enhance={() => {
            busy = true;
            copied = false;
            return async ({ update }) => {
              try {
                await update();
              } finally {
                busy = false;
              }
            };
          }}
        >
          <p>
            {direct
              ? 'Crie já a conta de gerente. A pessoa entra com o seu email e o método de acesso configurado no Clerk.'
              : 'A pessoa recebe um convite individual e cria a sua conta de gerente. O convite é válido durante sete dias.'}
          </p>
          {#if direct}<label
              >Nome completo<input name="name" required maxlength="120" autocomplete="off" /></label
            >{/if}
          <label
            >Email da pessoa<input
              type="email"
              name="email"
              required
              autocomplete="off"
              placeholder="nome@stand.pt"
            /></label
          >
          <div class="actions">
            {#if direct}<button class="primary" name="mode" value="direct" disabled={busy}
                >Criar conta</button
              >{:else}<button class="primary" name="mode" value="email" disabled={busy}
                >Enviar convite</button
              ><button name="mode" value="link" disabled={busy}>Gerar ligação</button>{/if}
          </div>
        </form>
        {#if form?.message}<p class="feedback" role="status">{form.message}</p>{/if}
        {#if form && 'link' in form && form.link}<label class="link"
            >Ligação de convite<input
              readonly
              value={form.link}
              onclick={(e) => e.currentTarget.select()}
            /></label
          ><button onclick={() => form && 'link' in form && form.link && copy(form.link)}
            ><Copy size={15} />{copied ? 'Copiada' : 'Copiar ligação'}</button
          >{/if}
      </section>
      <section>
        <h2>Convites pendentes</h2>
        {#if !data.pending}<p role="status">Não foi possível consultar os convites.</p>
        {:else}{#each data.pending.items as i (i.id)}<form
              class="pending"
              method="POST"
              use:enhance
            >
              <div>
                <strong>{i.email}</strong><small
                  >{new Date(i.createdAt).toLocaleDateString('pt-PT')}</small
                >
              </div>
              <input type="hidden" name="id" value={i.id} /><button name="mode" value="revoke"
                >Revogar</button
              >
            </form>{:else}<p>Sem convites pendentes.</p>{/each}
          <nav>
            {#if data.page > 1}<Button variant="outline" href={'?pagina=' + (data.page - 1)}
                >Anterior</Button
              >{/if}{#if data.pending.total > data.page * 20}<Button
                variant="outline"
                href={'?pagina=' + (data.page + 1)}>Seguinte</Button
              >{/if}
          </nav>
        {/if}
      </section>
    </div>
  {/if}
</div>

<style>
  .invitations {
    width: min(100%, 1040px);
    margin: 0 auto 32px;
    padding-top: clamp(10px, 1.4vw, 20px);
    display: grid;
    gap: 22px;
  }
  button {
    display: inline-flex;
    align-items: center;
    gap: 8px;
  }
  .columns {
    display: grid;
    grid-template-columns: 1.15fr 1fr;
    gap: 24px;
    align-items: start;
  }
  section {
    min-width: 0;
    padding: clamp(16px, 3vw, 30px);
    border-radius: 24px;
    background: var(--color-bg-1);
  }
  h2 {
    font-size: 20px;
    font-weight: 650;
  }
  p,
  small {
    color: var(--color-text-muted);
    line-height: 1.55;
  }
  p {
    margin: 18px 0;
  }
  label {
    display: grid;
    gap: 6px;
    margin: 16px 0;
    font-weight: 600;
  }
  input {
    min-width: 0;
    width: 100%;
    height: var(--crm-field-height);
    background: var(--color-control);
    color: var(--color-text);
    border: 1px solid var(--crm-field-edge);
    padding: 0 12px;
    border-radius: var(--crm-field-radius);
  }
  .local {
    max-width: 650px;
  }
  .modes {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .modes button {
    min-width: 0;
    padding-inline: 6px;
    border: 0;
  }
  .actions,
  nav {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  button {
    min-height: 44px;
    border-radius: var(--radius-btn);
    padding: 0 12px;
    border: 1px solid var(--color-border-strong);
    transition:
      background 0.16s,
      transform 0.16s;
  }
  button:not(.modes button) {
    border-radius: 26px;
  }
  .actions button,
  .pending button {
    border-color: transparent;
    background: var(--color-bg-2);
    justify-content: center;
  }
  .actions button.primary {
    background: var(--action);
    color: var(--action-ink);
  }
  button:global([data-crm-press]) {
    box-shadow: inset 0 0 0 40px var(--color-interaction-active);
  }
  @media (hover: hover) {
    .actions button:hover,
    .pending button:hover {
      background: var(--color-bg-3);
    }
    .actions button.primary:hover {
      background: var(--action-hover);
    }
  }
  @media (max-width: 480px) {
    .modes button,
    .actions button {
      font: 620 13px var(--font-sans);
      gap: 5px;
    }
    .actions > * {
      width: 100%;
    }
  }
  @media (max-width: 360px) {
    .modes :global(svg) {
      display: none;
    }
  }
  .pending {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 10px;
    padding: 12px 0;
    border-bottom: 1px solid var(--color-border);
  }
  strong,
  small {
    display: block;
    overflow-wrap: anywhere;
  }
  .feedback {
    color: var(--color-text);
  }
  @media (max-width: 720px) {
    .columns {
      grid-template-columns: 1fr;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    button {
      transition: none;
    }
  }
</style>
