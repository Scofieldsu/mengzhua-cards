import type { BreedId } from '../content/pets';

export type PatternKind = 'stripes' | 'points' | 'solid' | 'patches' | 'tabby' | 'tuxedo' | 'curls';
export type SpecialFx = 'stars' | 'feathers' | 'planets' | 'cards' | 'cakes' | 'leaves' | 'files' | 'bubbles' | 'petals' | 'snow';

export interface BreedLook {
  id: BreedId;
  /** 猫没有这个字段，走 PetView；其他动物走 AnimalPetView */
  species?: 'dog' | 'other';
  base: string;
  belly: string;
  eye: string;
  innerEar: string;
  pattern: PatternKind;
  patternColor: string;
  patternColor2: string;
  /** 布偶：脸颊和尾巴加一圈蓬毛 */
  fluff: boolean;
  /** 猫的耳朵：默认、带簇毛（缅因）、又高又大（阿比西尼亚）、低低地往两边张（德文） */
  ears?: 'tuft' | 'tall' | 'bat';
  /** 10 级专属动作飘落的小东西 */
  special: SpecialFx;
}

export const BREEDS: Record<BreedId, BreedLook> = {
  orange: { id: 'orange', base: '#F4A25A', belly: '#FFF6EA', eye: '#E8A317', innerEar: '#F6B3BD', pattern: 'stripes', patternColor: '#D9783A', patternColor2: '#D9783A', fluff: false, special: 'stars' },
  ragdoll: { id: 'ragdoll', base: '#FFF6EE', belly: '#FFF6EE', eye: '#6BA3D6', innerEar: '#F6B3BD', pattern: 'points', patternColor: '#C4A484', patternColor2: '#C4A484', fluff: true, special: 'feathers' },
  british: { id: 'british', base: '#8E9AAB', belly: '#C5CED6', eye: '#E2B23A', innerEar: '#F3C2CB', pattern: 'solid', patternColor: '#8E9AAB', patternColor2: '#8E9AAB', fluff: false, special: 'planets' },
  siamese: { id: 'siamese', base: '#F3E6D0', belly: '#F3E6D0', eye: '#5B8DEF', innerEar: '#E7B8C0', pattern: 'points', patternColor: '#6B4A3A', patternColor2: '#6B4A3A', fluff: false, special: 'cards' },
  calico: { id: 'calico', base: '#FFFAF3', belly: '#FFFAF3', eye: '#5EA85A', innerEar: '#F6B3BD', pattern: 'patches', patternColor: '#F3A35C', patternColor2: '#3D3536', fluff: false, special: 'cakes' },
  lihua: { id: 'lihua', base: '#A89078', belly: '#FFF6EA', eye: '#5EA85A', innerEar: '#F0B8C2', pattern: 'tabby', patternColor: '#3A3330', patternColor2: '#3A3330', fluff: false, special: 'leaves' },
  tuxedo: { id: 'tuxedo', base: '#FFFAF3', belly: '#FFFAF3', eye: '#E2B23A', innerEar: '#F6B3BD', pattern: 'tuxedo', patternColor: '#2F2B2C', patternColor2: '#2F2B2C', fluff: false, special: 'files' },
  maine: { id: 'maine', base: '#B98A62', belly: '#FBEBD3', eye: '#7DB04E', innerEar: '#F3C0B4', pattern: 'tabby', patternColor: '#7A5236', patternColor2: '#7A5236', fluff: true, ears: 'tuft', special: 'leaves' },
  abyssinian: { id: 'abyssinian', base: '#DE9A5E', belly: '#FCE6C6', eye: '#6FAE5C', innerEar: '#F8C3B4', pattern: 'solid', patternColor: '#A9643A', patternColor2: '#A9643A', fluff: false, ears: 'tall', special: 'stars' },
  devon: { id: 'devon', base: '#B48C70', belly: '#E3CBB3', eye: '#7FC0E0', innerEar: '#E8B5A8', pattern: 'curls', patternColor: '#8A6750', patternColor2: '#8A6750', fluff: false, ears: 'bat', special: 'planets' },
  shiba: { id: 'shiba', species: 'dog', base: '#E09A55', belly: '#FFF4E2', eye: '#3E2C22', innerEar: '#F3BFB4', pattern: 'solid', patternColor: '#C47A3A', patternColor2: '#C47A3A', fluff: false, special: 'stars' },
  corgi: { id: 'corgi', species: 'dog', base: '#E3A05C', belly: '#FFF9F0', eye: '#3E2C22', innerEar: '#F6C6BA', pattern: 'patches', patternColor: '#C9803F', patternColor2: '#C9803F', fluff: false, special: 'leaves' },
  golden: { id: 'golden', species: 'dog', base: '#EDC27C', belly: '#FBE8C4', eye: '#3E2C22', innerEar: '#D2A683', pattern: 'solid', patternColor: '#D09B52', patternColor2: '#D09B52', fluff: true, special: 'petals' },
  husky: { id: 'husky', species: 'dog', base: '#A3AFBC', belly: '#FFFFFF', eye: '#8CCBEC', innerEar: '#E6C4C4', pattern: 'patches', patternColor: '#66758A', patternColor2: '#66758A', fluff: false, special: 'snow' },
  samoyed: { id: 'samoyed', species: 'dog', base: '#FFFDF6', belly: '#FFFFFF', eye: '#2F2A28', innerEar: '#F6CFC8', pattern: 'solid', patternColor: '#DDD3C0', patternColor2: '#DDD3C0', fluff: true, special: 'feathers' },
  bichon: { id: 'bichon', species: 'dog', base: '#FFFBF2', belly: '#FFFFFF', eye: '#2F2A28', innerEar: '#E8D2C4', pattern: 'solid', patternColor: '#E2D3BC', patternColor2: '#E2D3BC', fluff: true, special: 'cakes' },
  border: { id: 'border', species: 'dog', base: '#4A4B52', belly: '#FFFFFF', eye: '#A9763F', innerEar: '#C9A9A5', pattern: 'tuxedo', patternColor: '#33343A', patternColor2: '#33343A', fluff: true, special: 'planets' },
  'red-panda': { id: 'red-panda', species: 'other', base: '#CE7443', belly: '#4A3630', eye: '#2F2622', innerEar: '#F4D9C5', pattern: 'patches', patternColor: '#FFF3E2', patternColor2: '#FFF3E2', fluff: true, special: 'leaves' },
  penguin: { id: 'penguin', species: 'other', base: '#3C4048', belly: '#FBFBF6', eye: '#23272B', innerEar: '#3C4048', pattern: 'tuxedo', patternColor: '#B4BBC4', patternColor2: '#D3D8DE', fluff: false, special: 'snow' },
  rabbit: { id: 'rabbit', species: 'other', base: '#EFCFA6', belly: '#FFF9EF', eye: '#4A342C', innerEar: '#F5BCC2', pattern: 'solid', patternColor: '#D6AC7E', patternColor2: '#D6AC7E', fluff: false, special: 'petals' },
  hamster: { id: 'hamster', species: 'other', base: '#E6B06C', belly: '#FFF7E8', eye: '#2F2622', innerEar: '#F3C4B8', pattern: 'patches', patternColor: '#B97F42', patternColor2: '#B97F42', fluff: false, special: 'cakes' },
  panda: { id: 'panda', species: 'other', base: '#FFFEFA', belly: '#FFFFFF', eye: '#7A5540', innerEar: '#3A3638', pattern: 'patches', patternColor: '#3A3638', patternColor2: '#3A3638', fluff: false, special: 'leaves' },
  otter: { id: 'otter', species: 'other', base: '#A99886', belly: '#E9E0D4', eye: '#2F2622', innerEar: '#D8C2B2', pattern: 'patches', patternColor: '#85766A', patternColor2: '#85766A', fluff: false, special: 'bubbles' },
  duck: { id: 'duck', species: 'other', base: '#FFFDF6', belly: '#FBF1DA', eye: '#2F2622', innerEar: '#FFFDF6', pattern: 'solid', patternColor: '#F2A04A', patternColor2: '#F2A04A', fluff: false, special: 'feathers' },
  capybara: { id: 'capybara', species: 'other', base: '#C0946A', belly: '#DDBB96', eye: '#33261F', innerEar: '#E2B89A', pattern: 'solid', patternColor: '#86664F', patternColor2: '#86664F', fluff: false, special: 'bubbles' },
  hedgehog: { id: 'hedgehog', species: 'other', base: '#FBE7CB', belly: '#FFF6E6', eye: '#2F2622', innerEar: '#F3C0B4', pattern: 'patches', patternColor: '#8A6A52', patternColor2: '#A5836A', fluff: false, special: 'leaves' },
  seal: { id: 'seal', species: 'other', base: '#F4F7FB', belly: '#FFFFFF', eye: '#22252B', innerEar: '#DCE4EE', pattern: 'solid', patternColor: '#A9B7C8', patternColor2: '#A9B7C8', fluff: false, special: 'snow' },
};

export function breedLook(id: BreedId): BreedLook {
  return BREEDS[id];
}
