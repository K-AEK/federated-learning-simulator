import { describe, expect, it } from 'vitest';
import { corruptDataset } from '../src/core/attacks';
import { MIN_CLIENT_SAMPLES, partition } from '../src/core/partition';
import { Rng } from '../src/core/rng';
import { countClasses, createDataset, IMAGE_PIXELS, NUM_CLASSES } from '../src/core/signs';

const dataset = createDataset(480, new Rng(1));

describe('createDataset', () => {
  it('is balanced, valid and reproducible', () => {
    expect(countClasses(dataset.labels)).toEqual(new Array(NUM_CLASSES).fill(60));
    expect(dataset.images.every((image) => image.length === IMAGE_PIXELS)).toBe(true);
    expect(dataset.images.every((image) => image.every((v) => v >= 0 && v <= 1))).toBe(true);
    expect(createDataset(480, new Rng(1))).toEqual(dataset);
  });
});

describe('partition', () => {
  it.each(['iid', 'moderate', 'severe'] as const)('gives each sample to one client (%s)', (distribution) => {
    const shards = partition(dataset, 12, distribution, new Rng(2));
    const images = shards.flatMap((shard) => shard.images);
    expect(images).toHaveLength(480);
    expect(new Set(images).size).toBe(480);
    expect(Math.min(...shards.map((s) => s.labels.length))).toBeGreaterThanOrEqual(MIN_CLIENT_SAMPLES);
  });

  it('gets more skewed from iid to severe', () => {
    const largestClassShare = (distribution: 'iid' | 'moderate' | 'severe') => {
      const shards = partition(dataset, 12, distribution, new Rng(2));
      const shares = shards.map((s) => Math.max(...countClasses(s.labels)) / s.labels.length);
      return shares.reduce((a, b) => a + b) / shares.length;
    };
    expect(largestClassShare('moderate')).toBeGreaterThan(largestClassShare('iid'));
    expect(largestClassShare('severe')).toBeGreaterThan(largestClassShare('moderate'));
  });
});

describe('corruptDataset', () => {
  it('flips exactly the requested share of labels', () => {
    const flipped = corruptDataset(dataset, 'label-flip', 0.5, new Rng(3));
    expect(flipped.labels.filter((label, i) => label !== dataset.labels[i])).toHaveLength(240);
    expect(flipped.images).toBe(dataset.images);
  });

  it('adds noise without touching labels or leaving the valid range', () => {
    const noisy = corruptDataset(dataset, 'gaussian-noise', 0.8, new Rng(3));
    expect(noisy.labels).toEqual(dataset.labels);
    expect(noisy.images[0]).not.toEqual(dataset.images[0]);
    expect(noisy.images.every((image) => image.every((v) => v >= 0 && v <= 1))).toBe(true);
  });
});
