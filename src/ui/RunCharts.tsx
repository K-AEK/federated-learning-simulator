import { memo } from 'react';
import type { InitialState, RoundResult } from '../core/simulation';
import { stageIndex } from '../state/stages';
import { Compass } from './Compass';
import { bytes, percent, vehicleName } from './format';
import { LineChart } from './LineChart';

interface RunChartsProps {
  initial: InitialState;
  results: RoundResult[];
  round: number;
  rounds: number;
  /** Rounds the viewer has seen through to the end. */
  completed: number;
  /** Whether the updates of the current round can be shown yet. */
  uploaded: boolean;
  selectedClient: number | null;
  onSelectClient: (id: number) => void;
  onJump: (round: number, stage: number) => void;
}

export const RunCharts = memo(function RunCharts(props: RunChartsProps) {
  const { initial, results, round, rounds, completed, uploaded, selectedClient, onSelectClient, onJump } = props;
  const seen = results.slice(0, completed);
  const last = seen.at(-1);
  const compassRound = uploaded ? round : round - 1;

  return (
    <div className="cards">
      <section className="panel">
        <h2>Accuracy</h2>
        <p className="note">
          {last
            ? `${percent(last.metrics.accuracy)} after round ${last.round}. Macro F1 is ${last.metrics.f1.toFixed(2)}, with ${bytes(last.bytesTransferred)} of weights exchanged.`
            : 'How many unseen signs the global model reads correctly.'}
        </p>
        <LineChart
          series={[
            {
              id: 'run',
              name: 'Accuracy',
              color: 'var(--blue)',
              values: [initial.baseline.accuracy, ...seen.map((r) => r.metrics.accuracy)],
            },
          ]}
          rounds={rounds}
          width={340}
          height={250}
          label="Accuracy of the global model after each round"
          markedRound={round}
          onPickRound={(picked) => onJump(picked, stageIndex('evaluate'))}
        />
      </section>

      <section className="panel">
        <h2>Update compass</h2>
        <p className="note">
          Where each vehicle pulls the model{compassRound > 0 && ` in round ${compassRound}`}. The thick arrow is where
          it goes.
        </p>
        <Compass
          initial={initial}
          result={results[compassRound - 1]}
          selectedClient={selectedClient}
          onSelectClient={onSelectClient}
        />
      </section>

      <section className="panel">
        <h2>Who the server trusted</h2>
        <p className="note">One row per vehicle, one column per round. Click a cell to replay that decision.</p>
        <TrustGrid
          initial={initial}
          results={seen}
          rounds={rounds}
          round={round}
          onPick={(id, picked) => {
            onSelectClient(id);
            onJump(picked, stageIndex('select'));
          }}
        />
        <ul className="legend">
          <li>
            <i className="swatch kept" /> Kept
          </li>
          {initial.clients.some((client) => client.isAttacker) && (
            <li>
              <i className="swatch fooled" /> Kept, but an attacker
            </li>
          )}
          <li>
            <i className="swatch dropped" /> Dropped
          </li>
        </ul>
      </section>
    </div>
  );
});

interface TrustGridProps {
  initial: InitialState;
  results: RoundResult[];
  rounds: number;
  round: number;
  onPick: (clientId: number, round: number) => void;
}

function TrustGrid({ initial, results, rounds, round, onPick }: TrustGridProps) {
  return (
    <div className="trust-grid" style={{ gridTemplateColumns: `34px repeat(${rounds}, minmax(0, 1fr))` }}>
      {initial.clients.map(({ id, isAttacker }) => (
        <div key={id} className="trust-row">
          <span title={vehicleName(id)}>
            {isAttacker && <em title="Attacker">▲</em>}
            {id + 1}
          </span>
          {Array.from({ length: rounds }, (_, i) => {
            const client = results[i]?.clients[id];
            if (!client) return <i key={i} />;
            const status = client.selected ? (isAttacker ? 'fooled' : 'kept') : 'dropped';
            const outcome = client.selected ? `kept, ${percent(client.weight)} of the model` : 'dropped';
            const name = `Round ${i + 1}, ${vehicleName(id)}: ${outcome}`;
            return (
              <button
                key={i}
                type="button"
                className={`${status} ${round === i + 1 ? 'current' : ''}`}
                title={name}
                aria-label={name}
                onClick={() => onPick(id, i + 1)}
              />
            );
          })}
        </div>
      ))}
    </div>
  );
}
