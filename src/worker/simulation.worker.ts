/** Runs the training off the main thread, so the animation never stutters. */
import { Simulation, type SimulationConfig } from '../core/simulation';
import { mean } from '../core/stats';
import { STRATEGIES, type StrategyId } from '../core/strategies';
import type { ComparisonResult, WorkerRequest, WorkerResponse } from './protocol';

const respond = (message: WorkerResponse): void => self.postMessage(message);

let simulation: Simulation | null = null;

self.onmessage = ({ data }: MessageEvent<WorkerRequest>) => {
  switch (data.type) {
    case 'init':
      simulation = new Simulation(data.config);
      respond({ type: 'ready', initial: simulation.initial });
      break;
    case 'round':
      if (simulation) respond({ type: 'round', result: simulation.runRound() });
      break;
    case 'compare':
      for (const { id } of STRATEGIES) {
        respond({ type: 'compared', result: runStrategy(data.config, id) });
      }
      break;
  }
};

function runStrategy(config: SimulationConfig, strategy: StrategyId): ComparisonResult {
  const run = new Simulation({ ...config, strategy });
  const rounds = Array.from({ length: config.rounds }, () => {
    const { metrics, clients } = run.runRound();
    const attackers = clients.filter((_, i) => run.initial.clients[i].isAttacker);
    return { ...metrics, attackerShare: attackers.reduce((total, c) => total + c.weight, 0) };
  });
  return {
    strategy,
    accuracy: [run.initial.baseline.accuracy, ...rounds.map((r) => r.accuracy)],
    finalF1: rounds[rounds.length - 1].f1,
    attackerShare: mean(rounds.map((r) => r.attackerShare)),
  };
}
