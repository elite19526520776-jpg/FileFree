import { useEffect, useRef, useState } from 'react';
import { errorCode } from '../core/errors';
import type { ErrorCode } from '../core/errors';
import type { Job, JobResult } from '../work/protocol';
import { runJob } from '../work/run';

export function useJob() {
  const active = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState<'preparing' | 'working'>();
  const [status, setStatus] = useState<{ done: number; total: number }>();
  const [error, setError] = useState<ErrorCode>();
  const [cancelled, setCancelled] = useState(false);
  useEffect(() => () => { active.current?.abort(); active.current = null; }, []);

  async function start<T extends Job>(job: T, phase: 'preparing' | 'working', receive: (result: JobResult<T>) => void) {
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    setBusy(phase);
    setStatus(undefined);
    setError(undefined);
    setCancelled(false);
    try {
      const result = await runJob(job, controller.signal, (done, total) => setStatus({ done, total }));
      if (active.current === controller) receive(result);
    } catch (error) {
      if (active.current === controller) setError(errorCode(error));
    } finally {
      if (active.current === controller) { active.current = null; setBusy(undefined); }
    }
  }

  function stop() {
    active.current?.abort();
    active.current = null;
    setBusy(undefined);
    setStatus(undefined);
    setCancelled(true);
  }

  function reset() {
    setError(undefined);
    setCancelled(false);
  }

  return { start, stop, reset, busy, status, error, setError, cancelled };
}
