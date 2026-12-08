import type { ClientInfo, ClientRound } from '../core/simulation';
import { SIGN_CLASSES } from '../core/signs';
import { getStrategy, type StrategyId } from '../core/strategies';
import { stageIndex } from '../state/stages';
import type { SimulationView } from '../state/useSimulation';
import { percent, vehicleName } from './format';
import { photoUrl, SIGN_ICONS } from './images';

interface InspectorProps {
  view: SimulationView;
  strategy: StrategyId;
  selectedClient: number | null;
  onClose: () => void;
}

export function Inspector({ view, strategy, selectedClient, onClose }: InspectorProps) {
  const client = selectedClient === null ? undefined : view.initial?.clients[selectedClient];
  return (
    <aside className="panel inspector" aria-label="Details">
      {client ? (
        <VehicleDetails
          client={client}
          result={view.result?.clients[client.id]}
          stage={view.stage}
          strategy={strategy}
          onClose={onClose}
        />
      ) : (
        <ModelDetails view={view} />
      )}
    </aside>
  );
}

function ModelDetails({ view }: { view: SimulationView }) {
  const { initial, results } = view;
  if (!initial) return null;
  const evaluated = view.stage === stageIndex('evaluate') ? view.round : view.round - 1;
  const latest = results[evaluated - 1];
  const { recall } = latest?.metrics ?? initial.baseline;

  return (
    <>
      <h2>Global model</h2>
      <p className="note">Click a vehicle to see its data and how the server judged it.</p>
      <h3>Signs recognised</h3>
      <ClassBars values={recall.map((value) => ({ share: value, text: percent(value) }))} />
      <h3>Its answers on new signs</h3>
      {latest ? (
        <ul className="gallery">
          {initial.gallery.map(({ image, label }, i) => {
            const { label: guess, confidence } = latest.predictions[i];
            const correct = guess === label;
            return (
              <li
                key={i}
                className={correct ? 'correct' : 'wrong'}
                title={`${SIGN_CLASSES[label]}, read as ${SIGN_CLASSES[guess]} (${percent(confidence)} sure)`}
              >
                <img src={photoUrl(image)} alt={SIGN_CLASSES[label]} className="pixelated" />
                <img src={SIGN_ICONS[guess]} alt={`Read as ${SIGN_CLASSES[guess]}`} className="guess" />
                <span aria-hidden="true">{correct ? '✓' : '✕'}</span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="note">Finish a round to see what the model has learned.</p>
      )}
    </>
  );
}

interface VehicleDetailsProps {
  client: ClientInfo;
  result: ClientRound | undefined;
  stage: number;
  strategy: StrategyId;
  onClose: () => void;
}

function VehicleDetails({ client, result, stage, strategy, onClose }: VehicleDetailsProps) {
  const most = Math.max(...client.classCounts);
  const trained = stage > stageIndex('train');
  const judged = stage >= stageIndex('select');

  return (
    <>
      <div className="inspector-title">
        <h2>{vehicleName(client.id)}</h2>
        {client.isAttacker && <span className="tag">Attacker</span>}
        <button type="button" onClick={onClose}>
          Close
        </button>
      </div>

      <h3>Training images and their labels</h3>
      <ul className="gallery labelled">
        {client.previews.map((image, i) => (
          <li key={i}>
            <img src={photoUrl(image)} alt="" className="pixelated" />
            <span>{SIGN_CLASSES[client.previewLabels[i]]}</span>
          </li>
        ))}
      </ul>

      <h3>All {client.samples} images by label</h3>
      <ClassBars values={client.classCounts.map((count) => ({ share: count / most, text: String(count) }))} />

      <h3>This round</h3>
      {result && trained ? (
        <dl className="facts">
          <dt>Loss per epoch</dt>
          <dd>{result.epochLosses.map((loss) => loss.toFixed(2)).join(' ')}</dd>
          {judged && (
            <>
              <dt>{getStrategy(strategy).scoreLabel}</dt>
              <dd>{result.score.toFixed(result.score >= 10 ? 0 : 2)}</dd>
              <dt>Share of new model</dt>
              <dd>{result.selected ? percent(result.weight) : 'None'}</dd>
              <dt title="Cosine similarity between this update and the merged one, from -1 to 1">
                Agreement with result
              </dt>
              <dd>{result.agreement.toFixed(2)}</dd>
            </>
          )}
        </dl>
      ) : (
        <p className="note">Not trained yet.</p>
      )}
      {result && judged && (
        <p className={`verdict ${result.selected ? 'kept' : 'dropped'}`}>
          <strong>{result.selected ? 'Kept.' : 'Dropped.'}</strong> {result.reason}
        </p>
      )}
    </>
  );
}

function ClassBars({ values }: { values: { share: number; text: string }[] }) {
  return (
    <ul className="class-bars">
      {SIGN_CLASSES.map((name, i) => (
        <li key={name}>
          <img src={SIGN_ICONS[i]} alt="" />
          <span>{name}</span>
          <span className="track">
            <span style={{ width: percent(values[i].share) }} />
          </span>
          <output>{values[i].text}</output>
        </li>
      ))}
    </ul>
  );
}
