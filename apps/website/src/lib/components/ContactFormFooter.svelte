<script lang="ts">
  import type { Snippet } from 'svelte';
  import ContactPrivacyNotice from './ContactPrivacyNotice.svelte';
  let { children, blocked = false }: { children: Snippet; blocked?: boolean } = $props();
</script>

<div class="contact-form-footer">
  {#if blocked}<p class="send-blocked">Contacte-nos por telefone para confirmar este pedido.</p>{/if}
  <div class="footer-row">
    <ContactPrivacyNotice />
    {@render children()}
  </div>
</div>

<style>
  .contact-form-footer {
    container-type: inline-size;
    width: 100%;
    min-width: 0;
    margin-top: 0;
    color: var(--fine-print, inherit);
  }
  .footer-row {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 180px;
    align-items: end;
    gap: 20px;
  }
  .send-blocked {
    margin: 0 0 12px;
    font-size: 13px;
    line-height: 1.5;
  }
  .footer-row :global(.contact-privacy) {
    min-width: 0;
    margin: 0;
    font-size: var(--site-caption-size);
    line-height: 1.5;
  }
  .footer-row > :global(button[type='submit']) {
    box-sizing: border-box;
    width: 180px !important;
    max-width: 100%;
    min-height: 48px;
    margin: 0 !important;
    justify-self: end;
  }
  @container (max-width: 430px) {
    .footer-row {
      grid-template-columns: minmax(0, 1fr);
      gap: 12px;
    }
    .footer-row > :global(button[type='submit']) {
      width: 100% !important;
    }
  }
</style>
