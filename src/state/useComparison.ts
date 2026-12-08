import { useCallback, useEffect, useRef, useState } from 'react';
import type { SimulationConfig } from '../core/simulation';
import { STRATEGIES } from '../core/strategies';
import type { ComparisonResult, WorkerRequest, WorkerResponse } from '../worker/protocol';

/** Run every strategy on the same scenario, in its own worker. */
export function useComparison(config: SimulationConfig) {
  const [results, setResults] = useState<ComparisonResult[]>([]);
  const [running, setRunning] = useState(false);
  const workerRef = useRef<Worker | null>(null);

  // The strategy picked for the live run does not change the comparison.
  const scenario = JSON.stringify({ ...config, strategy: null });
  useEffect(
    () => () => {
      workerRef.current?.terminate();
      setResults([]);
      setRunning(false);
    },
    [scenario],
  );

  const start = useCallback(() => {
    workerRef.current?.terminate();
    const worker = new Worker(new URL('../worker/simulation.worker.ts', import.meta.url), { type: 'module' });
    workerRef.current = worker;
    let received = 0;
    worker.onmessage = ({ data }: MessageEvent<WorkerResponse>) => {
      if (data.type !== 'compared') return;
      setResults((previous) => [...previous, data.result]);
      if (++received === STRATEGIES.length) {
        setRunning(false);
        worker.terminate();
      }
    };
    setResults([]);
    setRunning(true);
    worker.postMessage({ type: 'compare', config } satisfies WorkerRequest);
  }, [config]);

  return { results, running, start };
}
