import { whenIdle } from './when-idle';

describe('whenIdle', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('waits for the browser to be idle', async () => {
    let becomeIdle: () => void = () => undefined;
    const onIdle = vi.fn();
    vi.stubGlobal('requestIdleCallback', (callback: () => void) => (becomeIdle = callback));

    void whenIdle(0).then(onIdle);
    await Promise.resolve();
    expect(onIdle).not.toHaveBeenCalled();

    becomeIdle();
    await Promise.resolve();
    expect(onIdle).toHaveBeenCalledOnce();
  });

  it('waits for the given time in a browser that cannot tell', async () => {
    vi.useFakeTimers();
    const onIdle = vi.fn();

    void whenIdle(2_000).then(onIdle);
    await vi.advanceTimersByTimeAsync(1_999);
    expect(onIdle).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);
    expect(onIdle).toHaveBeenCalledOnce();
  });
});
