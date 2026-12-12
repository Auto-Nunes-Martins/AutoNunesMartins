<script lang="ts">
  import { enhance } from '$lib/auth/enhance';
  import { crmPath } from '$lib/paths';
  import Button from '$lib/components/common/Button.svelte';
  import PageTitle from '$lib/components/brand/PageTitle.svelte';
  import { ArrowLeft, MailPlus, UserPlus, Copy } from 'lucide-svelte';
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
  ><title>Adicionar pessoa · Equipa</title><meta
    name="referrer"
    content="no-referrer"
  /></svelte:head
>
<main>
  <a href={crmPath('/equipa')}><ArrowLeft size={16} /> Equipa e acessos</a>
  <PageTitle text="Adicionar" accent=" pessoa" />
  <div class="columns">
    <section>
      <div class="modes" role="group" aria-label="Como adicionar">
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
      {:else}{#each data.pending.items as i (i.id)}<form class="pending" method="POST" use:enhance>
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
</main>

<style>
  main {
    width: min(100%, 1040px);
    margin: 32px auto;
    display: grid;
    gap: 22px;
  }
  main > a,
  button {
    display: inline-flex;
    align-items: center;
    gap: 8px;
  }
  main > a {
    color: var(--color-text-muted);
    width: fit-content;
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
    border: 1px solid var(--color-border);
    border-radius: var(--radius-card);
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
    height: 44px;
    background: var(--color-bg-2);
    color: var(--color-text);
    border: 1px solid var(--color-border-strong);
    padding: 0 12px;
    border-radius: var(--radius-btn);
  }
  .actions,
  .modes,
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
  button:active {
    transform: translateY(1px);
  }
  button:hover,
  button[aria-pressed='true'] {
    background: var(--color-bg-elevated);
    border-color: var(--color-text-muted);
  }
  .primary {
    background: var(--color-red);
    color: white;
  }
  .primary:hover {
    background: color-mix(in srgb, var(--color-red) 86%, black);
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
