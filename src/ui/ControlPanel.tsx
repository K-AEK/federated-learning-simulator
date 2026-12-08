import type { Attack } from '../core/attacks';
import type { Distribution } from '../core/partition';
import type { SimulationConfig } from '../core/simulation';
import { getStrategy, STRATEGIES } from '../core/strategies';
import { PRESETS } from '../state/presets';
import { percent } from './format';

const DISTRIBUTIONS: Record<Distribution, string> = {
  iid: 'Balanced (IID)',
  moderate: 'Uneven',
  severe: 'Very uneven',
};

const ATTACKS: Record<Attack, string> = {
  none: 'None',
  'gaussian-noise': 'Noisy images',
  'label-flip': 'Flipped labels',
  'model-poison': 'Poisoned models',
};

interface ControlPanelProps {
  config: SimulationConfig;
  onChange: (config: SimulationConfig) => void;
}

export function ControlPanel({ config, onChange }: ControlPanelProps) {
  const set = (patch: Partial<SimulationConfig>) => {
    const next = { ...config, ...patch };
    next.clientsPerRound = Math.min(next.clientsPerRound, next.numClients);
    next.numAttackers = Math.min(next.numAttackers, Math.floor(next.numClients / 2));
    onChange(next);
  };
  const strategy = getStrategy(config.strategy);

  return (
    <aside className="panel controls" aria-label="Scenario settings">
      <section>
        <h2>Scenario</h2>
        <div className="presets">
          {PRESETS.map((preset) => (
            <button
              key={preset.name}
              type="button"
              aria-pressed={JSON.stringify(preset.config) === JSON.stringify(config)}
              onClick={() => onChange(preset.config)}
            >
              <strong>{preset.name}</strong>
              <span>{preset.hint}</span>
            </button>
          ))}
        </div>
      </section>

      <section>
        <h2>Aggregation strategy</h2>
        <div className="strategies" role="radiogroup" aria-label="Aggregation strategy">
          {STRATEGIES.map(({ id, name }) => (
            <label key={id}>
              <input
                type="radio"
                name="strategy"
                checked={config.strategy === id}
                onChange={() => set({ strategy: id })}
              />
              <span>{name}</span>
            </label>
          ))}
        </div>
        <p className="note">{strategy.summary}</p>
      </section>

      <section>
        <h2>Fleet</h2>
        <Slider label="Vehicles" value={config.numClients} min={6} max={16} onChange={(numClients) => set({ numClients })} />
        <Slider
          label="Kept per round"
          value={config.clientsPerRound}
          min={2}
          max={config.numClients}
          disabled={!strategy.usesClientsPerRound}
          display={strategy.usesClientsPerRound ? undefined : 'Automatic'}
          onChange={(clientsPerRound) => set({ clientsPerRound })}
        />
        <Select
          label="Data split"
          value={config.distribution}
          options={DISTRIBUTIONS}
          onChange={(distribution) => set({ distribution })}
        />
      </section>

      <section>
        <h2>Attack</h2>
        <Select label="Type" value={config.attack} options={ATTACKS} onChange={(attack) => set({ attack })} />
        {config.attack !== 'none' && (
          <>
            <Slider
              label="Attackers"
              value={config.numAttackers}
              min={1}
              max={Math.floor(config.numClients / 2)}
              onChange={(numAttackers) => set({ numAttackers })}
            />
            <Slider
              label="Strength"
              value={config.attackStrength}
              min={0.1}
              max={1}
              step={0.1}
              display={percent(config.attackStrength)}
              onChange={(attackStrength) => set({ attackStrength })}
            />
          </>
        )}
      </section>

      <details>
        <summary>Training settings</summary>
        <Slider label="Rounds" value={config.rounds} min={5} max={40} step={5} onChange={(rounds) => set({ rounds })} />
        <Slider label="Local epochs" value={config.localEpochs} min={1} max={8} onChange={(localEpochs) => set({ localEpochs })} />
        <Slider
          label="Images per vehicle"
          value={config.samplesPerClient}
          min={20}
          max={120}
          step={20}
          onChange={(samplesPerClient) => set({ samplesPerClient })}
        />
        <Slider
          label="Learning rate"
          value={config.learningRate}
          min={0.01}
          max={0.1}
          step={0.01}
          display={config.learningRate.toFixed(2)}
          onChange={(learningRate) => set({ learningRate })}
        />
        <Slider label="Random seed" value={config.seed} min={1} max={50} onChange={(seed) => set({ seed })} />
      </details>
    </aside>
  );
}

interface SliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  display?: string;
  disabled?: boolean;
  onChange: (value: number) => void;
}

function Slider({ label, value, display, onChange, ...input }: SliderProps) {
  return (
    <label className="field">
      <span>{label}</span>
      <span className="value">{display ?? value}</span>
      <input type="range" {...input} value={value} onChange={(event) => onChange(Number(event.target.value))} />
    </label>
  );
}

interface SelectProps<T extends string> {
  label: string;
  value: T;
  options: Record<T, string>;
  onChange: (value: T) => void;
}

function Select<T extends string>({ label, value, options, onChange }: SelectProps<T>) {
  return (
    <label className="field">
      <span>{label}</span>
      <select value={value} onChange={(event) => onChange(event.target.value as T)}>
        {(Object.keys(options) as T[]).map((key) => (
          <option key={key} value={key}>
            {options[key]}
          </option>
        ))}
      </select>
    </label>
  );
}
