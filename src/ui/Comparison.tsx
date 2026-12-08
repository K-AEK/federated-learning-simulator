import { memo, useState } from 'react';
import type { SimulationConfig } from '../core/simulation';
import { getStrategy, STRATEGIES, type StrategyId } from '../core/strategies';
import { useComparison } from '../state/useComparison';
import { percent } from './format';
import { LineChart } from './LineChart';

/** Checked for colour-blind separation and contrast on white. */
const COLORS: Record<StrategyId, string> = {
  fedavg: '#0b5fa5',
  oort: '#c8531c',
  feddqa: '#00866a',
  irrelevance: '#8a5cc2',
  dasa: '#b8860b',
  median: '#c23b72',
};

export const Comparison = memo(function Comparison({ config }: { config: SimulationConfig }) {
  const { results, running, start } = useComparison(config);
  const [highlighted, setHighlighted] = useState<StrategyId | null>(null);
  const ranked = [...results].sort((a, b) => b.accuracy.at(-1)! - a.accuracy.at(-1)!);
  const attacked = config.attack !== 'none';

  return (
    <section className="panel">
      <div className="comparison-title">
        <div>
          <h2>Compare all strategies</h2>
          <p className="note">
            Runs the current scenario once per strategy, with the same data, attackers and starting model.
          </p>
        </div>
        <button type="button" className="primary" onClick={start} disabled={running}>
          {running ? `Running ${results.length + 1} of ${STRATEGIES.length}` : 'Run comparison'}
        </button>
      </div>

      {results.length > 0 && (
        <div className="comparison-body">
          <LineChart
            series={results.map(({ strategy, accuracy }) => ({
              id: strategy,
              name: getStrategy(strategy).name,
              color: COLORS[strategy],
              values: accuracy,
            }))}
            rounds={config.rounds}
            width={760}
            height={300}
            label="Accuracy of each strategy after each round"
            highlighted={highlighted}
          />
          <table>
            <thead>
              <tr>
                <th scope="col">Strategy</th>
                <th scope="col">Accuracy</th>
                <th scope="col">Macro F1</th>
                {attacked && <th scope="col">Attackers’ share</th>}
              </tr>
            </thead>
            <tbody onPointerLeave={() => setHighlighted(null)}>
              {ranked.map(({ strategy, accuracy, finalF1, attackerShare }) => (
                <tr key={strategy} onPointerEnter={() => setHighlighted(strategy)}>
                  <th scope="row">
                    <i style={{ background: COLORS[strategy] }} />
                    {getStrategy(strategy).name}
                  </th>
                  <td>{percent(accuracy.at(-1)!)}</td>
                  <td>{finalF1.toFixed(2)}</td>
                  {attacked && <td>{percent(attackerShare)}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
});
