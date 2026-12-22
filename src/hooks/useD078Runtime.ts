import { useCallback, useEffect, useRef, useState } from "react";
import { loadD078Runtime, peekD078Runtime, retryD078Runtime, type D078Runtime } from "@/lib/d078RuntimeAccess";

export interface D078RuntimeState {
  /** Null until it is loaded. Always set on native. */
  runtime: D078Runtime | null;
  failed: boolean;
  retry: () => void;
}

/** Load the D078 code and data when `needed` becomes true. */
export function useD078Runtime(needed = true): D078RuntimeState {
  const [runtime, setRuntime] = useState<D078Runtime | null>(() => peekD078Runtime());
  const [failed, setFailed] = useState(false);
  const mounted = useRef(false);

  const follow = useCallback((request: Promise<D078Runtime>) => {
    request.then(
      (next) => { if (mounted.current) setRuntime(next); },
      () => { if (mounted.current) setFailed(true); },
    );
  }, []);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  useEffect(() => {
    if (needed && !runtime) follow(loadD078Runtime());
  }, [needed, runtime, follow]);

  const retry = useCallback(() => {
    setFailed(false);
    follow(retryD078Runtime());
  }, [follow]);

  return { runtime, failed, retry };
}
