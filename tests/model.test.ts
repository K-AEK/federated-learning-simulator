import { describe, expect, it } from 'vitest';
import { accumulateGradient, createModel, evaluate, PARAMETER_COUNT, predict, train } from '../src/core/model';
import { Rng } from '../src/core/rng';
import { createDataset } from '../src/core/signs';

const data = createDataset(240, new Rng(1));

describe('model', () => {
  it('back-propagates the same gradient as finite differences', () => {
    const params = createModel(new Rng(2));
    const grad = new Float32Array(PARAMETER_COUNT);
    accumulateGradient(params, data.images[0], data.labels[0], grad);

    const lossAt = (index: number, delta: number) => {
      const moved = params.slice();
      moved[index] += delta;
      return -Math.log(predict(moved, data.images[0])[data.labels[0]]);
    };
    const rng = new Rng(3);
    const hiddenWeights = Array.from({ length: 20 }, () => rng.int(PARAMETER_COUNT));
    const outputLayer = Array.from({ length: 20 }, (_, i) => PARAMETER_COUNT - 1 - i * 5);
    for (const index of [...hiddenWeights, ...outputLayer]) {
      const numeric = (lossAt(index, 1e-2) - lossAt(index, -1e-2)) / 2e-2;
      expect(grad[index]).toBeCloseTo(numeric, 2);
    }
  });

  it('learns, and leaves the initial weights untouched', () => {
    const initial = createModel(new Rng(2));
    const copy = initial.slice();
    const options = { epochs: 15, batchSize: 16, learningRate: 0.05 };
    const { params, epochLosses } = train(initial, data, options, new Rng(4));
    expect(initial).toEqual(copy);
    expect(epochLosses.at(-1)!).toBeLessThan(epochLosses[0] / 3);
    expect(evaluate(params, createDataset(200, new Rng(5))).accuracy).toBeGreaterThan(0.8);
  });
});
