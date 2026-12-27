import { roadScenes } from './roadScenes';

export const sections = ['hero', 'catalog', 'pause', 'visit'] as const;
export type Selection = Record<(typeof sections)[number], number>;
const scene = (hero: number, catalog: number, pause: number, visit: number): Selection =>
  ({ hero, catalog, pause, visit });

// Reordering photographs in one section must not change the live sequence.
function theme(name: string) {
  function frame(section: keyof Selection) {
    const index = roadScenes[section].findIndex(option => option.name === name);
    if (index < 0) throw new Error(`Missing ${section} background for ${name}`);
    return index;
  }
  return { name, frames: scene(frame('hero'), frame('catalog'), frame('pause'), frame('visit')) };
}
export const concepts = [theme('Serra'), theme('Ponte'), theme('Luz e sombra')] as const;
export const backgroundCycle = concepts.map(({ frames }) => frames);

export const same = (a: Selection, b: Selection) => sections.every(key => a[key] === b[key]);
