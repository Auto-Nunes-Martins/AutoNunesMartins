<script lang="ts">
  import { onMount } from 'svelte';
  import { beforeNavigate, onNavigate } from '$app/navigation';
  import { page } from '$app/state';
  import { createAnchorScroller } from '$lib/features/motion/slowAnchor';
  import SitePage from '$lib/features/layout/SitePage.svelte';
  import SocialMetadata from '$lib/components/SocialMetadata.svelte';
  import GuideCover from '$lib/features/services/GuideCover.svelte';
  import { serviceImages } from '$lib/features/services/serviceImages';
  import Faq from '$lib/features/ui/Faq.svelte';
  import { serviceQuestions } from '$lib/features/ui/pageQuestions';
  import ServiceJourney from '$lib/features/services/ServiceJourney.svelte';
  import ServiceGallery from '$lib/features/services/ServiceGallery.svelte';
  import { servicePath } from '$lib/features/services/services';
  import '$lib/features/services/guide.css';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();
  const service = $derived(data.service);
  const guide = $derived(data.guide);
  const title = $derived((guide.searchTitle ?? service.title) + ' em Castelo Branco — Auto Nunes Martins');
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
    // Let SvelteKit reset scroll immediately on mobile. Only the new content enters.
    if (window.matchMedia('(max-width: 1000px), (pointer: coarse)').matches) {
      return () => {
        const content = document.querySelector<HTMLElement>('main.service-guide');
        const timing = { duration: 230, easing: 'cubic-bezier(.22,.7,.25,1)' };
        content?.animate([{ opacity: 0.55 }, { opacity: 1 }], timing);
        content?.querySelector('.cover .frame')?.animate(
          [{ transform: 'translateY(7px)' }, { transform: 'translateY(0)' }],
          timing,
        );
      };
    }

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
  <meta name="description" content={guide.description} />
  <link rel="canonical" href={canonical} />
</svelte:head>
<SocialMetadata {title} description={guide.description} {canonical} />

<SitePage guide guideMessage={guide.intro}>
  {#snippet routeContent({ contact })}
    {#key service.slug}
      <main class="anm-guide service-guide">
        <GuideCover
          scene={serviceImages[service.slug]}
          title={service.title}
          lead={guide.lead}
          action={guide.action}
          onAction={(opener) => contact(guide.intro, opener)}
        />
        <ServiceJourney {guide} slug={service.slug} {contact} />
        <Faq questions={serviceQuestions[service.slug]} />
        <ServiceGallery current={service.slug} related={guide.related} />
      </main>
    {/key}
  {/snippet}
</SitePage>
