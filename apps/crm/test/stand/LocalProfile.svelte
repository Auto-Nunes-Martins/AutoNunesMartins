<script>
  import { useClerkContext } from './identity.js';
  const account = useClerkContext();
</script>

<section id="perfil" tabindex="-1">
  <h2>{account.user.fullName} · Conta de demonstração</h2>
  <p id="acesso">
    A fotografia, a palavra-passe e os métodos de acesso só podem ser alterados numa conta ligada ao
    serviço de autenticação.
  </p>
  <p id="sessoes">A demonstração é local e não abre sessões externas.</p>
</section>

<style>
  section {
    margin-top: 24px;
    padding-top: 22px;
    border-top: 1px solid var(--color-border);
  }
  h2 {
    font: 650 18px/1.35 var(--font-sans);
  }
  p {
    margin-block: 10px;
    font: 470 14px/1.55 var(--font-sans);
    color: var(--color-text-muted);
    max-width: 65ch;
  }
</style>
