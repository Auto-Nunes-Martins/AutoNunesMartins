<script lang="ts">
  import {
    CarFront, CircleDashed, Ellipsis, Globe, MessagesSquare, Store, Tag, UserRoundCheck, UsersRound,
  } from 'lucide-svelte';
  import type { SaleOrigin } from '@anm/types';

  let { value }: { value: string } = $props();
  const icons = {
    UNKNOWN: CircleDashed,
    WEBSITE: Globe,
    WALK_IN: Store,
    STANDVIRTUAL: CarFront,
    OLX: Tag,
    SOCIAL_MEDIA: MessagesSquare,
    REFERRAL: UsersRound,
    RETURNING_CUSTOMER: UserRoundCheck,
    OTHER: Ellipsis,
  } satisfies Record<SaleOrigin, typeof Globe>;
  const Icon = $derived(icons[value as SaleOrigin] ?? CircleDashed);
</script>

<span class="origin-icon" aria-hidden="true">
  <Icon size={16} strokeWidth={1.75} />
</span>

<style>
  .origin-icon { display: grid; place-items: center; flex: none; color: var(--color-text-muted); }
</style>
