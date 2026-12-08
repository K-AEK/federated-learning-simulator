import { DEFAULT_CONFIG, type SimulationConfig } from '../core/simulation';

export interface Preset {
  name: string;
  hint: string;
  config: SimulationConfig;
}

export const PRESETS: readonly Preset[] = [
  {
    name: 'Clean fleet',
    hint: 'Balanced data, no attackers. The baseline.',
    config: DEFAULT_CONFIG,
  },
  {
    name: 'Specialised vehicles',
    hint: 'Each vehicle mostly sees a few kinds of sign.',
    config: { ...DEFAULT_CONFIG, distribution: 'severe' },
  },
  {
    name: 'Flipped labels',
    hint: 'Four specialised vehicles train on wrong labels.',
    config: { ...DEFAULT_CONFIG, distribution: 'severe', attack: 'label-flip', strategy: 'dasa' },
  },
  {
    name: 'Poisoned models',
    hint: 'Four vehicles push the model backwards.',
    config: { ...DEFAULT_CONFIG, attack: 'model-poison' },
  },
];
