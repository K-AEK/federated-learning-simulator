/** Compare every strategy under every scenario and print a Markdown table. */
import type { Attack } from '../src/core/attacks';
import type { Distribution } from '../src/core/partition';
import { DEFAULT_CONFIG, Simulation, type SimulationConfig } from '../src/core/simulation';
import { mean } from '../src/core/stats';
import { STRATEGIES } from '../src/core/strategies';

const SEEDS = [1, 2, 3, 4, 5];
const FINAL_ROUNDS = 3;
const ATTACKS: Attack[] = ['none', 'gaussian-noise', 'label-flip', 'model-poison'];
const DISTRIBUTIONS: Distribution[] = ['iid', 'severe'];

/** Accuracy averaged over the last few rounds, which smooths out single-round luck. */
function finalAccuracy(config: SimulationConfig): number {
  const simulation = new Simulation(config);
  const accuracies = Array.from({ length: config.rounds }, () => simulation.runRound().metrics.accuracy);
  return mean(accuracies.slice(-FINAL_ROUNDS));
}

const columns = DISTRIBUTIONS.flatMap((distribution) =>
  ATTACKS.map((attack) => ({ distribution, attack })),
);

console.log(`| Strategy | ${columns.map((c) => `${c.distribution} / ${c.attack}`).join(' | ')} |`);
console.log(`|---|${columns.map(() => '--:').join('|')}|`);
for (const strategy of STRATEGIES) {
  const cells = columns.map((column) => {
    const runs = SEEDS.map((seed) =>
      finalAccuracy({ ...DEFAULT_CONFIG, ...column, seed, strategy: strategy.id }),
    );
    return `${(mean(runs) * 100).toFixed(1)}%`;
  });
  console.log(`| ${strategy.name} | ${cells.join(' | ')} |`);
}
