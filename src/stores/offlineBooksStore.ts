import { create } from 'zustand';

import { enforceChapterCacheLimit, suspendChapterCacheLimit } from '@/services/chapterCacheLimit';
import {
  clearAllOfflineCaches,
  clearOfflineBookCache,
  loadOnlineBookOfflineStats,
} from '@/services/offlineBooks';
import {
  cacheOnlineBookContent,
  ensureOnlineBookCatalog,
  type ClearOnlineBookContentResult,
} from '@/services/onlineBook';
import { invalidateStorageOverview } from '@/services/storage';
import { resolveShelfBookId, useBookshelfUpdateStore } from '@/stores/bookshelfUpdateStore';
import { AppError, getErrorMessage } from '@/utils/errors';

/**
 * 离线任务状态。
 *
 * 任务在模块级队列里逐本串行执行（复用 onlineBook.cacheOnlineBookContent 的全局缓存队列），
 * 离开页面后仍会继续；页面订阅 tasks 展示进度，revision 递增时重新读取统计数据。
 */

export interface OfflineBookTask {
  bookId: string;
  status: 'queued' | 'running';
  /** 已请求取消，等待当前章节请求结束后停止 */
  canceling: boolean;
  /** 已选定的章节，合并后与尚未选定的范围取并集。 */
  chapterIds?: readonly string[];
  /** 目录就绪后还需选取的前 N 章。两个范围都省略时下载整书。 */
  chapterLimit?: number;
  /** 目录未加载时数量未知。 */
  pendingTotal: number | null;
  /** 本次已处理章节数（含失败） */
  done: number;
  queuedAt: number;
}

export interface OfflineTaskResult {
  bookId: string;
  cached: number;
  failed: number;
  canceled: boolean;
  error: string | null;
}

export interface OfflineBooksState {
  tasks: Record<string, OfflineBookTask>;
  /** 缓存数据变化后递增，订阅方据此重新读取统计 */
  revision: number;
  /** 将若干本书加入离线队列，全部结束（完成/取消/失败）后返回各自结果 */
  startOffline: (bookIds: string[], chapterLimit?: number) => Promise<OfflineTaskResult[]>;
  /** 取消单本：排队中的直接移除，运行中的在下一章之前停止 */
  cancelBook: (bookId: string) => void;
  /** 取消全部排队与运行中的任务 */
  cancelAll: () => void;
  clearBookCache: (bookId: string) => Promise<ClearOnlineBookContentResult>;
  clearAllCaches: () => Promise<number>;
  bumpRevision: () => void;
}

type TaskWaiter = (result: OfflineTaskResult) => void;

const waiters = new Map<string, TaskWaiter[]>();
const cancelRequested = new Set<string>();
let workerPromise: Promise<void> | null = null;

function addWaiter(bookId: string, waiter: TaskWaiter): void {
  const list = waiters.get(bookId);

  if (list) {
    list.push(waiter);
    return;
  }

  waiters.set(bookId, [waiter]);
}

function isWholeBook(task: OfflineBookTask) {
  return task.chapterLimit === undefined && !task.chapterIds;
}

function mergeOfflineTask(incoming: OfflineBookTask, target: OfflineBookTask): OfflineBookTask {
  const active = incoming.status === 'running' ? incoming : target;
  const whole = isWholeBook(incoming) || isWholeBook(target);
  const fixed =
    incoming.chapterIds && target.chapterIds
      ? Array.from(new Set([...target.chapterIds, ...incoming.chapterIds]))
      : (target.chapterIds ?? incoming.chapterIds);
  return {
    ...active,
    queuedAt: Math.min(incoming.queuedAt, target.queuedAt),
    chapterLimit: whole
      ? undefined
      : Math.max(incoming.chapterLimit ?? 0, target.chapterLimit ?? 0) || undefined,
    chapterIds: whole ? undefined : fixed,
    pendingTotal: active.status === 'running' ? active.pendingTotal : null,
  };
}

/** 已处理的章节（含失败）计入限额。入队时固定的其他章节仍应下载。 */
function selectRemainingChapters(
  task: OfflineBookTask,
  pending: readonly string[],
  attempted: ReadonlySet<string>,
) {
  if (isWholeBook(task)) return undefined;
  const selected = new Set(attempted);
  for (const id of pending) {
    if (selected.size >= (task.chapterLimit ?? 0)) break;
    selected.add(id);
  }
  for (const id of task.chapterIds ?? []) selected.add(id);
  return Array.from(selected).filter((id) => !attempted.has(id));
}

export const useOfflineBooksStore = create<OfflineBooksState>((set, get) => {
  // 只有正在执行的那一本可以发起目录请求。
  let cancelCatalog: (() => void) | undefined;
  const finishTask = (bookId: string, result: OfflineTaskResult) => {
    const hadTask = Boolean(get().tasks[bookId]);

    set((state) => {
      const nextTasks = { ...state.tasks };

      if (hadTask) {
        delete nextTasks[bookId];
      }

      return { tasks: nextTasks, revision: state.revision + 1 };
    });

    const list = waiters.get(bookId);
    waiters.delete(bookId);
    list?.forEach((resolve) => resolve(result));
  };

  const runQueue = async () => {
    while (true) {
      const next = Object.values(get().tasks)
        .filter((task) => task.status === 'queued')
        .sort((left, right) => left.queuedAt - right.queuedAt)[0];

      if (!next) {
        break;
      }

      let bookId = next.bookId;

      if (cancelRequested.has(bookId)) {
        cancelRequested.delete(bookId);
        finishTask(bookId, { bookId, cached: 0, failed: 0, canceled: true, error: null });
        continue;
      }

      set((state) => {
        const current = state.tasks[bookId];

        if (!current) {
          return state;
        }

        return {
          tasks: { ...state.tasks, [bookId]: { ...current, status: 'running' } },
        };
      });

      const result: OfflineTaskResult = {
        bookId,
        cached: 0,
        failed: 0,
        canceled: false,
        error: null,
      };
      const releaseCacheLimitSuspend = suspendChapterCacheLimit();
      const onProgress = (done: number, total: number) => {
        const processed = result.cached + result.failed;
        set((state) => {
          const current = state.tasks[bookId];
          if (!current) return state;
          return {
            tasks: {
              ...state.tasks,
              [bookId]: { ...current, done: processed + done, pendingTotal: processed + total },
            },
          };
        });
      };

      try {
        if (next.pendingTotal === null) {
          // 若前面有预览或阅读器在取同一本书的目录，取消时立即让下一本开始，
          // 保留其他调用方的请求，只中止离线任务自己的请求。
          const controller = new AbortController();
          const cancelled = new Promise<never>((_, reject) => {
            cancelCatalog = () => {
              controller.abort();
              reject(new AppError('CANCELLED', '离线已取消'));
            };
          });
          bookId = await Promise.race([ensureOnlineBookCatalog(bookId, controller), cancelled]);
          cancelCatalog = undefined;
        }

        // 取目录、查询范围和下载正文期间都可能发生合并。每次按最新范围补齐，再统一通知等待者。
        const attempted = new Set<string>();
        while (!cancelRequested.has(bookId)) {
          const task = get().tasks[bookId];
          const rangeChanged = () => {
            const latest = get().tasks[bookId];
            return (
              latest.chapterLimit !== task.chapterLimit || latest.chapterIds !== task.chapterIds
            );
          };
          let chapterIds = task.chapterIds;
          if (task.pendingTotal === null || attempted.size > 0) {
            const stats = await loadOnlineBookOfflineStats(bookId, task.chapterLimit);
            if (cancelRequested.has(bookId)) break;
            if (rangeChanged()) continue;
            if (!stats.totalChapters) throw new AppError('TOC_EMPTY', '目录加载失败，请重试。');
            chapterIds = selectRemainingChapters(task, stats.chapterIds ?? [], attempted);
            onProgress(0, chapterIds?.length ?? stats.pendingChapters);
          }
          if (chapterIds?.length === 0) break;
          const pass = await cacheOnlineBookContent(bookId, {
            chapterIds,
            excludeChapterIds: attempted,
            onProgress,
            shouldCancel: () => cancelRequested.has(bookId),
          });
          result.cached += pass.cached;
          result.failed += pass.failed;
          result.canceled = pass.canceled;
          if (pass.canceled || !chapterIds || !rangeChanged()) break;
          for (const id of chapterIds) attempted.add(id);
        }
        result.canceled ||= cancelRequested.has(bookId);
      } catch (error) {
        bookId = resolveShelfBookId(bookId);
        result.canceled = cancelRequested.has(bookId);
        result.error = result.canceled ? null : getErrorMessage(error);
      } finally {
        cancelCatalog = undefined;
        releaseCacheLimitSuspend();
        invalidateStorageOverview();
      }

      cancelRequested.delete(bookId);
      result.bookId = bookId;
      finishTask(bookId, result);
    }

    void enforceChapterCacheLimit();
  };

  const hasQueuedTask = () => Object.values(get().tasks).some((task) => task.status === 'queued');

  const ensureWorker = () => {
    if (workerPromise) {
      return;
    }

    workerPromise = runQueue().finally(() => {
      workerPromise = null;

      if (hasQueuedTask()) {
        ensureWorker();
      }
    });
  };

  return {
    tasks: {},
    revision: 0,

    startOffline: async (bookIds, chapterLimit) => {
      const uniqueIds = Array.from(new Set(bookIds.map(resolveShelfBookId)));

      if (uniqueIds.length === 0) {
        return [];
      }

      const immediate = new Map<string, OfflineTaskResult>();
      const waitPromises = new Map<string, Promise<OfflineTaskResult>>();
      const waitForTask = (bookId: string) => {
        waitPromises.set(
          bookId,
          new Promise<OfflineTaskResult>((resolve) =>
            addWaiter(resolveShelfBookId(bookId), resolve),
          ),
        );
      };
      const existingIds = new Set(Object.keys(get().tasks));

      for (const bookId of uniqueIds) {
        if (existingIds.has(bookId)) {
          waitForTask(bookId);
        }
      }

      const missingIds = uniqueIds.filter((bookId) => !existingIds.has(bookId));

      if (missingIds.length > 0) {
        const before = useBookshelfUpdateStore.getState().mergedBooks;
        const loaded = await Promise.all(
          missingIds.map(async (bookId) => {
            try {
              const stats = await loadOnlineBookOfflineStats(bookId, chapterLimit);
              return { bookId, stats, error: null as string | null };
            } catch (error) {
              return { bookId, stats: null, error: getErrorMessage(error) };
            }
          }),
        );

        const now = Date.now();
        const newTasks: Record<string, OfflineBookTask> = {};
        const mergedTargets = new Set<string>();
        const after = useBookshelfUpdateStore.getState().mergedBooks;
        if (after !== before) {
          for (const [id, target] of after) {
            if (before.get(id) !== target) mergedTargets.add(target);
          }
        }

        loaded.forEach((entry, index) => {
          // 普通重复请求沿用已有任务。统计期间合并的两本书要保留各自的范围。
          const targetId = resolveShelfBookId(entry.bookId);
          const existing = newTasks[targetId] ?? get().tasks[targetId];
          if (existing && !mergedTargets.has(targetId)) {
            waitForTask(entry.bookId);
            return;
          }

          // 统计期间发生合并时，丢弃旧书的章节 ID，由队列重新选择。
          const stats = targetId === entry.bookId ? entry.stats : null;
          if (!stats && targetId === entry.bookId) {
            immediate.set(entry.bookId, {
              bookId: entry.bookId,
              cached: 0,
              failed: 0,
              canceled: false,
              error: entry.error ?? '读取离线状态失败',
            });
            return;
          }

          const pendingTotal =
            !stats || stats.totalChapters === 0
              ? null
              : (stats.chapterIds?.length ?? stats.pendingChapters);
          if (pendingTotal === 0) {
            immediate.set(entry.bookId, {
              bookId: entry.bookId,
              cached: 0,
              failed: 0,
              canceled: false,
              error: null,
            });
            return;
          }

          const task: OfflineBookTask = {
            bookId: targetId,
            status: 'queued',
            canceling: false,
            chapterIds: stats?.chapterIds,
            chapterLimit: stats?.chapterIds ? undefined : chapterLimit,
            pendingTotal,
            done: 0,
            queuedAt: now + index,
          };
          newTasks[targetId] = existing ? mergeOfflineTask(task, existing) : task;
          waitForTask(entry.bookId);
        });

        if (Object.keys(newTasks).length > 0) {
          set((state) => ({ tasks: { ...state.tasks, ...newTasks } }));
        }
      }

      if (waitPromises.size > 0) {
        ensureWorker();
      }

      const results = await Promise.all(
        uniqueIds.map((bookId) => {
          const immediateResult = immediate.get(bookId);

          if (immediateResult) {
            return Promise.resolve(immediateResult);
          }

          const promise = waitPromises.get(bookId);

          if (promise) {
            return promise;
          }

          return Promise.resolve<OfflineTaskResult>({
            bookId,
            cached: 0,
            failed: 0,
            canceled: false,
            error: '离线任务未能启动',
          });
        }),
      );
      // 同批的两本书可能共用了一个任务和同一份完成结果。
      return Array.from(new Set(results));
    },

    cancelBook: (bookId) => {
      bookId = resolveShelfBookId(bookId);
      const task = get().tasks[bookId];

      if (!task) {
        return;
      }

      if (task.status === 'queued') {
        cancelRequested.delete(bookId);
        finishTask(bookId, { bookId, cached: 0, failed: 0, canceled: true, error: null });
        return;
      }

      cancelRequested.add(bookId);
      cancelCatalog?.();

      if (task.canceling) {
        return;
      }

      set((state) => {
        const current = state.tasks[bookId];

        if (!current) {
          return state;
        }

        return {
          tasks: { ...state.tasks, [bookId]: { ...current, canceling: true } },
        };
      });
    },

    cancelAll: () => {
      const tasks = Object.values(get().tasks);
      const queuedIds: string[] = [];
      const runningIds: string[] = [];

      tasks.forEach((task) => {
        if (task.status === 'queued') {
          queuedIds.push(task.bookId);
        } else {
          runningIds.push(task.bookId);
        }
      });

      queuedIds.forEach((bookId) => {
        cancelRequested.delete(bookId);
        finishTask(bookId, { bookId, cached: 0, failed: 0, canceled: true, error: null });
      });

      if (runningIds.length === 0) {
        return;
      }

      runningIds.forEach((bookId) => cancelRequested.add(bookId));
      cancelCatalog?.();

      set((state) => {
        const nextTasks = { ...state.tasks };

        runningIds.forEach((bookId) => {
          const current = nextTasks[bookId];

          if (current) {
            nextTasks[bookId] = { ...current, canceling: true };
          }
        });

        return { tasks: nextTasks };
      });
    },

    clearBookCache: async (bookId) => {
      bookId = resolveShelfBookId(bookId);
      if (get().tasks[bookId]) {
        throw new AppError('VALIDATION_FAILED', '该书正在离线，请先取消任务');
      }

      const result = await clearOfflineBookCache(bookId);
      set((state) => ({ revision: state.revision + 1 }));
      return result;
    },

    clearAllCaches: async () => {
      if (Object.keys(get().tasks).length > 0) {
        throw new AppError('VALIDATION_FAILED', '有离线任务正在进行，请先取消全部任务');
      }

      const removed = await clearAllOfflineCaches();
      set((state) => ({ revision: state.revision + 1 }));
      return removed;
    },

    bumpRevision: () => set((state) => ({ revision: state.revision + 1 })),
  };
});

// 预览、阅读器也能触发合并。同步迁移排队和运行中的任务，保留正在下载的范围和所有等待者。
useBookshelfUpdateStore.subscribe((state, previous) => {
  if (state.mergedBooks === previous.mergedBooks || !state.mergedBooks.size) return;
  useOfflineBooksStore.setState(({ tasks, revision }) => {
    const next = { ...tasks };
    for (const task of Object.values(tasks)) {
      const targetId = state.mergedBooks.get(task.bookId);
      if (!targetId) continue;
      delete next[task.bookId];
      // 旧书的章节 ID 不适用于原书，按原限额在目标目录中重新选取。
      const incoming = {
        ...task,
        bookId: targetId,
        chapterIds: undefined,
        chapterLimit: task.chapterLimit ?? task.chapterIds?.length,
        pendingTotal: null,
      };
      next[targetId] = next[targetId] ? mergeOfflineTask(incoming, next[targetId]) : incoming;
      if (cancelRequested.delete(task.bookId)) cancelRequested.add(targetId);
      for (const waiter of waiters.get(task.bookId) ?? []) addWaiter(targetId, waiter);
      waiters.delete(task.bookId);
    }
    return { tasks: next, revision: revision + 1 };
  });
});
