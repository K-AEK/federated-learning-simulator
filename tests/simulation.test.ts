import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG, Simulation, type SimulationConfig } from '../src/core/simulation';

function run(overrides: Partial<SimulationConfig>, rounds: number) {
  const simulation = new Simulation({ ...DEFAULT_CONFIG, ...overrides });
  return Array.from({ length: rounds }, () => simulation.runRound());
}

describe('Simulation', () => {
  it('learns from clean data', () => {
    expect(run({}, 8).at(-1)!.metrics.accuracy).toBeGreaterThan(0.85);
  });

  it('replays exactly from the same seed', () => {
    expect(run({ attack: 'label-flip' }, 2)).toEqual(run({ attack: 'label-flip' }, 2));
  });

  it('shows FedAvg collapsing under model poisoning while the median holds', () => {
    const attack = { attack: 'model-poison' } as const;
    const fedAvg = run({ ...attack, strategy: 'fedavg' }, 8).at(-1)!.metrics.accuracy;
    const median = run({ ...attack, strategy: 'median' }, 8).at(-1)!.metrics.accuracy;
    expect(median).toBeGreaterThan(fedAvg + 0.2);
  });

  it('marks the requested number of attackers, and none when there is no attack', () => {
    const attackers = (config: Partial<SimulationConfig>) =>
      new Simulation({ ...DEFAULT_CONFIG, ...config }).initial.clients.filter((c) => c.isAttacker).length;
    expect(attackers({ attack: 'gaussian-noise', numAttackers: 3 })).toBe(3);
    expect(attackers({ attack: 'none', numAttackers: 3 })).toBe(0);
  });

  it('rejects impossible settings', () => {
    expect(() => new Simulation({ ...DEFAULT_CONFIG, clientsPerRound: 99 })).toThrow(RangeError);
  });
});
