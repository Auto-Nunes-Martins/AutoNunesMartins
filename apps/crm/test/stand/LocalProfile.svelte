<script>
  import StaffAvatar from '$lib/components/common/StaffAvatar.svelte';
  import { useClerkContext } from './identity.js';
  const account = useClerkContext();
</script>

<section id="perfil" tabindex="-1">
  <div class="identity">
    <StaffAvatar name={account.user.fullName} size={48} />
    <div>
      <h2>{account.user.fullName}</h2>
      <p>Conta de demonstração</p>
    </div>
  </div>
  <div id="acesso">
    <p>
      A fotografia, a palavra-passe e os métodos de acesso só podem ser alterados numa conta ligada
      ao serviço de autenticação.
    </p>
    <p id="sessoes">A demonstração é local e não abre sessões externas.</p>
  </div>
</section>

<style>
  section {
    margin-top: 24px;
    padding-top: 22px;
    border-top: 1px solid var(--color-border);
    display: grid;
    gap: 14px;
  }
  .identity {
    display: flex;
    align-items: center;
    gap: 13px;
  }
  h2 {
    font: 680 18px/1.35 var(--font-sans);
  }
  p {
    font: 480 14px/1.56 var(--font-sans);
    color: var(--color-text-muted);
    max-width: 66ch;
  }
  p + p {
    margin-top: 6px;
  }
  @media (min-width: 860px) {
    section {
      grid-template-columns: 1fr 1.65fr;
      align-items: start;
    }
  }
</style>
