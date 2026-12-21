import { DestroyRef, inject, Injectable, Injector } from '@angular/core';
import { type PreloadingStrategy, type Route, RouterPreloader } from '@angular/router';
import { catchError, EMPTY, Observable, type Subscriber, type Subscription } from 'rxjs';

/**
 * How long a preloading pass leaves to the page just opened before its first route, where the browser
 * has no `requestIdleCallback` to tell idle time by (Safari).
 */
const PASS_HEAD_START_MS = 2000;

interface AppRoutePreloadData {
  preload?: boolean;
  preloadPriority?: number;
}

interface AppRoutePreloadTask {
  cancelled: boolean;
  done: boolean;
  load: () => Observable<unknown>;
  order: number;
  priority: number;
  resolve?: () => void;
  subscriber: Subscriber<void>;
  subscription?: Subscription;
}

@Injectable({
  providedIn: 'root'
})
export class AppRoutePreloadingStrategy implements PreloadingStrategy {
  private readonly injector = inject(Injector);
  private readonly queue: AppRoutePreloadTask[] = [];
  private activeTask?: AppRoutePreloadTask;
  private drainScheduled = false;
  private nextOrder = 0;

  /** When the preloading pass under way started, which its routes wait from (`waitForIdle`). */
  private passStartedAt = 0;

  constructor() {
    if (typeof window === 'undefined') {
      return;
    }

    // Preloading skips every route while offline (see `canPreloadForNetwork`), and the router only
    // preloads again after its next navigation: coming back online is the moment to catch up.
    // Resolved lazily - `RouterPreloader` itself depends on this strategy.
    const preloadOnReconnect = (): void => {
      this.injector
        .get(RouterPreloader)
        .preload()
        .subscribe({ error: (): void => undefined });
    };

    window.addEventListener('online', preloadOnReconnect);
    inject(DestroyRef).onDestroy(() => window.removeEventListener('online', preloadOnReconnect));
  }

  preload(route: Route, load: () => Observable<unknown>): Observable<unknown> {
    const data = route.data as AppRoutePreloadData | undefined;

    if (!data?.preload) {
      return EMPTY;
    }

    if (!this.canPreloadForNetwork()) {
      return EMPTY;
    }

    return new Observable<void>(subscriber => {
      const task: AppRoutePreloadTask = {
        cancelled: false,
        done: false,
        load,
        order: this.nextOrder++,
        priority: data.preloadPriority ?? 0,
        subscriber
      };

      // The router hands over all the routes of a pass at once: the first one starts it.
      if (!this.activeTask && !this.queue.length) {
        this.passStartedAt = performance.now();
      }

      this.queue.push(task);
      this.sortQueue();
      this.scheduleDrain();

      return () => this.cancelTask(task);
    });
  }

  private canPreloadForNetwork(): boolean {
    if (typeof navigator === 'undefined') {
      return true;
    }

    // Never offline: a browser caches a failed dynamic import for the life of the document, so a
    // preload attempted without a connection would break the very route it was warming.
    if (!navigator.onLine) {
      return false;
    }

    const connection = (
      navigator as Navigator & {
        connection?: { effectiveType?: string; saveData?: boolean };
      }
    ).connection;

    if (connection?.saveData) {
      return false;
    }

    return !['slow-2g', '2g'].includes(connection?.effectiveType ?? '');
  }

  private cancelTask(task: AppRoutePreloadTask): void {
    if (task.done) {
      return;
    }

    task.cancelled = true;
    task.subscription?.unsubscribe();
    task.resolve?.();

    if (this.activeTask === task) {
      this.finishTask(task);
    }
  }

  private dequeue(): AppRoutePreloadTask | undefined {
    while (this.queue.length) {
      const task = this.queue.shift();

      if (task && !task.cancelled) {
        return task;
      }
    }

    return undefined;
  }

  private async drainQueue(): Promise<void> {
    if (this.activeTask) {
      return;
    }

    const task = this.dequeue();

    if (!task) {
      return;
    }

    this.activeTask = task;

    try {
      await this.waitForIdle();

      if (!task.cancelled && this.canPreloadForNetwork()) {
        await this.loadTask(task);
      }
    } finally {
      this.finishTask(task);
    }
  }

  private finishTask(task: AppRoutePreloadTask): void {
    if (task.done) {
      return;
    }

    task.done = true;
    task.subscription?.unsubscribe();

    if (this.activeTask === task) {
      this.activeTask = undefined;
    }

    // Only now that it is no longer the active one: where another navigation has ended meanwhile, the
    // last route of a pass completing starts the next pass within this call.
    task.subscriber.complete();

    if (this.queue.length) {
      this.scheduleDrain();
    }
  }

  private loadTask(task: AppRoutePreloadTask): Promise<void> {
    return new Promise(resolve => {
      task.resolve = resolve;

      try {
        task.subscription = task
          .load()
          .pipe(catchError(() => EMPTY))
          .subscribe({
            complete: resolve,
            error: resolve
          });
      } catch {
        resolve();
      }
    });
  }

  private scheduleDrain(): void {
    if (this.drainScheduled) {
      return;
    }

    this.drainScheduled = true;

    void Promise.resolve().then(() => {
      this.drainScheduled = false;
      void this.drainQueue();
    });
  }

  private sortQueue(): void {
    this.queue.sort((current, next) => next.priority - current.priority || current.order - next.order);
  }

  private waitForIdle(): Promise<void> {
    if (typeof window === 'undefined') {
      return Promise.resolve();
    }

    return new Promise(resolve => {
      const win = window as Window & {
        requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number;
      };

      if (win.requestIdleCallback) {
        win.requestIdleCallback(() => resolve(), { timeout: 5000 });
        return;
      }

      // Once for the whole pass, rather than before each of its routes.
      win.setTimeout(() => resolve(), Math.max(0, PASS_HEAD_START_MS - (performance.now() - this.passStartedAt)));
    });
  }
}
