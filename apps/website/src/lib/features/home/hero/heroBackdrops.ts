import { cornerFacade } from '../sceneCombinations';

export const heroBackdrop = {
  ...cornerFacade,
  focus: '50% 59%',
  mobileFocus: '53% 42%',
} as const;

// Allow for the entry animation's maximum 1.055 scale.
export const desktopHeroSizes = '(max-width: 1050px) max(105.5vw, 158.25vh), max(105.5vw, 131.875vh)';
