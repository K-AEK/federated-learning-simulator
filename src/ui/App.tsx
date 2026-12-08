import { useState } from 'react';
import type { SimulationConfig } from '../core/simulation';
import { PRESETS } from '../state/presets';
import { stageIndex } from '../state/stages';
import { useSimulation } from '../state/useSimulation';
import { Comparison } from './Comparison';
import { ControlPanel } from './ControlPanel';
import { FleetScene } from './FleetScene';
import { Inspector } from './Inspector';
import { RunCharts } from './RunCharts';
import { StageSign } from './StageSign';
import { Transport } from './Transport';

export function App() {
  const [config, setConfig] = useState<SimulationConfig>(PRESETS[0].config);
  const [speed, setSpeed] = useState(1);
  const [selectedClient, setSelectedClient] = useState<number | null>(null);
  const view = useSimulation(config);

  const changeConfig = (next: SimulationConfig) => {
    setConfig(next);
    setSelectedClient(null);
  };

  return (
    <>
      <header>
        <h1>Federated Learning Simulator</h1>
        <p>
          A fleet of vehicles learns to read traffic signs together, without sharing a single image. The training is
          real and runs in your browser.
        </p>
      </header>
      <main>
        <ControlPanel config={config} onChange={changeConfig} />
        <section className="panel stage-panel" aria-label="Simulation">
          <StageSign view={view} config={config} />
          <div className="scene-frame">
            <FleetScene
              key={JSON.stringify(config)}
              view={view}
              config={config}
              speed={speed}
              selectedClient={selectedClient}
              onSelectClient={setSelectedClient}
            />
          </div>
          <Transport view={view} speed={speed} onSpeedChange={setSpeed} />
        </section>
        <Inspector
          view={view}
          strategy={config.strategy}
          selectedClient={selectedClient}
          onClose={() => setSelectedClient(null)}
        />
        {view.initial && (
          <RunCharts
            initial={view.initial}
            results={view.results}
            round={view.round}
            rounds={config.rounds}
            completed={view.completed}
            uploaded={view.stage >= stageIndex('select') && view.result !== undefined}
            selectedClient={selectedClient}
            onSelectClient={setSelectedClient}
            onJump={view.jump}
          />
        )}
      </main>
      <Comparison config={config} />
    </>
  );
}
