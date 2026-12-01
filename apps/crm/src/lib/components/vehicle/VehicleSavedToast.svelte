<script lang="ts">
  import { onDestroy } from 'svelte';
  import { ArrowUpRight, Check, Car } from 'lucide-svelte';
  let {
    title,
    label,
    detail,
    imageUrl,
    ownedUrl = false,
    onlineUrl,
  }: {
    title: string;
    label: string;
    detail: string;
    imageUrl?: string;
    ownedUrl?: boolean;
    onlineUrl?: string;
  } = $props();
  let failed = $state(false);
  onDestroy(() => {
    if (ownedUrl && imageUrl) URL.revokeObjectURL(imageUrl);
  });
</script>

<div class="vehicle-success status-surface" data-tone="success">
  <div class="vehicle-image">{#if imageUrl && !failed}<img src={imageUrl} alt="" onerror={() => failed = true} />{:else}<Car size={25} />{/if}<span class="status-surface-icon"><Check size={12} aria-hidden="true" /></span></div>
  <div class="copy"><strong>{title}</strong><p>{label}</p><small>{detail}</small>{#if onlineUrl}<a href={onlineUrl} target="_blank" rel="noopener noreferrer"><span>Ver online</span><ArrowUpRight size={15} aria-hidden="true" /></a>{/if}</div>
</div>

<style>
  .vehicle-success {
    display: flex;
    align-items: center;
    gap: 15px;
    width: min(420px, calc(100vw - 40px));
    max-width: 100%;
    min-width: 0;
    padding: 18px;
    padding-right: 36px;
    box-sizing: border-box;
    overflow: hidden;
    border-radius: 8px;
    box-shadow: 0 12px 32px #0003;
  }
  .vehicle-image {
    position: relative;
    flex: 0 0 104px;
    display: grid;
    place-items: center;
    width: 104px;
    aspect-ratio: 4 / 3;
    overflow: hidden;
    background: var(--color-bg-2);
    border-radius: 4px;
  }
  img {
    position: absolute;
    inset: 0;
    display: block;
    width: 100%;
    height: 100%;
    max-width: 100%;
    max-height: 100%;
    object-fit: cover;
  }
  .vehicle-image > span {
    position: absolute;
    right: 3px;
    bottom: 3px;
    display: grid;
    place-items: center;
    width: 21px;
    height: 21px;
    border: 2px solid var(--status-surface);
    border-radius: 50%;
  }
  .copy {
    flex: 1 1 0;
    min-width: 0;
    overflow-wrap: anywhere;
  }
  strong {
    font-size: 14px;
    line-height: 1.35;
    font-weight: 600;
  }
  p {
    margin: 4px 0;
    font-size: 13px;
    overflow-wrap: anywhere;
  }
  small {
    display: block;
    font-size: 11px;
    line-height: 1.45;
  }
  a {
    display: inline-flex;
    align-items: center;
    min-height: 36px;
    margin-top: 6px;
    gap: 5px;
    font-size: 12px;
    font-weight: 600;
    color: inherit;
    text-decoration: none;
  }
  a > span { position: relative; }
  a > span::after {
    content: '';
    position: absolute;
    inset: auto 0 -2px;
    height: 1px;
    background: currentColor;
    transform: scaleX(0);
    transform-origin: left;
  }
  a:is(:hover,:focus-visible) > span::after { transform: scaleX(1); }
  @media (prefers-reduced-motion: no-preference) {
    a > span::after { transition: transform 420ms ease; }
    a :global(svg) { transition: transform 220ms ease; }
    a:is(:hover,:focus-visible) :global(svg) { transform: translate(3px, -3px); }
  }

  a:focus-visible {
    border-radius: 3px;
  }
  @media (max-width: 480px) {
    .vehicle-success {
      gap: 12px;
      padding: 16px;
    }
    .vehicle-image {
      flex-basis: 68px;
      width: 68px;
      aspect-ratio: 1;
    }
  }
</style>
