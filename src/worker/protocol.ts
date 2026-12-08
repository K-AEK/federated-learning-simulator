import type { InitialState, RoundResult, SimulationConfig } from '../core/simulation';
import type { StrategyId } from '../core/strategies';

export interface ComparisonResult {
  strategy: StrategyId;
  accuracy: number[];
  finalF1: number;
  /** Share of the global model that came from attackers, averaged over rounds. */
  attackerShare: number;
}

export type WorkerRequest =
  | { type: 'init'; config: SimulationConfig }
  | { type: 'round' }
  | { type: 'compare'; config: SimulationConfig };

export type WorkerResponse =
  | { type: 'ready'; initial: InitialState }
  | { type: 'round'; result: RoundResult }
  | { type: 'compared'; result: ComparisonResult };
