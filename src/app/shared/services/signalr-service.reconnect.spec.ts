import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import * as signalR from '@microsoft/signalr';

import { environment } from 'src/environments/environment';
import { SignalrService } from './signalr-service';

const RECORD_SEPARATOR = '\x1e';

type Network = 'up' | 'slow' | 'down' | 'hanging';

let network: Network;
let openSockets: FakeWebSocket[];

/** Speaks just enough of the hub protocol for the real SignalR client to run on top of it. */
class FakeWebSocket {
  static readonly OPEN = 1;

  readyState = 0;
  isSilent = false;
  onopen: ((event: object) => void) | null = null;
  onclose: ((event: object) => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;

  constructor() {
    if (network === 'hanging') {
      return;
    }

    setTimeout(
      () => {
        if (network === 'down') {
          this.close();
          return;
        }

        this.readyState = FakeWebSocket.OPEN;
        openSockets.push(this);
        this.onopen?.({});
      },
      network === 'slow' ? 15_000 : 5
    );
  }

  send(data: string): void {
    if (this.isSilent) {
      return;
    }

    data
      .split(RECORD_SEPARATOR)
      .filter(Boolean)
      .map(record => JSON.parse(record) as { protocol?: string; invocationId?: string })
      .forEach(({ protocol, invocationId }) => {
        if (protocol) {
          this.reply({});
        } else if (invocationId) {
          this.reply({ type: 3, invocationId, result: null });
        }
      });
  }

  close(): void {
    if (this.readyState !== 3) {
      this.readyState = 3;
      this.onclose?.({ code: 1006 });
    }
  }

  private reply(message: object): void {
    setTimeout(() => this.onmessage?.({ data: JSON.stringify(message) + RECORD_SEPARATOR }), 1);
  }
}

/**
 * The other spec fakes the whole HubConnection, and with it any timer SignalR keeps for itself. That
 * is how a reconnect that slept for minutes in front of a returning player once went unnoticed.
 */
describe('SignalrService on the real SignalR client', () => {
  let service: SignalrService;

  beforeEach(async () => {
    vi.useFakeTimers({
      toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date', 'performance']
    });
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(console, 'info').mockImplementation(() => undefined);
    localStorage.setItem(`${environment.localStoragePrefix}user-id`, 'user-1');
    network = 'up';
    openSockets = [];
    setVisibility('visible');

    // Outside a browser SignalR brings its own WebSocket and HTTP client: both are replaced here.
    // eslint-disable-next-line @typescript-eslint/unbound-method -- called with its own `this` below
    const withUrl = signalR.HubConnectionBuilder.prototype.withUrl as (
      url: string,
      options: object
    ) => signalR.HubConnectionBuilder;
    vi.spyOn(signalR.HubConnectionBuilder.prototype, 'withUrl').mockImplementation(function (
      this: signalR.HubConnectionBuilder,
      url: string,
      options: object
    ) {
      return withUrl.call(this, url, {
        ...options,
        WebSocket: FakeWebSocket,
        httpClient: { getCookieString: () => '' }
      });
    });

    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
    service = TestBed.inject(SignalrService);
    service.startConnection();
    await vi.advanceTimersByTimeAsync(100);
    expect(service.connected()).toBe(true);
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    vi.restoreAllMocks();
    vi.useRealTimers();
    localStorage.clear();
  });

  it('reconnects as soon as the player is back, however long the outage while they were away', async () => {
    setVisibility('hidden');
    dropConnection('down');
    await vi.advanceTimersByTimeAsync(170_000);
    network = 'up';
    await vi.advanceTimersByTimeAsync(1_000);
    expect(service.connected()).toBe(false);

    setVisibility('visible');
    await vi.advanceTimersByTimeAsync(100);

    expect(service.connected()).toBe(true);
  });

  it('retries quickly when the player is back before the network is', async () => {
    setVisibility('hidden');
    dropConnection('down');
    await vi.advanceTimersByTimeAsync(170_000);

    setVisibility('visible');
    await vi.advanceTimersByTimeAsync(3_000);
    network = 'up';
    await vi.advanceTimersByTimeAsync(6_000);

    expect(service.connected()).toBe(true);
  });

  it('reconnects as soon as the browser is online again', async () => {
    dropConnection('down');
    await vi.advanceTimersByTimeAsync(170_000);
    network = 'up';

    window.dispatchEvent(new Event('online'));
    await vi.advanceTimersByTimeAsync(100);

    expect(service.connected()).toBe(true);
  });

  it('replaces a socket that died without a word while the page was hidden', async () => {
    setVisibility('hidden');
    await vi.advanceTimersByTimeAsync(3_000);
    openSockets.forEach(socket => (socket.isSilent = true));

    setVisibility('visible');
    await vi.advanceTimersByTimeAsync(5_100);

    expect(service.connected()).toBe(true);
    expect(openSockets).toHaveLength(2);
  });

  it('reconnects at once when the server closes the connection, as it does when it restarts', async () => {
    openSockets[0].onmessage?.({ data: JSON.stringify({ type: 7, allowReconnect: true }) + RECORD_SEPARATOR });
    await vi.advanceTimersByTimeAsync(100);

    expect(service.connected()).toBe(true);
    expect(openSockets).toHaveLength(2);
  });

  it('starts the backoff over when the player returns during an attempt, not only between two', async () => {
    setVisibility('hidden');
    dropConnection('down');
    await vi.advanceTimersByTimeAsync(170_000);
    network = 'hanging';
    window.dispatchEvent(new Event('online'));
    await vi.advanceTimersByTimeAsync(170_000);
    // Off its natural schedule, so that an attempt is hanging at the moment of the return.
    while (!isAttemptUnderWay()) {
      await vi.advanceTimersByTimeAsync(1_000);
    }

    setVisibility('visible');
    network = 'up';
    await vi.advanceTimersByTimeAsync(12_000);

    expect(service.connected()).toBe(true);
  });

  it('gives a slow network longer on every attempt, instead of cutting each one short', async () => {
    dropConnection('slow');

    await vi.advanceTimersByTimeAsync(60_000);

    expect(service.connected()).toBe(true);
  });

  it('checks a socket that still looks open once the browser is online again', async () => {
    // Switching from wifi to mobile data can leave the old socket behind without closing it.
    openSockets.forEach(socket => (socket.isSilent = true));

    window.dispatchEvent(new Event('online'));
    await vi.advanceTimersByTimeAsync(6_000);

    expect(service.connected()).toBe(true);
    expect(openSockets).toHaveLength(2);
  });

  it('replaces a socket on which a call goes unanswered, and fails the call', async () => {
    const onSettled = vi.fn<(outcome: string) => void>();
    openSockets.forEach(socket => (socket.isSilent = true));

    void service.sendMessage('Move').then(
      () => onSettled('answered'),
      () => onSettled('failed')
    );
    await vi.advanceTimersByTimeAsync(9_000);

    expect(onSettled).toHaveBeenCalledExactlyOnceWith('failed');
    expect(service.connected()).toBe(true);
    expect(openSockets).toHaveLength(2);
  });

  it('leaves a socket alone once the call on it is answered', async () => {
    const send = vi.spyOn(openSockets[0], 'send');

    await Promise.all([service.sendMessage('Move'), vi.advanceTimersByTimeAsync(9_000)]);

    expect(send).toHaveBeenCalledOnce();
    expect(openSockets).toHaveLength(1);
  });

  it('gives up on a connect that hangs and hands its subscribers to the next connection', async () => {
    const onGameList = vi.fn();
    service.subscribeToMethod('GameList', onGameList);
    dropConnection('hanging');
    await vi.advanceTimersByTimeAsync(5_000);
    network = 'up';
    await vi.advanceTimersByTimeAsync(10_000);

    expect(service.connected()).toBe(true);

    openSockets.at(-1)?.onmessage?.({
      data: JSON.stringify({ type: 1, target: 'GameList', arguments: [{ gameList: [] }] }) + RECORD_SEPARATOR
    });
    expect(onGameList).toHaveBeenCalledExactlyOnceWith({ gameList: [] });
  });

  it('holds a message until the connection is back instead of failing it', async () => {
    const onSettled = vi.fn<(outcome: string) => void>();
    dropConnection('down');
    await vi.advanceTimersByTimeAsync(50);

    void service.sendMessage('Surrender').then(
      () => onSettled('sent'),
      () => onSettled('failed')
    );
    await vi.advanceTimersByTimeAsync(1_000);
    expect(onSettled).not.toHaveBeenCalled();

    network = 'up';
    await vi.advanceTimersByTimeAsync(10_000);
    expect(onSettled).toHaveBeenCalledExactlyOnceWith('sent');
  });

  function isAttemptUnderWay(): boolean {
    return service.connectionState() === signalR.HubConnectionState.Connecting;
  }

  function dropConnection(nextNetwork: Network): void {
    network = nextNetwork;
    openSockets.splice(0).forEach(socket => socket.close());
  }

  function setVisibility(state: DocumentVisibilityState): void {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
    document.dispatchEvent(new Event('visibilitychange'));
  }
});
