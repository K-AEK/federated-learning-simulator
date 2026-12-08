import { useEffect, useRef, useState } from 'react';

const reducedMotion = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Animation progress of the current stage, from 0 to 1. Restarts whenever `key` changes. */
export function useStageProgress(options: {
  key: string;
  running: boolean;
  done: boolean;
  duration: number;
  onFinish: () => void;
}): number {
  const { key, running, done, duration, onFinish } = options;
  const elapsed = useRef({ key, progress: 0 });
  const [, redraw] = useState(0);
  if (elapsed.current.key !== key) elapsed.current = { key, progress: 0 };

  useEffect(() => {
    if (!running) return;
    let frame = 0;
    let previous: number | null = null;
    const tick = (now: number) => {
      const current = elapsed.current;
      current.progress += previous === null ? 0 : (now - previous) / duration;
      previous = now;
      if (current.progress >= 1) {
        current.progress = 1;
        onFinish();
        return;
      }
      redraw((n) => n + 1);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [key, running, duration, onFinish]);

  if (done) return 1;
  // Without motion, each stage shows its outcome and simply waits.
  return reducedMotion() && running ? 1 : elapsed.current.progress;
}
