<script lang="ts">
  import { vehicleDetailRuntime } from '$lib/vehicleDetailRuntime';
  import SitePage from '$lib/features/layout/SitePage.svelte';
  import type { PageData } from './$types';
  let { data }: { data: PageData } = $props();
</script>

<!-- Inline on successful listings only. The route stylesheet itself may be unavailable. -->
<svelte:head>
  <style>
    [data-preserved-listing] { display: contents; }
    :is([data-preserved-listing], html[data-site-styles="unavailable"]) [data-vehicle-document] :is(button:not([data-swipe-surface]), .photo-image-actions,
      .detail-thumbnails-frame, .photo-counter, .photo-controls, .detail-compare, .detail-band,
      .story-section.visit, .message-card, .original-form-divider, .map-resize-handle,
      .related-grid[role="status"]) { display: none !important; }
    @media (scripting: none) {
      [data-vehicle-document] :is(button:not([data-swipe-surface]), .photo-image-actions,
        .detail-thumbnails-frame, .photo-counter, .photo-controls, .detail-compare, .detail-band,
        .story-section.visit, .message-card, .original-form-divider, .map-resize-handle,
        .related-grid[role="status"]) { display: none !important; }
      html:has([data-vehicle-document]) #site-style-fallback { display: none; }
      html:has([data-vehicle-document]) #site-document { display: contents; }
    }
    html[data-site-styles="unavailable"]:has([data-vehicle-document]) #site-style-fallback { display: none; }
    html[data-site-styles="unavailable"]:has([data-vehicle-document]) #site-document { display: contents; }
    html[data-site-styles="unavailable"] [data-vehicle-document] {
      box-sizing: border-box;
      font: 16px/1.5 system-ui, sans-serif;
      overflow-wrap: anywhere;
      padding: 20px;
    }
    html[data-site-styles="unavailable"] [data-vehicle-document] > :not(.vehicle-page),
    html[data-site-styles="unavailable"] [data-vehicle-document] :is(.detail-top-actions, .detail-band,
      .photo-rail-slide[inert], .detail-photo-compare) { display: none !important; }
    html[data-site-styles="unavailable"] [data-vehicle-document] .breadcrumb-trail ol {
      display: flex; padding: 0; gap: 6px; flex-wrap: wrap; list-style: none;
    }
    html[data-site-styles="unavailable"] [data-vehicle-document] .vehicle-page {
      max-width: 720px; margin: auto;
    }
    html[data-site-styles="unavailable"] [data-vehicle-document] .vehicle-layout {
      display: block; width: 100%; padding: 0;
    }
    html[data-site-styles="unavailable"] [data-vehicle-document] .purchase {
      position: static; padding: 20px 0; max-height: none;
    }
    html[data-site-styles="unavailable"] [data-vehicle-document] :is(.vehicle-photo, .vehicle-photography,
      .vehicle-gallery, .vehicle-photo-stage, [data-swipe-surface], .photo-rail) {
      width: 100%; height: auto; padding: 0; border: 0; position: static;
    }
    html[data-site-styles="unavailable"] [data-vehicle-document] .vehicle-photo img { width: 100%; }
    html[data-site-styles="unavailable"] [data-vehicle-document] img {
      display: block; max-width: 100%; height: auto; opacity: 1;
    }
    html[data-site-styles="unavailable"] [data-vehicle-document] .purchase-price strong {
      display: block; font-size: 1.5em;
    }
    html[data-site-styles="unavailable"] [data-vehicle-document] .quick-specs {
      display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin: 20px 0;
    }
    html[data-site-styles="unavailable"] [data-vehicle-document] .quick-specs small { display: block; }
    html[data-site-styles="unavailable"] [data-vehicle-document] .plug-in {
      display: block; white-space: nowrap;
    }
    html[data-site-styles="unavailable"] [data-vehicle-document] .purchase-call {
      display: inline-flex; gap: 8px; align-items: center; padding: 12px 20px;
      border-radius: 32px; background: #e30613; color: white; text-decoration: none;
    }
  </style>
</svelte:head>

<SitePage
  publicVehicle={data.vehicle}
  relatedVehicles={data.relatedVehicles}
  galleryRuntime={vehicleDetailRuntime}
/>
