/** Deterministic random numbers, so every run can be replayed from its seed. */
export class Rng {
  private state: number;

  constructor(seed: number) {
    this.state = seed >>> 0;
  }

  /** Independent stream for a given context, e.g. `Rng.stream(seed, round, client)`. */
  static stream(...keys: number[]): Rng {
    let hash = 0x811c9dc5;
    for (const key of keys) {
      hash = Math.imul(hash ^ (key >>> 0), 0x01000193);
      hash = Math.imul(hash ^ (hash >>> 15), 0x2c1b3c6d);
      hash ^= hash >>> 12;
    }
    return new Rng(hash);
  }

  /** Uniform in [0, 1), using mulberry32. */
  next(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  range(min: number, max: number): number {
    return min + (max - min) * this.next();
  }

  int(maxExclusive: number): number {
    return Math.floor(this.next() * maxExclusive);
  }

  normal(mean = 0, std = 1): number {
    const radius = Math.sqrt(-2 * Math.log(1 - this.next()));
    return mean + std * radius * Math.cos(2 * Math.PI * this.next());
  }

  /** Gamma(shape, 1), Marsaglia & Tsang. */
  gamma(shape: number): number {
    if (shape < 1) {
      return this.gamma(shape + 1) * Math.pow(1 - this.next(), 1 / shape);
    }
    const d = shape - 1 / 3;
    const c = 1 / Math.sqrt(9 * d);
    for (;;) {
      const x = this.normal();
      const v = (1 + c * x) ** 3;
      if (v > 0 && Math.log(1 - this.next()) < 0.5 * x * x + d - d * v + d * Math.log(v)) {
        return d * v;
      }
    }
  }

  dirichlet(alpha: number, size: number): number[] {
    const draws = Array.from({ length: size }, () => this.gamma(alpha));
    const total = draws.reduce((a, b) => a + b, 0);
    return total > 0 ? draws.map((x) => x / total) : draws.map(() => 1 / size);
  }

  /** In-place Fisher-Yates shuffle. */
  shuffle<T>(items: T[]): T[] {
    for (let i = items.length - 1; i > 0; i--) {
      const j = this.int(i + 1);
      [items[i], items[j]] = [items[j], items[i]];
    }
    return items;
  }

  /** `count` distinct integers from [0, size). */
  sample(size: number, count: number): number[] {
    return this.shuffle(Array.from({ length: size }, (_, i) => i)).slice(0, count);
  }
}
