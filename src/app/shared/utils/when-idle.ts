/** Resolves once the page has nothing better to do, or after `fallbackMs` in a browser that cannot tell (Safari). */
export function whenIdle(fallbackMs: number): Promise<void> {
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

    win.setTimeout(() => resolve(), fallbackMs);
  });
}
