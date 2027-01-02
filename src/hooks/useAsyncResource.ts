import { useEffect, useReducer, useState } from 'react';

import { toAppError, type AppError } from '@/utils/errors';

interface ResourceResult<T> {
  load: () => Promise<T>;
  attempt: number;
  data: T | null;
  error: AppError | null;
}

/** 使用稳定的加载函数，参数变化时通过 useCallback 切换资源。 */
export function useAsyncResource<T>(load: () => Promise<T>) {
  const [attempt, retry] = useReducer((value: number) => value + 1, 0);
  const [result, setResult] = useState<ResourceResult<T> | null>(null);

  useEffect(() => {
    let active = true;
    async function run() {
      try {
        const data = await load();
        if (active) setResult({ load, attempt, data, error: null });
      } catch (error) {
        if (active) setResult({ load, attempt, data: null, error: toAppError(error) });
      }
    }
    void run();
    return () => {
      active = false;
    };
  }, [load, attempt]);

  // 资源切换和重试的首帧就隐藏旧结果，无需等待 effect 执行。
  const current = result?.load === load && result.attempt === attempt ? result : null;
  return { loading: !current, data: current?.data, error: current?.error, retry };
}
