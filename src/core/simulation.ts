/** The federated learning loop. Pure computation: no DOM, no timers, no global state. */
import { corruptDataset, poisonUpdate, type Attack } from './attacks';
import {
  argmax,
  createModel,
  evaluate,
  learnedFilters,
  MODEL_BYTES,
  predict,
  sampleLosses,
  train,
  type Metrics,
} from './model';
import { partition, type Distribution } from './partition';
import { projectUpdates, type Projection } from './projection';
import { Rng } from './rng';
import { countClasses, createDataset, type Dataset } from './signs';
import { add, dot, mean, norm, subtract } from './stats';
import { aggregate, getStrategy, type Decision, type StrategyId } from './strategies';

export interface SimulationConfig {
  seed: number;
  numClients: number;
  clientsPerRound: number;
  rounds: number;
  samplesPerClient: number;
  localEpochs: number;
  learningRate: number;
  distribution: Distribution;
  attack: Attack;
  attackStrength: number;
  numAttackers: number;
  strategy: StrategyId;
}

export const DEFAULT_CONFIG: SimulationConfig = {
  seed: 7,
  numClients: 12,
  clientsPerRound: 6,
  rounds: 20,
  samplesPerClient: 60,
  localEpochs: 3,
  learningRate: 0.05,
  distribution: 'iid',
  attack: 'none',
  attackStrength: 0.8,
  numAttackers: 4,
  strategy: 'fedavg',
};

const BATCH_SIZE = 16;
export const TEST_SAMPLES = 400;
const GALLERY_SAMPLES = 16;
export const FILTERS_SHOWN = 9;

/** Keys that keep the random streams of each part of the simulation independent. */
const STREAM = { data: 1, test: 2, partition: 3, attackers: 4, attack: 5, model: 6, train: 7, select: 8 };

export interface ClientInfo {
  id: number;
  isAttacker: boolean;
  samples: number;
  /** Labels as the client sees them, after any label flipping. */
  classCounts: number[];
  previews: Float32Array[];
  previewLabels: number[];
}

export interface InitialState {
  clients: ClientInfo[];
  gallery: { image: Float32Array; label: number }[];
  baseline: Metrics;
  filters: Float32Array;
}

export interface ClientRound extends Decision {
  epochLosses: number[];
  meanLoss: number;
  updateNorm: number;
  /** Cosine similarity with the aggregated update, from -1 to 1. */
  agreement: number;
  /** What the model this client sent has learned, see `learnedFilters`. */
  filters: Float32Array;
}

export interface RoundResult {
  round: number;
  clients: ClientRound[];
  metrics: Metrics;
  projection: Projection;
  predictions: { label: number; confidence: number }[];
  filters: Float32Array;
  /** Model weights sent down and up so far. */
  bytesTransferred: number;
}

interface Client {
  id: number;
  isAttacker: boolean;
  data: Dataset;
  classCounts: number[];
  lossHistory: number[];
}

export class Simulation {
  readonly initial: InitialState;
  private readonly clients: Client[];
  private readonly testSet: Dataset;
  private readonly initialParams: Float32Array;
  private global: Float32Array;
  private round = 0;

  constructor(readonly config: SimulationConfig) {
    validate(config);
    const { seed, numClients, samplesPerClient, attack, attackStrength } = config;

    const trainSet = createDataset(numClients * samplesPerClient, Rng.stream(seed, STREAM.data));
    const shards = partition(trainSet, numClients, config.distribution, Rng.stream(seed, STREAM.partition));
    const attackers = new Set(
      attack === 'none' ? [] : Rng.stream(seed, STREAM.attackers).sample(numClients, config.numAttackers),
    );

    this.clients = shards.map((shard, id) => {
      const isAttacker = attackers.has(id);
      const data = isAttacker
        ? corruptDataset(shard, attack, attackStrength, Rng.stream(seed, STREAM.attack, id))
        : shard;
      return { id, isAttacker, data, classCounts: countClasses(data.labels), lossHistory: [] };
    });
    this.testSet = createDataset(TEST_SAMPLES, Rng.stream(seed, STREAM.test));
    this.initialParams = createModel(Rng.stream(seed, STREAM.model));
    this.global = this.initialParams;

    this.initial = {
      clients: this.clients.map(({ id, isAttacker, data, classCounts }) => ({
        id,
        isAttacker,
        samples: data.labels.length,
        classCounts,
        previews: data.images.slice(0, 8),
        previewLabels: data.labels.slice(0, 8),
      })),
      gallery: this.testSet.images
        .slice(0, GALLERY_SAMPLES)
        .map((image, i) => ({ image, label: this.testSet.labels[i] })),
      baseline: evaluate(this.global, this.testSet),
      filters: learnedFilters(this.global, this.initialParams, FILTERS_SHOWN),
    };
  }

  runRound(): RoundResult {
    const { seed, attack, attackStrength, localEpochs, learningRate, clientsPerRound } = this.config;
    const strategy = getStrategy(this.config.strategy);
    const round = ++this.round;

    const local = this.clients.map((client) => {
      const { params, epochLosses } = train(
        this.global,
        client.data,
        { epochs: localEpochs, batchSize: BATCH_SIZE, learningRate },
        Rng.stream(seed, STREAM.train, round, client.id),
      );
      client.lossHistory.push(...epochLosses);
      const honest = subtract(params, this.global);
      const poisoned = client.isAttacker && attack === 'model-poison';
      return {
        epochLosses,
        // A model poisoner trains normally and reports honest losses; only its update lies.
        losses: sampleLosses(params, client.data),
        update: poisoned ? poisonUpdate(honest, attackStrength) : honest,
      };
    });

    const decisions = strategy.decide(
      this.clients.map((client, i) => ({
        classCounts: client.classCounts,
        sampleLosses: local[i].losses,
        lossHistory: client.lossHistory,
      })),
      clientsPerRound,
      Rng.stream(seed, STREAM.select, round),
    );

    const updates = local.map(({ update }) => update);
    const merged = aggregate(updates, decisions, strategy.combine);
    const previous = this.global;
    this.global = add(previous, merged);
    const mergedNorm = norm(merged);

    return {
      round,
      clients: local.map(({ epochLosses, losses, update }, i) => {
        const updateNorm = norm(update);
        return {
          ...decisions[i],
          epochLosses,
          meanLoss: mean(losses),
          updateNorm,
          agreement: dot(update, merged) / Math.max(updateNorm * mergedNorm, 1e-12),
          filters: learnedFilters(add(previous, update), this.initialParams, FILTERS_SHOWN),
        };
      }),
      metrics: evaluate(this.global, this.testSet),
      projection: projectUpdates(updates, merged),
      predictions: this.initial.gallery.map(({ image }) => {
        const probs = predict(this.global, image);
        const label = argmax(probs);
        return { label, confidence: probs[label] };
      }),
      filters: learnedFilters(this.global, this.initialParams, FILTERS_SHOWN),
      bytesTransferred: round * 2 * this.clients.length * MODEL_BYTES,
    };
  }
}

function validate(config: SimulationConfig): void {
  const { numClients, clientsPerRound, numAttackers, attackStrength } = config;
  if (numClients < 2) throw new RangeError('At least two clients are required');
  if (clientsPerRound < 1 || clientsPerRound > numClients) {
    throw new RangeError('clientsPerRound must be between 1 and numClients');
  }
  if (numAttackers < 0 || numAttackers > numClients) {
    throw new RangeError('numAttackers must be between 0 and numClients');
  }
  if (attackStrength < 0 || attackStrength > 1) {
    throw new RangeError('attackStrength must be between 0 and 1');
  }
}
