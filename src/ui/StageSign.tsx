import { MODEL_BYTES } from '../core/model';
import { TEST_SAMPLES, type SimulationConfig } from '../core/simulation';
import { getStrategy } from '../core/strategies';
import { STAGES, type StageId } from '../state/stages';
import type { SimulationView } from '../state/useSimulation';
import { bytes, percent } from './format';

/** A motorway sign that says what is happening right now. */
export function StageSign({ view, config }: { view: SimulationView; config: SimulationConfig }) {
  const { id, name } = STAGES[view.stage];
  return (
    <div className="stage-sign" aria-live="polite">
      <div className="stage-sign-round">
        Round <strong>{view.round}</strong> of {config.rounds}
      </div>
      <div>
        <h2>{name}</h2>
        <p>{describe(id, view, config)}</p>
      </div>
    </div>
  );
}

function describe(stage: StageId, view: SimulationView, config: SimulationConfig): string {
  const { initial, result, results, round } = view;
  const strategy = getStrategy(config.strategy);

  switch (stage) {
    case 'broadcast':
      return `The server sends the current global model to all ${config.numClients} vehicles.`;
    case 'train':
      return 'Each vehicle trains its own copy on the signs it has seen. The images never leave the car.';
    case 'upload':
      return `Vehicles send back their trained weights, ${bytes(MODEL_BYTES)} each, and a few statistics. No images.`;
    case 'select': {
      if (!initial || !result) return 'The server decides which updates to trust.';
      const kept = initial.clients.filter((client) => result.clients[client.id].selected);
      const attackers = kept.filter((client) => client.isAttacker).length;
      const caught =
        config.attack === 'none' ? '' : `, including ${attackers} of the ${config.numAttackers} attackers`;
      return `${strategy.name} keeps ${kept.length} of ${config.numClients} updates${caught}.`;
    }
    case 'aggregate':
      return strategy.combine === 'median'
        ? 'For each parameter, the new global model takes the median of the kept updates.'
        : 'The kept updates are averaged into a new global model. Bigger packets count for more.';
    case 'evaluate': {
      if (!initial || !result) return 'The new global model is tested on signs no vehicle has seen.';
      const before = (results[round - 2]?.metrics ?? initial.baseline).accuracy;
      return `The global model reads ${percent(result.metrics.accuracy)} of ${TEST_SAMPLES} new signs correctly. Before this round: ${percent(before)}.`;
    }
  }
}
