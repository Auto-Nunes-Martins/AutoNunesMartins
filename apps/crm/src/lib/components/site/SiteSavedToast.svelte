<script lang="ts">
  import { Check, Star, Tag, MessageSquare } from 'lucide-svelte';
  import CampaignVehiclePhoto from '../vehicle/CampaignVehiclePhoto.svelte';
  import type { SiteSaveSummary } from './siteSaveFeedback';
  let { summary }: { summary: SiteSaveSummary } = $props();
  let imageFailed = $state(false);
</script>

<div class="site-saved saved-toast status-surface" data-tone="success" data-site-save={summary.kind}>
    <div class="visual saved-toast-media" class:avatar={summary.kind === 'review'} aria-hidden="true">
      {#if summary.imageUrl && !imageFailed}
        <img
          src={summary.imageUrl}
          alt=""
          style:object-position={summary.imagePosition ?? '50% 50%'}
          onerror={() => (imageFailed = true)}
        />
      {:else if summary.vehicleId}
        <CampaignVehiclePhoto vehicleId={summary.vehicleId} compact />
      {:else if summary.kind === 'review'}<MessageSquare size={24} />
      {:else if summary.kind === 'highlight'}<Star size={24} />
      {:else}<Tag size={24} />{/if}
    </div>
    <div class="copy saved-toast-copy">
      <div class="saved-toast-title">
        <span class="status-surface-icon"><Check size={12} aria-hidden="true" /></span>
        <strong>{summary.title}</strong>
      </div>
      <p class="label">{summary.label}</p>
      {#if summary.rating !== undefined}<div class="rating">
          <Star size={13} fill="currentColor" aria-hidden="true" /><span
            >{summary.rating.toLocaleString('pt-PT')} de 5 estrelas</span
          >
        </div>{/if}
      {#if summary.excerpt}<p class="excerpt">{summary.excerpt}</p>{/if}
      <p class="detail">{summary.detail}</p>
    </div>
</div>

<style>
  .site-saved[data-site-save='review'] { --saved-preview-size: 54px; }
  .avatar {
    aspect-ratio: 1;
    border-radius: 50%;
  }
  .visual :global(.cover) {
    height: 100%;
  }
  p {
    margin: 0;
  }
  .label {
    margin-top: 4px;
    font-size: 13px;
    line-height: 1.45;
    font-weight: 550;
  }
  .detail,
  .excerpt {
    margin-top: 4px;
    font-size: 12px;
    line-height: 1.45;
  }
  .excerpt {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    overflow: hidden;
  }
  .rating {
    display: flex;
    align-items: center;
    gap: 5px;
    margin-top: 4px;
    font-size: 11px;
  }
</style>
