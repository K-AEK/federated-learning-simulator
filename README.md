# Federated Learning Simulator

[![CI](https://github.com/K-AEK/federated-learning-simulator/actions/workflows/ci.yml/badge.svg)](https://github.com/K-AEK/federated-learning-simulator/actions/workflows/ci.yml)

Watch a fleet of vehicles learn to read traffic signs together without sharing a single image. Then attack the fleet, and see which aggregation strategy holds.

**[Open the live demo](https://k-aek.github.io/federated-learning-simulator/)**

![One round of federated learning: broadcast, local training, upload, selection, aggregation, evaluation](docs/round.gif)

Nothing here is pre-recorded. Every vehicle trains a real neural network in your browser, and every number on screen comes from that training.

## What you can do

- **Follow a round one stage at a time**: broadcast, local training, upload, selection, aggregation, evaluation.
- **Click any vehicle** to see its images, its labels, its loss, and why the server kept or dropped it.
- **Attack the fleet** with noisy images, flipped labels or poisoned models.
- **Make the data uneven**, so each vehicle only knows a few kinds of sign.
- **Compare six aggregation strategies** on the same data, attackers and starting model.

![An attacker with flipped labels, caught by the DASA strategy](docs/overview.png)

The mosaic in the centre shows what nine neurons of the global model have learned. It starts out grey, and sign shapes appear as the rounds go by.

## Run it

You need Node.js 22 or later.

```bash
npm install
npm run dev
```

| Command | What it does |
|---|---|
| `npm test` | Runs the unit tests, including a numerical check of the gradients |
| `npm run lint` | Runs ESLint |
| `npm run build` | Type-checks and builds a static site into `dist/` |
| `npm run benchmark` | Reproduces the results table below |

## Strategies

| Strategy | How the server chooses and weighs clients |
|---|---|
| **FedAvg** | Random clients, weighted by dataset size |
| **Oort** | Highest loss first, on the idea that those clients have the most to teach |
| **FedDQA** | Clients whose loss drops fastest |
| **Irrelevance score** | Large, balanced datasets that cover many classes |
| **DASA** | Clients whose mean loss is between the first and third quartiles, weighted by how stable their losses are |
| **Median** | Random clients, then the median of each parameter |

DASA (Data-based Adaptive Selective Aggregation) comes from the 2025 engineering thesis I co-authored on federated learning for autonomous driving. That project trained MobileNetV2 on real traffic sign datasets with TensorFlow. This simulator is a new, independent implementation, built to make the process visible.

## Results

Accuracy on 400 unseen signs, averaged over the last 3 of 20 rounds and over 5 seeds. 4 of the 12 vehicles are attackers, at 80% strength. The best result in each column is in bold.

**Balanced data (IID)**

| Strategy | No attack | Noisy images | Flipped labels | Poisoned models |
|---|--:|--:|--:|--:|
| FedAvg | 99.1% | 98.6% | 96.8% | 17.6% |
| Oort | **99.3%** | **98.9%** | 61.1% | 10.4% |
| FedDQA | 98.2% | 92.0% | **98.8%** | 74.2% |
| Irrelevance score | 98.7% | 97.3% | 94.5% | 11.3% |
| DASA | 99.0% | 97.2% | 98.2% | **90.5%** |
| Median | 99.0% | 98.7% | 98.3% | 74.5% |

**Very uneven data (non-IID)**

| Strategy | No attack | Noisy images | Flipped labels | Poisoned models |
|---|--:|--:|--:|--:|
| FedAvg | 96.7% | **96.2%** | 84.8% | 25.2% |
| Oort | 96.6% | 92.2% | 44.1% | 21.1% |
| FedDQA | 86.3% | 71.0% | 88.3% | 23.9% |
| Irrelevance score | **97.8%** | 95.2% | 71.5% | 24.0% |
| DASA | 94.5% | 90.7% | **91.2%** | 31.0% |
| Median | 94.5% | 92.6% | 87.1% | **46.7%** |

What stands out:

- **No strategy wins everywhere.** The right choice depends on the attack you expect.
- **Chasing high losses backfires.** Oort does well on clean data but is the worst under flipped labels, because wrong labels also cause high losses.
- **Filtering has a price.** DASA is the most accurate under flipped labels when data is uneven, but with no attack it drops useful specialists and falls behind FedAvg.
- **Uneven data plus poisoned models beats all six.** Honest vehicles already disagree, so attackers are hard to tell apart.

## How it works

```
src/
  core/     The simulation: data, neural network, attacks, strategies, training loop
  worker/   Runs the simulation in a Web Worker, so the animation stays smooth
  state/    Playback: stages, speed, replay
  ui/       React components and hand-drawn SVG charts
scripts/    Benchmark
tests/      Unit tests for the core
```

- **No machine learning library.** The network (768 inputs, 32 hidden units, 8 classes, 24,872 parameters) and its backpropagation are written in plain TypeScript.
- **No dataset.** Signs are drawn from geometry, then tilted, shifted, dimmed and covered in noise.
- **Reproducible.** Each part of a run has its own seeded random stream, so the same settings give the same result.
- **Independent core.** `src/core` uses neither React nor the DOM. The benchmark runs the same code in Node.js.

### Limits

This is a teaching tool, not a production framework. Vehicles are simulated in one process, the signs are synthetic and 16×16 pixels, and there is no secure aggregation or differential privacy. Results on real datasets will differ.

## References

- McMahan et al., [Communication-Efficient Learning of Deep Networks from Decentralized Data](https://arxiv.org/abs/1602.05629) (FedAvg)
- Lai et al., [Oort: Efficient Federated Learning via Guided Participant Selection](https://arxiv.org/abs/2010.06081)
- Yin et al., [Byzantine-Robust Distributed Learning: Towards Optimal Statistical Rates](https://arxiv.org/abs/1803.01498) (coordinate-wise median)

## License

[MIT](LICENSE)
