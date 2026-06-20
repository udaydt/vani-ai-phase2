import { useEffect, useRef, useState, type DependencyList } from "react";

interface ApiState<T> {
  data?: T;
  error?: string;
  loading: boolean;
  refetch: () => void;
}

/**
 * Minimal data-fetching hook: runs `fetcher` whenever `deps` change, exposes
 * loading/error/data, and a `refetch()` to re-run on demand. No external deps.
 */
export function useApi<T>(fetcher: () => Promise<T>, deps: DependencyList): ApiState<T> {
  const [data, setData] = useState<T>();
  const [error, setError] = useState<string>();
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);

  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(undefined);
    fetcherRef
      .current()
      .then((d) => {
        if (!cancelled) {
          setData(d);
          setLoading(false);
        }
      })
      .catch((e) => {
        if (!cancelled) {
          setError(e?.message ?? "Something went wrong");
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);

  return { data, error, loading, refetch: () => setTick((t) => t + 1) };
}
