import { describe, expect, it } from 'vitest';
import { projectUpdates } from '../src/core/projection';
import { Rng } from '../src/core/rng';
import { quantile } from '../src/core/stats';
import { aggregate, getStrategy, STRATEGIES, type ClientReport, type Decision } from '../src/core/strategies';

const report = (loss: number, overrides: Partial<ClientReport> = {}): ClientReport => ({
  classCounts: [5, 5, 5, 5, 5, 5, 5, 5],
  sampleLosses: new Array(40).fill(loss),
  lossHistory: [2, 1, loss],
  ...overrides,
});

const fleet = [0.1, 0.4, 0.5, 0.6, 0.7, 3].map((loss) => report(loss));
const selectedIds = (decisions: Decision[]) => decisions.flatMap((d, i) => (d.selected ? [i] : []));

describe('every strategy', () => {
  it.each(STRATEGIES.map((s) => [s.name, s] as const))('%s shares out a total weight of 1', (_, strategy) => {
    const decisions = strategy.decide(fleet, 3, new Rng(1));
    expect(decisions.reduce((total, d) => total + d.weight, 0)).toBeCloseTo(1);
    expect(decisions.every((d) => d.selected || d.weight === 0)).toBe(true);
    if (strategy.usesClientsPerRound) expect(selectedIds(decisions)).toHaveLength(3);
  });
});

describe('client selection', () => {
  it('FedAvg weights clients by dataset size', () => {
    const reports = [report(1), report(1, { sampleLosses: new Array(120).fill(1) })];
    const weights = getStrategy('fedavg').decide(reports, 2, new Rng(1)).map((d) => d.weight);
    expect(weights).toEqual([0.25, 0.75]);
  });

  it('Oort prefers high losses', () => {
    expect(selectedIds(getStrategy('oort').decide(fleet, 2, new Rng(1)))).toEqual([4, 5]);
  });

  it('FedDQA prefers losses that drop', () => {
    const reports = [report(1, { lossHistory: [2, 1.95, 1.9] }), report(1, { lossHistory: [2, 1, 0.3] })];
    expect(selectedIds(getStrategy('feddqa').decide(reports, 1, new Rng(1)))).toEqual([1]);
  });

  it('Irrelevance score prefers large datasets that cover more classes', () => {
    const reports = [report(1, { classCounts: [38, 1, 1, 0, 0, 0, 0, 0] }), report(1)];
    expect(selectedIds(getStrategy('irrelevance').decide(reports, 1, new Rng(1)))).toEqual([1]);
  });

  it('DASA drops both tails of the loss distribution', () => {
    expect(selectedIds(getStrategy('dasa').decide(fleet, 6, new Rng(1)))).toEqual([2, 3]);
  });
});

describe('aggregate', () => {
  const updates = [[1, 1], [2, 2], [900, -900]].map((u) => new Float32Array(u));
  const decide = (weights: number[]): Decision[] =>
    weights.map((weight) => ({ score: 0, selected: weight > 0, weight, reason: '' }));

  it('averages by weight and ignores rejected clients', () => {
    expect([...aggregate(updates, decide([0.25, 0.75, 0]), 'weighted-mean')]).toEqual([1.75, 1.75]);
  });

  it('is not moved by one outlier when using the median', () => {
    expect([...aggregate(updates, decide([1 / 3, 1 / 3, 1 / 3]), 'median')]).toEqual([2, 1]);
  });
});

describe('maths helpers', () => {
  it('interpolates quantiles like NumPy', () => {
    expect(quantile([4, 1, 3, 2], 0.25)).toBeCloseTo(1.75);
  });

  it('preserves the geometry of updates that already lie in a plane', () => {
    const updates = [[3, 0, 0], [0, 2, 0], [-1, 1, 0]].map((u) => new Float32Array(u));
    const { clients, aggregate: target } = projectUpdates(updates, updates[0]);
    expect(Math.hypot(...clients[0])).toBeCloseTo(3);
    expect(Math.hypot(...clients[2])).toBeCloseTo(Math.SQRT2);
    expect(target[0]).toBeCloseTo(clients[0][0]);
    expect(target[1]).toBeCloseTo(clients[0][1]);
  });
});
