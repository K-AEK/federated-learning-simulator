import { dot } from './stats';

export type Point = [number, number];

export interface Projection {
  clients: Point[];
  aggregate: Point;
}

/**
 * Flatten high-dimensional updates to 2D while keeping the origin (the current
 * global model) in place: an uncentred PCA, solved on the small Gram matrix.
 */
export function projectUpdates(updates: Float32Array[], aggregate: Float32Array): Projection {
  const size = updates.length;
  const gram = updates.map((a) => updates.map((b) => dot(a, b)));
  const toAggregate = updates.map((update) => dot(update, aggregate));
  const clients: Point[] = updates.map(() => [0, 0]);
  const projected: Point = [0, 0];

  for (const axis of [0, 1] as const) {
    const { value, vector } = dominantEigenpair(gram);
    if (value < 1e-12) break;
    const scale = Math.sqrt(value);
    let target = vector.reduce((total, v, i) => total + v * toAggregate[i], 0) / scale;
    // Eigenvectors have no sign. Point the aggregate right and client 0 up, so frames stay comparable.
    const flip = (axis === 0 ? target : vector[0]) < 0 ? -1 : 1;
    target *= flip;
    projected[axis] = target;
    for (let i = 0; i < size; i++) clients[i][axis] = flip * scale * vector[i];
    for (let i = 0; i < size; i++) {
      for (let j = 0; j < size; j++) gram[i][j] -= value * vector[i] * vector[j];
    }
  }
  return { clients, aggregate: projected };
}

/** Power iteration on a symmetric positive semi-definite matrix. */
function dominantEigenpair(matrix: number[][]): { value: number; vector: number[] } {
  let vector = matrix.map((_, i) => 1 + i * 0.37);
  let value = 0;
  for (let step = 0; step < 200; step++) {
    const next = matrix.map((row) => row.reduce((total, x, j) => total + x * vector[j], 0));
    value = Math.hypot(...next);
    if (value < 1e-12) return { value: 0, vector };
    vector = next.map((x) => x / value);
  }
  return { value, vector };
}
