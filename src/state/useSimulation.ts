import { useCallback, useEffect, useReducer, useRef } from 'react';
import type { InitialState, RoundResult, SimulationConfig } from '../core/simulation';
import type { WorkerRequest, WorkerResponse } from '../worker/protocol';
import { LAST_STAGE } from './stages';

/** `step` plays the current stage to its end, then pauses. */
export type PlayMode = 'paused' | 'step' | 'run';

interface State {
  initial: InitialState | null;
  /** Computed rounds. May be one ahead of what is on screen. */
  results: RoundResult[];
  round: number;
  stage: number;
  stageDone: boolean;
  mode: PlayMode;
  /** Last round the viewer has seen through to its evaluation. */
  completed: number;
}

type Action =
  | { type: 'reset' }
  | { type: 'ready'; initial: InitialState }
  | { type: 'computed'; result: RoundResult }
  | { type: 'restart' }
  | { type: 'play'; rounds: number }
  | { type: 'pause' }
  | { type: 'step'; rounds: number }
  | { type: 'stage-finished'; rounds: number }
  | { type: 'jump'; round: number; stage: number };

const START = { round: 1, stage: 0, stageDone: false, mode: 'paused', completed: 0 } as const;
const EMPTY: State = { initial: null, results: [], ...START };

function advance(state: State, rounds: number): State {
  if (state.stage < LAST_STAGE) return { ...state, stage: state.stage + 1, stageDone: false };
  if (state.round < rounds) return { ...state, round: state.round + 1, stage: 0, stageDone: false };
  return { ...state, stageDone: true, mode: 'paused' };
}

function reducer(state: State, action: Action): State {
  const next = transition(state, action);
  return next.stage === LAST_STAGE && next.round > next.completed ? { ...next, completed: next.round } : next;
}

function transition(state: State, action: Action): State {
  switch (action.type) {
    case 'reset':
      return EMPTY;
    case 'ready':
      return { ...state, initial: action.initial };
    case 'computed':
      return { ...state, results: [...state.results, action.result] };
    case 'restart':
      return { ...state, ...START };
    case 'play': {
      const next = state.stageDone ? advance(state, action.rounds) : state;
      return next.stageDone ? next : { ...next, mode: 'run' };
    }
    case 'pause':
      return { ...state, mode: 'paused' };
    case 'step': {
      const leaveStage = state.stageDone || state.mode !== 'paused';
      const next = leaveStage ? advance(state, action.rounds) : state;
      return next.stageDone ? next : { ...next, mode: 'step' };
    }
    case 'stage-finished':
      if (state.mode === 'run') return advance(state, action.rounds);
      return { ...state, stageDone: true, mode: 'paused' };
    case 'jump':
      return { ...state, round: action.round, stage: action.stage, stageDone: true, mode: 'paused' };
  }
}

export function useSimulation(config: SimulationConfig) {
  const [state, dispatch] = useReducer(reducer, EMPTY);
  const workerRef = useRef<Worker | null>(null);
  const requestedRef = useRef(0);
  const { rounds } = config;

  // A new configuration is a new run. Terminating the worker drops any stale reply.
  useEffect(() => {
    dispatch({ type: 'reset' });
    requestedRef.current = 0;
    const worker = new Worker(new URL('../worker/simulation.worker.ts', import.meta.url), { type: 'module' });
    workerRef.current = worker;
    worker.onmessage = ({ data }: MessageEvent<WorkerResponse>) => {
      if (data.type === 'ready') dispatch({ type: 'ready', initial: data.initial });
      if (data.type === 'round') dispatch({ type: 'computed', result: data.result });
    };
    worker.postMessage({ type: 'init', config } satisfies WorkerRequest);
    return () => worker.terminate();
  }, [config]);

  // Stay one round ahead of the animation.
  const ready = state.initial !== null;
  const wanted = Math.min(state.round + 1, rounds);
  useEffect(() => {
    while (ready && requestedRef.current < wanted) {
      workerRef.current?.postMessage({ type: 'round' } satisfies WorkerRequest);
      requestedRef.current++;
    }
  }, [ready, wanted]);

  const finishStage = useCallback(() => dispatch({ type: 'stage-finished', rounds }), [rounds]);
  const jump = useCallback((round: number, stage: number) => dispatch({ type: 'jump', round, stage }), []);

  return {
    initial: state.initial,
    results: state.results,
    result: state.results[state.round - 1] as RoundResult | undefined,
    round: state.round,
    stage: state.stage,
    stageDone: state.stageDone,
    mode: state.mode,
    completed: state.completed,
    finished: state.round === rounds && state.stage === LAST_STAGE && state.stageDone,
    play: () => dispatch({ type: 'play', rounds }),
    pause: () => dispatch({ type: 'pause' }),
    step: () => dispatch({ type: 'step', rounds }),
    restart: () => dispatch({ type: 'restart' }),
    finishStage,
    jump,
  };
}

export type SimulationView = ReturnType<typeof useSimulation>;
