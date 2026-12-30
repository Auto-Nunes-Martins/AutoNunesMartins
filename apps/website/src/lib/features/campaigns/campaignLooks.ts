export const campaignLooks = [
  { id: 'compacto', label: 'Compacto' },
  { id: 'bilhete', label: 'Bilhete' },
  { id: 'dupla', label: 'Dois preços' },
  { id: 'suave', label: 'Suave' },
  { id: 'grafite', label: 'Grafite' },
] as const;

export type CampaignLook = (typeof campaignLooks)[number]['id'];

export function campaignLook(value?: string | null): CampaignLook {
  return campaignLooks.find(({ id }) => id === value)?.id ?? campaignLooks[0].id;
}

export function adjacentLook(current: CampaignLook, step: 1 | -1): CampaignLook {
  const index = campaignLooks.findIndex(({ id }) => id === current);
  return campaignLooks[(index + step + campaignLooks.length) % campaignLooks.length]!.id;
}
