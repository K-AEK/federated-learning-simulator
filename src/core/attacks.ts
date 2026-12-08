import type { Rng } from './rng';
import type { Dataset } from './signs';

export type Attack = 'none' | 'gaussian-noise' | 'label-flip' | 'model-poison';

/** Corrupt a client's local data. `strength` is in [0, 1]. The input is left untouched. */
export function corruptDataset(data: Dataset, attack: Attack, strength: number, rng: Rng): Dataset {
  if (attack === 'gaussian-noise') {
    return {
      labels: data.labels,
      images: data.images.map((image) =>
        image.map((value) => Math.max(0, Math.min(1, value + rng.normal(0, strength)))),
      ),
    };
  }
  if (attack === 'label-flip') {
    const present = [...new Set(data.labels)];
    const labels = [...data.labels];
    if (present.length > 1) {
      for (const i of rng.sample(labels.length, Math.round(strength * labels.length))) {
        const alternatives = present.filter((label) => label !== data.labels[i]);
        labels[i] = alternatives[rng.int(alternatives.length)];
      }
    }
    return { images: data.images, labels };
  }
  return data;
}

/** At full strength, a poisoned update is three times as large as the honest one. */
const MAX_POISON_SCALE = 3;

/** Replace an honest update with one pointing the opposite way. */
export function poisonUpdate(update: Float32Array, strength: number): Float32Array {
  return update.map((value) => -MAX_POISON_SCALE * strength * value);
}
