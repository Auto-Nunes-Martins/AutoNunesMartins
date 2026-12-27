<script lang="ts">
  import { Copy, Check, Mail, Phone } from 'lucide-svelte';
  import { onDestroy } from 'svelte';
  import { standContact } from '../contact/standContact';

  const details = [standContact.phone, standContact.additionalPhone].flatMap((phone) =>
    phone
      ? [
          {
            label: phone.display,
            value: phone.international,
            link: 'tel:' + phone.international,
            icon: Phone,
          },
        ]
      : [],
  );
  if (standContact.email) {
    details.push({
      label: standContact.email,
      value: standContact.email,
      link: 'mailto:' + standContact.email,
      icon: Mail,
    });
  }

  let copied = $state('');
  let failed = $state(false);
  let clear: ReturnType<typeof setTimeout>;
  let request = 0;
  onDestroy(() => {
    request++;
    clearTimeout(clear);
  });

  async function copy(value: string) {
    const id = ++request;
    clearTimeout(clear);
    failed = false;
    copied = '';
    try {
      await navigator.clipboard.writeText(value);
      if (id !== request) return;
      copied = value;
      clear = setTimeout(() => (copied = ''), 2400);
    } catch {
      if (id === request) failed = true;
    }
  }
</script>

<ul class="phones">
  {#each details as { label, link, value, icon: Icon }}
    <li>
      <a class:email={Icon === Mail} href={link}>
        <Icon size={18} aria-hidden="true" />{label}
      </a>
      <button
        type="button"
        class:copied={copied === value}
        aria-label={'Copiar ' + label}
        title={copied === value ? 'Copiado' : 'Copiar'}
        onclick={() => copy(value)}
      >
        {#if copied === value}<Check size={19} aria-hidden="true" />
        {:else}<Copy size={17} aria-hidden="true" />{/if}
      </button>
    </li>
  {/each}
</ul>
<p role="status" class:failed>
  {#if failed}Não foi possível copiar. Selecione o contacto para o copiar manualmente.
  {:else if copied}Contacto copiado.{/if}
</p>

<style>
  .phones {
    padding: 0;
    margin: 12px 0 4px;
    list-style: none;
  }
  li {
    display: flex;
    align-items: center;
    gap: 4px;
    justify-content: space-between;
    padding-block: 3px;
    border-bottom: 1px solid var(--line);
  }
  a {
    display: flex;
    align-items: center;
    gap: 12px;
    min-width: 0;
    min-height: 44px;
    color: var(--text);
    overflow-wrap: anywhere;
    letter-spacing: -0.02em;
  }
  a :global(svg) {
    flex: none;
    color: var(--muted);
  }
  a:not(.email) {
    font-size: clamp(19px, 1.5vw, 25px);
    font-weight: 500;
  }
  a:hover {
    text-decoration: underline;
    text-underline-offset: 5px;
  }
  button {
    display: grid;
    flex: none;
    place-items: center;
    cursor: pointer;
    color: var(--muted);
    border: 0;
    border-radius: 6px;
    background: transparent;
    height: 44px;
    width: 44px;
  }
  button:hover,
  button:focus-visible,
  .copied {
    color: var(--text);
    background-color: var(--line);
  }
  p {
    font-size: 14px;
    color: var(--muted);
    margin: 0;
  }
  p:not(.failed) {
    position: absolute;
    clip-path: inset(50%);
    width: 1px;
    height: 1px;
    overflow: hidden;
  }
  @media (max-width: 400px) {
    a.email {
      font-size: 15px;
      gap: 8px;
    }
  }
  @media (max-width: 345px) {
    .email :global(svg) {
      display: none;
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    button {
      transition: background-color 180ms;
    }
    .copied :global(svg) {
      animation: copied 260ms ease-out;
    }
    @keyframes copied {
      from {
        opacity: 0.1;
        scale: 0.68;
      }
    }
  }
</style>
