import { STAGES } from '../state/stages';
import type { SimulationView } from '../state/useSimulation';

const SPEEDS = [1, 3, 10];

interface TransportProps {
  view: SimulationView;
  speed: number;
  onSpeedChange: (speed: number) => void;
}

export function Transport({ view, speed, onSpeedChange }: TransportProps) {
  const running = view.mode === 'run';
  return (
    <div className="transport">
      <div className="transport-buttons">
        {view.finished ? (
          <button type="button" className="primary" onClick={view.restart}>
            Back to start
          </button>
        ) : (
          <button type="button" className="primary" onClick={running ? view.pause : view.play}>
            {running ? 'Pause' : 'Play'}
          </button>
        )}
        <button type="button" onClick={view.step} disabled={view.finished}>
          Next stage
        </button>
        <div className="speeds" role="group" aria-label="Playback speed">
          {SPEEDS.map((value) => (
            <button key={value} type="button" aria-pressed={speed === value} onClick={() => onSpeedChange(value)}>
              {value}×
            </button>
          ))}
        </div>
      </div>
      <ol className="stages">
        {STAGES.map(({ id, name }, index) => (
          <li key={id} className={index < view.stage ? 'past' : ''}>
            <button
              type="button"
              aria-current={index === view.stage ? 'step' : undefined}
              disabled={!view.result}
              onClick={() => view.jump(view.round, index)}
            >
              {name}
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}
