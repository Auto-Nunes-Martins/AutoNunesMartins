<script lang="ts">
  import { ArrowUpRight, Phone, Mail } from 'lucide-svelte';
  import type { TeamMember } from '../about/aboutContent';
  let { people, introduction }: { people: TeamMember[]; introduction: string } = $props();
</script>

<section id="a-nossa-equipa" class="team" aria-labelledby="team-title">
  <div class="team-heading">
    <div>
      <p class="eyebrow"><span aria-hidden="true"></span> A nossa equipa</p>
      <h2 id="team-title">Com quem vai falar<span>.</span></h2>
    </div>
    <p class="introduction">{introduction}</p>
  </div>
  {#if people.some((person) => person.exampleContact)}
    <p class="contact-note">Contactos de exemplo · não recebem mensagens.</p>
  {/if}
  <div class="people">
    {#each people as person (person.name)}
      <article class="person" aria-label={person.name}>
        <div class="identity">
          <h3>{person.name}</h3>
        </div>
        <div class="conversation">
          {#if person.text}<p class="description">{person.text}</p>{/if}
          {#if person.phone || person.email}
            <div class="contacts" role="group" aria-label={'Contactos de ' + person.name}>
              {#if person.phone}
                <a
                  href={'tel:' + person.phone.international}
                  aria-label={'Ligar a ' + person.name + ': ' + person.phone.display}
                >
                  <Phone size={15} aria-hidden="true" />{person.phone.display}
                </a>
              {/if}
              {#if person.email}
                {#if person.exampleContact}
                  <span class="example-contact"
                    ><Mail size={15} aria-hidden="true" />{person.email}</span
                  >
                {:else}
                  <a
                    href={'mailto:' + person.email}
                    aria-label={'Enviar email a ' + person.name + ': ' + person.email}
                  >
                    <Mail size={15} aria-hidden="true" />{person.email}
                  </a>
                {/if}
              {/if}
            </div>
          {/if}
        </div>
      </article>
    {/each}
  </div>

  <div class="invitation">
    <a href="/contactos#moradas">Como chegar aos stands <ArrowUpRight size={18} aria-hidden="true" /></a>
  </div>
</section>

<style>
  .team {
    width: var(--site-frame);
    max-width: var(--site-frame-max);
    margin-inline: auto;
    padding-top: clamp(38px, 5vw, 80px);
    scroll-margin-top: 100px;
    color: var(--text);
  }
  .team-heading {
    display: grid;
    grid-template-columns: minmax(0, .94fr) minmax(0, 1.08fr);
    gap: 6vw;
    align-items: end;
    padding-bottom: 28px;
  }
  .eyebrow {
    display: flex;
    align-items: center;
    gap: 11px;
    font: var(--site-eyebrow);
    text-transform: uppercase;
    color: var(--muted);
    letter-spacing: .105em;
    margin: 0 0 16px;
  }
  .eyebrow > span {
    width: 23px;
    height: 2px;
    background: var(--red);
  }
  h2 {
    font-size: clamp(28px, 4vw, 49px);
    font-weight: var(--site-heading-weight);
    letter-spacing: var(--site-heading-track);
    line-height: 1.09;
    text-wrap: balance;
    margin: 0;
  }
  h2 span { color: var(--red); }
  .introduction {
    text-wrap: pretty;
    letter-spacing: var(--site-copy-track);
    max-width: 48ch;
    margin: 0 0 4px;
    color: var(--muted);
    font-size: clamp(15px, 1.19vw, 18px);
    line-height: 1.62;
  }
  .people {
    border-top: 1px solid var(--line);
  }
  .person {
    display: grid;
    grid-template-columns: minmax(0, .94fr) minmax(0, 1.08fr);
    gap: 6vw;
    align-items: center;
    padding: clamp(14px, 1.5vw, 23px) 0;
    border-bottom: 1px solid var(--line);
  }
  .identity,
  .conversation {
    min-width: 0;
  }
  h3 {
    margin: 0;
    font-size: clamp(22px, 2.25vw, 34px);
    line-height: 1.15;
    letter-spacing: -0.04em;
    font-weight: 540;
  }
  .description {
    margin: 0;
    max-width: 40ch;
    font-size: 16px;
    line-height: 1.75;
    color: var(--muted);
  }
  .contacts {
    display: grid;
    gap: 0 18px;
    justify-items: start;
  }
  .contacts :global(svg) { color: var(--muted); }
  @media (min-width: 1010px), (min-width: 490px) and (max-width: 700px) {
    .contacts { grid-template-columns: minmax(132px, .7fr) minmax(0, 1.35fr); }
  }
  a {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    min-height: 44px;
    color: var(--text);
    text-decoration: none;
    font-size: 14px;
    overflow-wrap: anywhere;
  }
  .example-contact {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    min-height: 44px;
    font-size: 14px;
    overflow-wrap: anywhere;
  }
  .contact-note {
    margin: 0 0 16px;
    font-size: 12px;
    line-height: 1.5;
    color: var(--muted);
  }
  a :global(svg) {
    flex-shrink: 0;
  }
  .contacts a:is(:hover, :focus-visible) :global(svg), .invitation :global(svg) { color: var(--red); }
  a:focus-visible {
    outline: 2px solid var(--red);
    outline-offset: 5px;
    border-radius: 2px;
  }
  .invitation { padding-top: 16px; }
  .invitation a {
    position: relative;
    color: var(--text);
    border-bottom: 1px solid var(--line);
  }
  .invitation a::after {
    content: '';
    position: absolute;
    inset: auto 0 -1px;
    height: 1px;
    background: var(--red);
    clip-path: inset(0 100% 0 0);
    pointer-events: none;
    transition: clip-path 420ms ease;
  }
  .invitation a :global(svg) {
    transition: transform 220ms ease;
  }
  .invitation a:focus-visible::after {
    clip-path: inset(0);
  }
  .invitation a:focus-visible :global(svg) {
    transform: translate(3px, -3px);
  }
  @media (hover: hover) {
    .invitation a:hover::after {
      clip-path: inset(0);
    }
    .invitation a:hover :global(svg) {
      transform: translate(3px, -3px);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .invitation a::after,
    .invitation a :global(svg),
    .invitation a:hover :global(svg),
    .invitation a:focus-visible :global(svg) {
      transition: none;
      transform: none;
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    a {
      transition: color 180ms ease;
    }
  }
  @media (max-width: 700px) {
    .team-heading {
      grid-template-columns: 1fr;
      gap: 13px;
      padding-bottom: 22px;
    }
    .introduction {
      font-size: 16px;
      max-width: 42ch;
    }
    .person {
      grid-template-columns: 1fr;
      gap: 6px;
      padding-block: 18px 10px;
    }
    .description {
      font-size: 15px;
    }
  }
</style>
