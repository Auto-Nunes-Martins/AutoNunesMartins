<script lang="ts">
  import { onMount } from 'svelte';
  import { beforeNavigate, onNavigate } from '$app/navigation';
  import { page } from '$app/state';
  import { createAnchorScroller } from '$lib/features/motion/slowAnchor';
  import SitePage from '$lib/features/layout/SitePage.svelte';
  import SocialMetadata from '$lib/components/SocialMetadata.svelte';
  import GuideCover from '$lib/features/services/GuideCover.svelte';
  import { serviceImages } from '$lib/features/services/serviceImages';
  import ServiceJourney from '$lib/features/services/ServiceJourney.svelte';
  import ServiceVisit from '$lib/features/services/ServiceVisit.svelte';
  import ServiceGallery from '$lib/features/services/ServiceGallery.svelte';
  import { servicePath } from '$lib/features/services/services';
  import { roadScenes } from '$lib/features/home/roadScenes';
  import '$lib/features/services/guide.css';
  import type { PageData } from './$types';

  const [, ponte, luzESombra] = roadScenes.visit;
  const visits = {
    'consultoria-automovel': 'facades',
    retoma: 'direct',
    'revisao-e-preparacao': ponte,
    garantia: ponte,
    financiamento: 'map',
    'assistencia-pos-venda': luzESombra,
  } as const;

  let { data }: { data: PageData } = $props();
  const service = $derived(data.service);
  const guide = $derived(data.guide);
  const visit = $derived(visits[service.slug]);
  const title = $derived(service.title + ' em Castelo Branco — Auto Nunes Martins');
  const canonical = $derived(new URL(servicePath(service.slug), page.url.origin).href);

  const ascent = createAnchorScroller();
  onMount(() => () => ascent.destroy());
  beforeNavigate(ascent.stop);
  onNavigate(({ type, from, to }) => {
    if (
      type !== 'link' ||
      !to ||
      from?.route.id !== to.route.id ||
      to.url.hash ||
      from.url.pathname === to.url.pathname ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    )
      return;

    // Keep the gallery at the same height across the route swap, even when the guides
    // have different lengths. Back/forward keep SvelteKit's own saved scroll position.
    const directory = document.getElementById('outros-servicos');
    const card = directory?.querySelector<HTMLAnchorElement>(
      'a[href="' + CSS.escape(to.url.pathname) + '"]',
    );
    if (!directory || !card || window.scrollY < 2) return;
    const rect = card.getBoundingClientRect();
    if (rect.bottom <= 0 || rect.top >= window.innerHeight) return;
    const previousTop = directory.getBoundingClientRect().top;
    const keyboard = card.matches(':focus-visible');

    return () => {
      const current = document.getElementById('outros-servicos');
      const main = current?.closest('main');
      if (!current || !main) return;

      const offset = -(main.getBoundingClientRect().top + window.scrollY);
      const top = current.getBoundingClientRect().top + window.scrollY - previousTop;
      window.scrollTo({ top, behavior: 'instant' });
      ascent.scroll(main, 'default', { offset, keyboard });
    };
  });
</script>

<svelte:head>
  <title>{title}</title>
  <meta name="description" content={guide.lead} />
  <link rel="canonical" href={canonical} />
</svelte:head>
<SocialMetadata {title} description={guide.lead} {canonical} />

{#snippet serviceContacts(onContact: (event: MouseEvent) => void)}
  {#if typeof visit === 'string'}
    <ServiceVisit variant={visit} {onContact} />
  {/if}
{/snippet}

{#key service.slug}
  <SitePage guide guideMessage={guide.intro} serviceVisit={typeof visit === 'string' ? serviceContacts : visit}>
    {#snippet routeContent({ contact })}
      <main class="anm-guide service-guide">
        <GuideCover
          scene={serviceImages[service.slug]}
          title={service.title}
          lead={guide.lead}
          action={guide.action}
          onAction={(opener) => contact(guide.intro, opener)}
        />
        <ServiceJourney {guide} slug={service.slug} {contact} />
        <ServiceGallery current={service.slug} related={guide.related} />
      </main>
    {/snippet}
  </SitePage>
{/key}
