// 一个预览的规则脚本、分页和网络层共用取消信号。其他请求不注册空闲计时器。
type BeginWait = (timeoutMs: number) => () => void;
const waits = new WeakMap<AbortSignal, BeginWait>();

export function watchRequestIdle(signal: AbortSignal, idleMs: number, onIdle: () => void) {
  const active = new Set<{ timeoutMs: number }>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let disposed = false;

  const progress = () => {
    if (disposed || signal.aborted) return;
    clearTimeout(timer);
    // 用户交互不限时。并发传输以最长的调用超时为准，给网络层留出自行超时和重试的机会。
    let budget = 0;
    for (const wait of active) budget = Math.max(budget, wait.timeoutMs);
    if (Number.isFinite(budget)) {
      timer = setTimeout(onIdle, Math.min(idleMs + budget, 2_147_483_647));
    }
  };

  waits.set(signal, (timeoutMs) => {
    const wait = { timeoutMs };
    active.add(wait);
    progress();
    return () => {
      if (active.delete(wait)) progress();
    };
  });
  progress();
  return {
    progress,
    dispose() {
      disposed = true;
      waits.delete(signal);
      clearTimeout(timer);
    },
  };
}

export function beginRequestWait(signal: AbortSignal | undefined, timeoutMs: number) {
  return signal && waits.get(signal)?.(timeoutMs);
}
