/**
 * A small neural network written from scratch: 768 inputs -> 32 ReLU -> 8 softmax.
 *
 * All parameters live in one flat array, which is what a federated client
 * uploads and what the server averages.
 */
import type { Rng } from './rng';
import { IMAGE_PIXELS, NUM_CLASSES, type Dataset } from './signs';

export const HIDDEN_UNITS = 32;

const HIDDEN_BIAS = HIDDEN_UNITS * IMAGE_PIXELS;
const OUTPUT_WEIGHTS = HIDDEN_BIAS + HIDDEN_UNITS;
const OUTPUT_BIAS = OUTPUT_WEIGHTS + NUM_CLASSES * HIDDEN_UNITS;

export const PARAMETER_COUNT = OUTPUT_BIAS + NUM_CLASSES;
export const MODEL_BYTES = PARAMETER_COUNT * Float32Array.BYTES_PER_ELEMENT;

export function createModel(rng: Rng): Float32Array {
  const params = new Float32Array(PARAMETER_COUNT);
  const hiddenStd = Math.sqrt(2 / IMAGE_PIXELS);
  const outputStd = Math.sqrt(1 / HIDDEN_UNITS);
  for (let i = 0; i < HIDDEN_BIAS; i++) params[i] = rng.normal(0, hiddenStd);
  for (let i = OUTPUT_WEIGHTS; i < OUTPUT_BIAS; i++) params[i] = rng.normal(0, outputStd);
  return params;
}

/** Map a pixel from [0, 1] to [-1, 1]. */
const center = (pixel: number): number => pixel * 2 - 1;

/** Fill `hidden` and `probs` for one image. */
function forward(
  params: Float32Array,
  image: Float32Array,
  hidden: Float32Array,
  probs: Float32Array,
): void {
  for (let h = 0; h < HIDDEN_UNITS; h++) {
    const row = h * IMAGE_PIXELS;
    let sum = params[HIDDEN_BIAS + h];
    for (let i = 0; i < image.length; i++) sum += params[row + i] * center(image[i]);
    hidden[h] = sum > 0 ? sum : 0;
  }
  let max = -Infinity;
  for (let c = 0; c < NUM_CLASSES; c++) {
    const row = OUTPUT_WEIGHTS + c * HIDDEN_UNITS;
    let sum = params[OUTPUT_BIAS + c];
    for (let h = 0; h < HIDDEN_UNITS; h++) sum += params[row + h] * hidden[h];
    probs[c] = sum;
    if (sum > max) max = sum;
  }
  let total = 0;
  for (let c = 0; c < NUM_CLASSES; c++) {
    probs[c] = Math.exp(probs[c] - max);
    total += probs[c];
  }
  for (let c = 0; c < NUM_CLASSES; c++) probs[c] /= total;
}

const crossEntropy = (probability: number): number => -Math.log(Math.max(probability, 1e-7));

/** Add the gradient of one sample to `grad` and return its loss. */
export function accumulateGradient(
  params: Float32Array,
  image: Float32Array,
  label: number,
  grad: Float32Array,
): number {
  const hidden = new Float32Array(HIDDEN_UNITS);
  const probs = new Float32Array(NUM_CLASSES);
  forward(params, image, hidden, probs);

  const hiddenError = new Float32Array(HIDDEN_UNITS);
  for (let c = 0; c < NUM_CLASSES; c++) {
    const error = probs[c] - (c === label ? 1 : 0);
    const row = OUTPUT_WEIGHTS + c * HIDDEN_UNITS;
    for (let h = 0; h < HIDDEN_UNITS; h++) {
      grad[row + h] += error * hidden[h];
      hiddenError[h] += error * params[row + h];
    }
    grad[OUTPUT_BIAS + c] += error;
  }
  for (let h = 0; h < HIDDEN_UNITS; h++) {
    if (hidden[h] <= 0) continue;
    const row = h * IMAGE_PIXELS;
    const error = hiddenError[h];
    for (let i = 0; i < image.length; i++) grad[row + i] += error * center(image[i]);
    grad[HIDDEN_BIAS + h] += error;
  }
  return crossEntropy(probs[label]);
}

export interface TrainingOptions {
  epochs: number;
  batchSize: number;
  learningRate: number;
}

export interface TrainingResult {
  params: Float32Array;
  /** Mean training loss of each epoch. */
  epochLosses: number[];
}

/** Mini-batch SGD, starting from (and not modifying) `initial`. */
export function train(
  initial: Float32Array,
  data: Dataset,
  { epochs, batchSize, learningRate }: TrainingOptions,
  rng: Rng,
): TrainingResult {
  const params = initial.slice();
  const grad = new Float32Array(PARAMETER_COUNT);
  const size = data.labels.length;
  const epochLosses: number[] = [];

  for (let epoch = 0; epoch < epochs; epoch++) {
    const order = rng.sample(size, size);
    let epochLoss = 0;
    for (let start = 0; start < size; start += batchSize) {
      const batch = order.slice(start, start + batchSize);
      grad.fill(0);
      for (const i of batch) {
        epochLoss += accumulateGradient(params, data.images[i], data.labels[i], grad);
      }
      const step = learningRate / batch.length;
      for (let i = 0; i < PARAMETER_COUNT; i++) params[i] -= step * grad[i];
    }
    epochLosses.push(epochLoss / size);
  }
  return { params, epochLosses };
}

export function predict(params: Float32Array, image: Float32Array): Float32Array {
  const probs = new Float32Array(NUM_CLASSES);
  forward(params, image, new Float32Array(HIDDEN_UNITS), probs);
  return probs;
}

export function argmax(values: ArrayLike<number>): number {
  let best = 0;
  for (let i = 1; i < values.length; i++) if (values[i] > values[best]) best = i;
  return best;
}

export function sampleLosses(params: Float32Array, data: Dataset): number[] {
  return data.images.map((image, i) => crossEntropy(predict(params, image)[data.labels[i]]));
}

export interface Metrics {
  accuracy: number;
  /** Macro-averaged F1. */
  f1: number;
  loss: number;
  /** Share of each class recognised correctly. */
  recall: number[];
}

export function evaluate(params: Float32Array, data: Dataset): Metrics {
  const truePositives = new Array<number>(NUM_CLASSES).fill(0);
  const predicted = new Array<number>(NUM_CLASSES).fill(0);
  const actual = new Array<number>(NUM_CLASSES).fill(0);
  let loss = 0;

  data.images.forEach((image, i) => {
    const probs = predict(params, image);
    const label = data.labels[i];
    const guess = argmax(probs);
    actual[label]++;
    predicted[guess]++;
    if (guess === label) truePositives[label]++;
    loss += crossEntropy(probs[label]);
  });

  const size = data.labels.length;
  const f1 = truePositives.map((tp, c) => (tp ? (2 * tp) / (predicted[c] + actual[c]) : 0));
  return {
    accuracy: truePositives.reduce((a, b) => a + b, 0) / size,
    f1: f1.reduce((a, b) => a + b, 0) / NUM_CLASSES,
    loss: loss / size,
    recall: truePositives.map((tp, c) => (actual[c] ? tp / actual[c] : 0)),
  };
}

/**
 * What the first `count` hidden units have learned: the change in their input
 * weights since `initial`. Each unit can be drawn as an image.
 */
export function learnedFilters(params: Float32Array, initial: Float32Array, count: number): Float32Array {
  return params.slice(0, count * IMAGE_PIXELS).map((weight, i) => weight - initial[i]);
}
