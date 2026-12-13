// Preview-only destinations never enter a save request.
export const publicationFormats = {
  instagram: 'Instagram',
  olx: 'OLX',
  standvirtual: 'Standvirtual',
  piscapisca: 'PiscaPisca',
} as const;
export type PublicationFormat = keyof typeof publicationFormats;
