import { useEffect, useState } from 'react';

type ApiDataState<T> = {
  data: T | null;
  error: string | null;
  loading: boolean;
};

export function useApiData<T>(load: () => Promise<T>): ApiDataState<T> {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setData(null);
    setError(null);

    load()
      .then((result) => {
        if (active) setData(result);
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Unexpected API error');
      });

    return () => {
      active = false;
    };
  }, [load]);

  return { data, error, loading: data === null && error === null };
}
