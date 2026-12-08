import type { Rng } from './rng';
import { NUM_CLASSES, type Dataset } from './signs';

export type Distribution = 'iid' | 'moderate' | 'severe';

/** Dirichlet concentration: the smaller it is, the more each client specialises. */
const ALPHA: Record<Exclude<Distribution, 'iid'>, number> = { moderate: 1, severe: 0.3 };

export const MIN_CLIENT_SAMPLES = 10;

/** Split a dataset between clients. Every sample goes to exactly one client. */
export function partition(
  data: Dataset,
  numClients: number,
  distribution: Distribution,
  rng: Rng,
): Dataset[] {
  const assigned: number[][] = Array.from({ length: numClients }, () => []);

  if (distribution === 'iid') {
    const order = rng.sample(data.labels.length, data.labels.length);
    order.forEach((sample, i) => assigned[i % numClients].push(sample));
  } else {
    for (let classId = 0; classId < NUM_CLASSES; classId++) {
      const members = data.labels.flatMap((label, i) => (label === classId ? [i] : []));
      rng.shuffle(members);
      const shares = rng.dirichlet(ALPHA[distribution], numClients);
      let cumulative = 0;
      let start = 0;
      shares.forEach((share, client) => {
        cumulative += share;
        const end = client === numClients - 1 ? members.length : Math.round(cumulative * members.length);
        assigned[client].push(...members.slice(start, end));
        start = end;
      });
    }
    topUpSmallClients(assigned, rng);
  }

  return assigned.map((indices) => ({
    images: indices.map((i) => data.images[i]),
    labels: indices.map((i) => data.labels[i]),
  }));
}

/** Move samples from the largest clients to any client too small to train. */
function topUpSmallClients(assigned: number[][], rng: Rng): void {
  for (const client of assigned) {
    while (client.length < MIN_CLIENT_SAMPLES) {
      const largest = assigned.reduce((a, b) => (b.length > a.length ? b : a));
      if (largest.length <= MIN_CLIENT_SAMPLES) return;
      client.push(...largest.splice(rng.int(largest.length), 1));
    }
  }
}
