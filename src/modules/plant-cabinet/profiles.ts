import type { ShelfId, SpeciesId, Stage } from './model';

interface SpeciesProfile {
  name: string;
  scientificName: string;
  targetLux: readonly [number, number];
  watering: string;
  humidity: string;
  source: { label: string; url: string };
}

export const SHELF_LABELS = { top: 'Oben', middle: 'Mitte', bottom: 'Unten' } satisfies Record<ShelfId, string>;

export const STAGE_LABELS = {
  young: 'Jungpflanze',
  growing: 'Heranwachsende Pflanze',
  mature: 'Ausgewachsene Pflanze',
} satisfies Record<Stage, string>;

export const LAMP_NAME = 'Cosmorrow LED · 20 W · 50 cm · 6500 K';
export const LAMP_SOURCE = 'https://www.secretjardin.com/wp-content/uploads/2022/04/20220412-SPEC-COSMORROW.pdf';
export const LIGHT_GUIDE = 'https://extension.umn.edu/garden-and-home/yard-and-garden/gardening-in-minnesota/lighting-for-indoor-plants';
export const LOW_LIGHT_GUIDE = 'https://gardeningsolutions.ifas.ufl.edu/plants/houseplants/light-for-houseplants/';

// Rounded planning bands for medium indoor light. Plants still vary by cultivar and exposure duration.
export const PROFILES: Record<SpeciesId, SpeciesProfile> = {
  monstera: {
    name: 'Monstera deliciosa',
    scientificName: 'Monstera deliciosa',
    targetLux: [2700, 10800],
    watering: 'Giesse, wenn die oberste Substratschicht angetrocknet ist. Lass überschüssiges Wasser ablaufen.',
    humidity: 'Mittlere bis hohe Luftfeuchtigkeit bevorzugt.',
    source: { label: 'RHS · Monstera', url: 'https://www.rhs.org.uk/plants/swiss-cheese-plants' },
  },
  alocasia: {
    name: 'Alocasia',
    scientificName: 'Alocasia spp.',
    targetLux: [2700, 10800],
    watering: 'In der Wachstumszeit giessen, wenn das Substrat oben angetrocknet ist. Während der Ruhephase weniger giessen.',
    humidity: 'Während der Wachstumszeit mittlere bis hohe Luftfeuchtigkeit bevorzugt.',
    source: { label: 'RHS · Alocasia', url: 'https://www.rhs.org.uk/plants/alocasia/growing-guide' },
  },
  pothos: {
    name: 'Efeutute',
    scientificName: 'Epipremnum aureum',
    targetLux: [1100, 5400],
    watering: 'Lass die obersten zwei Zentimeter Substrat zwischen dem Giessen trocknen.',
    humidity: 'Übliche Raumluft ist ausreichend.',
    source: { label: 'RHS · Efeutute', url: 'https://www.rhs.org.uk/plants/epipremnum/growing-guide' },
  },
};
