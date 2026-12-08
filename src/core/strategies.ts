/**
 * Aggregation strategies: how the server decides which clients to trust, and how much.
 *
 * Each strategy turns the clients' reports into one decision per client. The
 * server then combines the selected updates, see `aggregate`.
 */
import type { Rng } from './rng';
import { mean, quantile, standardDeviation } from './stats';

export type StrategyId = 'fedavg' | 'oort' | 'feddqa' | 'irrelevance' | 'dasa' | 'median';

/** Everything a client tells the server besides its weights. No raw data. */
export interface ClientReport {
  classCounts: number[];
  /** Loss of each local sample, measured after local training. */
  sampleLosses: number[];
  /** Mean loss of every local epoch since the first round. */
  lossHistory: number[];
}

export interface Decision {
  /** The quantity the strategy ranks or filters on. */
  score: number;
  selected: boolean;
  /** Share of this client in the new global model. Selected weights sum to 1. */
  weight: number;
  reason: string;
}

export interface Strategy {
  id: StrategyId;
  name: string;
  summary: string;
  scoreLabel: string;
  /** How selected updates are merged. */
  combine: 'weighted-mean' | 'median';
  /** False when the strategy chooses how many clients to keep. */
  usesClientsPerRound: boolean;
  decide(reports: ClientReport[], clientsPerRound: number, rng: Rng): Decision[];
}

const sum = (values: number[]): number => values.reduce((a, b) => a + b, 0);
const sampleCount = (report: ClientReport): number => report.sampleLosses.length;

/** Scale the weights of selected clients to sum to 1, falling back to equal shares. */
function normalize(raw: number[], selected: boolean[]): number[] {
  const total = sum(raw.filter((_, i) => selected[i]));
  const count = selected.filter(Boolean).length;
  return raw.map((value, i) => {
    if (!selected[i]) return 0;
    return total > 0 ? value / total : 1 / count;
  });
}

function randomSelection(reports: ClientReport[], count: number, rng: Rng): boolean[] {
  const chosen = new Set(rng.sample(reports.length, count));
  return reports.map((_, i) => chosen.has(i));
}

/** Keep the `count` best-ranked clients. */
function rankedDecision(
  scores: number[],
  weights: number[],
  count: number,
  order: 'highest' | 'lowest',
): Decision[] {
  const direction = order === 'highest' ? -1 : 1;
  const ranking = scores.map((_, i) => i).sort((a, b) => direction * (scores[a] - scores[b]) || a - b);
  const selected = scores.map((_, i) => ranking.indexOf(i) < count);
  const shares = normalize(weights, selected);
  return scores.map((score, i) => ({
    score,
    selected: selected[i],
    weight: shares[i],
    reason: `Ranked ${ranking.indexOf(i) + 1} of ${scores.length} (${order} first); the top ${count} are kept.`,
  }));
}

const fedAvg: Strategy = {
  id: 'fedavg',
  name: 'FedAvg',
  summary: 'Picks clients at random and averages them by dataset size. Quality is never checked.',
  scoreLabel: 'Samples',
  combine: 'weighted-mean',
  usesClientsPerRound: true,
  decide(reports, clientsPerRound, rng) {
    const sizes = reports.map(sampleCount);
    const selected = randomSelection(reports, clientsPerRound, rng);
    const shares = normalize(sizes, selected);
    return sizes.map((size, i) => ({
      score: size,
      selected: selected[i],
      weight: shares[i],
      reason: selected[i] ? 'Drawn at random, weighted by dataset size.' : 'Not drawn this round.',
    }));
  },
};

const oort: Strategy = {
  id: 'oort',
  name: 'Oort',
  summary: 'Prefers clients with a high loss, assuming they still have the most to teach.',
  scoreLabel: 'Utility',
  combine: 'weighted-mean',
  usesClientsPerRound: true,
  decide(reports, clientsPerRound) {
    const scores = reports.map(
      (r) => sampleCount(r) * Math.sqrt(mean(r.sampleLosses.map((loss) => loss * loss))),
    );
    return rankedDecision(scores, scores, clientsPerRound, 'highest');
  },
};

const FEDDQA = { exponent: 0.5, scale: 1.2, lossThreshold: 0.1 };

const fedDqa: Strategy = {
  id: 'feddqa',
  name: 'FedDQA',
  summary: 'Rewards clients whose loss drops fast, a sign of clean and informative data.',
  scoreLabel: 'Data quality',
  combine: 'weighted-mean',
  usesClientsPerRound: true,
  decide(reports, clientsPerRound) {
    const scores = reports.map(({ lossHistory }) => {
      const end = lossHistory.findIndex((loss) => loss < FEDDQA.lossThreshold);
      const losses = end === -1 ? lossHistory : lossHistory.slice(0, end);
      if (!losses.length) return 0;
      const variation = standardDeviation(losses) / mean(losses);
      return (variation / losses.length) ** FEDDQA.exponent * FEDDQA.scale;
    });
    return rankedDecision(scores, scores, clientsPerRound, 'highest');
  },
};

const irrelevance: Strategy = {
  id: 'irrelevance',
  name: 'Irrelevance score',
  summary: 'Penalises small, imbalanced or narrow datasets. Looks at label counts only.',
  scoreLabel: 'Irrelevance',
  combine: 'weighted-mean',
  usesClientsPerRound: true,
  decide(reports, clientsPerRound) {
    const scores = reports.map(({ classCounts }) => {
      const total = sum(classCounts);
      const present = classCounts.filter((count) => count > 0);
      const freeRider = total > 1 ? 1 / Math.log(total) : 1;
      const imbalance = sum(present.map((count) => Math.log(total / count)));
      const coversMostClasses = present.length > (classCounts.length - 1) / 2;
      const narrowness = coversMostClasses ? present.length ** -1.75 : 1;
      return freeRider * imbalance * narrowness;
    });
    // A low score is good, so the aggregation weight is its inverse.
    const weights = scores.map((score) => 1 / Math.max(score, 1e-6));
    return rankedDecision(scores, weights, clientsPerRound, 'lowest');
  },
};

const dasa: Strategy = {
  id: 'dasa',
  name: 'DASA',
  summary: 'Keeps clients whose mean loss is between the first and third quartiles of the fleet.',
  scoreLabel: 'Mean loss',
  combine: 'weighted-mean',
  usesClientsPerRound: false,
  decide(reports) {
    const losses = reports.map((r) => mean(r.sampleLosses));
    const q1 = quantile(losses, 0.25);
    const q3 = quantile(losses, 0.75);
    const selected = losses.map((loss) => loss >= q1 && loss <= q3);
    const reliability = reports.map((r) => {
      const spread = quantile(r.sampleLosses, 0.75) - quantile(r.sampleLosses, 0.25);
      return Math.max(0, (sampleCount(r) - spread) / sampleCount(r));
    });
    const shares = normalize(reliability, selected);
    const range = `${q1.toFixed(2)} to ${q3.toFixed(2)}`;
    return losses.map((loss, i) => ({
      score: loss,
      selected: selected[i],
      weight: shares[i],
      reason: selected[i]
        ? `Mean loss is inside the trusted range, ${range}.`
        : loss > q3
          ? `Mean loss is above the trusted range, ${range}: the data may be noisy.`
          : `Mean loss is below the trusted range, ${range}: the data may be too easy.`,
    }));
  },
};

const coordinateMedian: Strategy = {
  id: 'median',
  name: 'Median',
  summary: 'Takes the median of each parameter, so a few extreme updates cannot drag the model.',
  scoreLabel: 'Samples',
  combine: 'median',
  usesClientsPerRound: true,
  decide(reports, clientsPerRound, rng) {
    const selected = randomSelection(reports, clientsPerRound, rng);
    return reports.map((report, i) => ({
      score: sampleCount(report),
      selected: selected[i],
      weight: selected[i] ? 1 / clientsPerRound : 0,
      reason: selected[i] ? 'Drawn at random, one vote per parameter.' : 'Not drawn this round.',
    }));
  },
};

export const STRATEGIES: readonly Strategy[] = [
  fedAvg,
  oort,
  fedDqa,
  irrelevance,
  dasa,
  coordinateMedian,
];

export function getStrategy(id: StrategyId): Strategy {
  const strategy = STRATEGIES.find((s) => s.id === id);
  if (!strategy) throw new RangeError(`Unknown strategy ${id}`);
  return strategy;
}

/** Merge the selected updates into one. */
export function aggregate(
  updates: Float32Array[],
  decisions: Decision[],
  combine: Strategy['combine'],
): Float32Array {
  const result = new Float32Array(updates[0].length);
  const chosen = updates.flatMap((update, i) =>
    decisions[i].selected ? [{ update, weight: decisions[i].weight }] : [],
  );

  if (combine === 'weighted-mean') {
    for (const { update, weight } of chosen) {
      for (let p = 0; p < result.length; p++) result[p] += weight * update[p];
    }
    return result;
  }

  const column = new Float32Array(chosen.length);
  const middle = chosen.length >> 1;
  for (let p = 0; p < result.length; p++) {
    for (let i = 0; i < chosen.length; i++) column[i] = chosen[i].update[p];
    column.sort();
    result[p] = chosen.length % 2 ? column[middle] : (column[middle - 1] + column[middle]) / 2;
  }
  return result;
}
