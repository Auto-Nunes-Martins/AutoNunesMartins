import type { Prisma } from '@prisma/client';
import { campaignKey, type SavedCampaign } from '../data/campaignPricing.js';
import { emitActivity } from '../data/activity.js';
import { activityVehicleLabel } from './activityContext.js';

type Vehicle = { brand: string; model: string; year: number; licensePlate: string | null };
const euros = new Intl.NumberFormat('pt-PT', {
  style: 'currency',
  currency: 'EUR',
});
const deadline = new Intl.DateTimeFormat('pt-PT', {
  timeZone: 'Europe/Lisbon',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

function amount(price: string) {
  return euros.format(Number(price)).replace(',00', '');
}

function duration(days: number) {
  return days === 1 ? '1 dia' : days + ' dias';
}

function terms(item: SavedCampaign) {
  const { price, durationDays, startsAt, endsAt } = item;
  return { price, durationDays, startsAt, endsAt };
}

// Use the saved terms, never the latest public price or the original input.
export async function recordCampaignChange(
  tx: Prisma.TransactionClient,
  actorId: string,
  car: Vehicle,
  before: SavedCampaign | undefined,
  after: SavedCampaign | undefined,
) {
  const offer = after ?? before;
  if (!offer) return;
  const { brand, model, year, licensePlate } = car;
  const vehicle = { brand, model, year, licensePlate };
  const label = activityVehicleLabel(vehicle);
  const end = deadline.format(new Date(offer.endsAt)).replace(', ', ' às ');
  const price = amount(offer.price);
  const days = duration(offer.durationDays);
  let message: string;
  if (before && after) {
    const changes: string[] = [];
    if (Number(before.price) !== Number(after.price))
      changes.push('de ' + amount(before.price) + ' para ' + price);
    if (before.durationDays !== after.durationDays)
      changes.push('de ' + duration(before.durationDays) + ' para ' + days);
    if (!changes.length) return;
    message = `Alterou a campanha de ${label} — ${changes.join(' e ')}, até ${end}.`;
  } else if (after) {
    message = `Iniciou uma campanha para ${label} — ${price} por ${days}, até ${end}.`;
  } else {
    message = `Retirou ${label} da campanha antes do fim previsto para ${end} (${price} por ${days}).`;
  }

  await emitActivity(tx, {
    actorId,
    type: 'VEHICLE_UPDATED',
    entityType: 'vehicle',
    entityId: offer.vehicleId,
    message,
    metadata: {
      setting: campaignKey,
      action: !before ? 'started' : after ? 'updated' : 'removed',
      vehicle,
      before: before ? terms(before) : null,
      after: after ? terms(after) : null,
    },
  });
}
