import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import * as signalR from '@microsoft/signalr';

import { environment } from '../../../environments/environment';
import { type IChatMessage } from '../interfaces/chat-message.interface';
import { type IPlayerHasLeftGameMessage } from '../interfaces/player-has-left-game-message';
import { type IPlayerHasSurrenderedMessage } from '../interfaces/player-has-surrendered-message';
import { type IPlayerOnlyConnectionStatusChangedMessage } from '../interfaces/player-only-connection-status-changed-message';
import { type IPlayerWantsRematchMessage } from '../interfaces/player-wants-rematch-message';
import { CommonHelper } from '../utils/common-util';
import { type IForegroundContext, PageVisibilityService } from './page-visibility.service';

type HubCallback<T> = (message: T) => void;
type GameFeedCallback = (event: GameFeedEvent) => boolean;
type ResyncCallback = () => void;
type GameFeedResetCallback = () => void;

const GAME_FEED_BUFFER_SIZE = 100;
const GAME_FEED_GAME_BUFFER_LIMIT = 20;

const RECONNECT_BASE_DELAY_MS = 1_500;
const RECONNECT_MAX_DELAY_VISIBLE_MS = 30_000;
// Browsers throttle background timers to roughly one tick per minute after a few
// minutes hidden, so retrying faster than this mostly burns battery and server
// capacity for a user who is not watching. Returning to the foreground cancels the
// wait immediately, so a long ceiling costs nothing in responsiveness.
const RECONNECT_MAX_DELAY_HIDDEN_MS = 300_000;

// A browser holds a connect that hangs for minutes, so an attempt is given up on. The second one gets
// longer, for networks so slow that a connect needs it; nobody is that patient with a hidden page.
const CONNECTION_ATTEMPT_TIMEOUT_MS = 10_000;
const CONNECTION_RETRY_TIMEOUT_MS = 20_000;
const CONNECTION_PROBE_TIMEOUT_MS = 5_000;
const UNANSWERED_CALL_SUSPICION_MS = 3_000;
// A momentary tab switch cannot outlive the transport, so it is not worth a round trip.
const FOREGROUND_RECOVERY_MIN_HIDDEN_MS = 2_000;

export type GameFeedEvent =
  | { methodName: 'ChatMessage'; message: IChatMessage }
  | { methodName: 'PlayerHasLeftGame'; message: IPlayerHasLeftGameMessage }
  | { methodName: 'PlayerWantsRematch'; message: IPlayerWantsRematchMessage }
  | { methodName: 'PlayerHasSurrendered'; message: IPlayerHasSurrenderedMessage }
  | { methodName: 'PlayerOnlyConnectionStatusChanged'; message: IPlayerOnlyConnectionStatusChangedMessage };

@Injectable({
  providedIn: 'root'
})
export class SignalrService {
  private readonly pageVisibilityService = inject(PageVisibilityService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly connectionStateSignal = signal(signalR.HubConnectionState.Disconnected);
  private readonly methodCallbacks = new Map<string, Set<HubCallback<never>>>();
  private readonly gameFeedCallbacks = new Set<GameFeedCallback>();
  private readonly resyncCallbacks = new Set<ResyncCallback>();
  private readonly gameFeedResetCallbacks = new Set<GameFeedResetCallback>();
  private readonly pendingGameFeedEvents = new Map<string, GameFeedEvent[]>();
  private gameFeedReplayDepth = 0;
  private readonly pendingRetryWakeUps = new Set<() => void>();

  private hubConnection: signalR.HubConnection | null = null;
  private startPromise: Promise<void> | null = null;
  private recoveryPromise: Promise<void> | null = null;
  private hasConnectedBefore = false;
  private isRegistered = false;
  private failedAttempts = 0;

  readonly connectionState = this.connectionStateSignal.asReadonly();
  /** Whether the socket is up. Enough to show a screen: what it sends waits for the registration. */
  readonly connected = computed(() => this.connectionState() === signalR.HubConnectionState.Connected);

  constructor() {
    const unsubscribeFromForeground = this.pageVisibilityService.onForeground(context => {
      this.onForeground(context);
    });

    // Switching networks can leave the old socket behind, open in name only.
    const onOnline = (): void => void this.recoverConnection();
    window.addEventListener('online', onOnline);

    this.destroyRef.onDestroy(() => {
      unsubscribeFromForeground();
      window.removeEventListener('online', onOnline);
      this.resyncCallbacks.clear();
      this.gameFeedCallbacks.clear();
      this.gameFeedResetCallbacks.clear();
    });
  }

  /** Whether the hub knows who this is, which it does a round trip after the socket is up. */
  get isConnected(): boolean {
    return this.isRegistered;
  }

  startConnection(): void {
    this.ensureConnection();
    void this.start();
  }

  /** Resolves once connected, by when the hub has pushed the lobby or the game in progress by itself. */
  whenConnected(): Promise<void> {
    return this.start();
  }

  subscribeToMethod<T>(methodName: string, callback: HubCallback<T>): () => void {
    // Kept here as well as on the connection, which is replaced after every drop.
    const callbacks = this.methodCallbacks.get(methodName) ?? new Set();
    this.methodCallbacks.set(methodName, callbacks.add(callback));
    this.hubConnection?.on(methodName, callback);

    return () => {
      callbacks.delete(callback);
      this.hubConnection?.off(methodName, callback);
    };
  }

  /**
   * True while game feed events are history rather than news: the hub replaying the whole feed
   * while a connection registers, or this service handing a new subscriber what arrived before
   * it subscribed. Lets screens show those lines without announcing each one again.
   */
  get isReplayingGameFeed(): boolean {
    return this.gameFeedReplayDepth > 0;
  }

  subscribeToGameFeed(callback: GameFeedCallback): () => void {
    this.gameFeedCallbacks.add(callback);
    this.gameFeedReplayDepth++;
    try {
      this.replayPendingGameFeedEvents(callback);
    } finally {
      this.gameFeedReplayDepth--;
    }

    return () => this.gameFeedCallbacks.delete(callback);
  }

  /**
   * Runs `callback` whenever server state may have moved on without this client:
   * after any reconnection, and after the page returns from the background with a
   * transport that did not survive. Subscribers must refetch whatever authoritative
   * state their screen renders; a hub push cannot be relied on to have arrived.
   */
  onResync(callback: ResyncCallback): () => void {
    this.resyncCallbacks.add(callback);

    return () => this.resyncCallbacks.delete(callback);
  }

  /**
   * Runs just before the hub replays the game feed from the beginning, which it does on
   * every reconnection. Subscribers accumulate feed events into a list, so they have to
   * drop what they are holding or the replay renders every line a second time.
   */
  onGameFeedReset(callback: GameFeedResetCallback): () => void {
    this.gameFeedResetCallbacks.add(callback);

    return () => this.gameFeedResetCallbacks.delete(callback);
  }

  async sendMessage<TResponse = unknown, TParameters = unknown>(
    method: string,
    parameters?: TParameters
  ): Promise<TResponse> {
    await this.start();

    // A socket can die without a word, which nothing else notices for two minutes. Meanwhile the screen
    // may show as done what never reached the hub, like a piece on its new square.
    const suspicionTimeoutId = window.setTimeout(
      (): void => void this.recoverConnection(),
      UNANSWERED_CALL_SUSPICION_MS
    );
    const args = parameters === undefined || parameters === null ? [] : [parameters];

    try {
      return await this.ensureConnection().invoke<TResponse>(method, ...args);
    } finally {
      window.clearTimeout(suspicionTimeoutId);
    }
  }

  private ensureConnection(): signalR.HubConnection {
    if (this.hubConnection) {
      return this.hubConnection;
    }

    const connection = new signalR.HubConnectionBuilder()
      // Straight to a WebSocket, skipping negotiate. Negotiate is a CORS preflight plus a
      // POST before the socket opens, paid on the first connect and again on every
      // reconnect, and it only exists to pick a transport and a server instance. The hub
      // is a single instance and every supported browser has WebSockets, so it decides
      // nothing here. The cost is the SSE and long-polling fallback for networks that block
      // WebSockets: the client fails to connect there instead of degrading.
      .withUrl(environment.apiGameHubUrl, {
        transport: signalR.HttpTransportType.WebSockets,
        skipNegotiation: true
      })
      .configureLogging(environment.production ? signalR.LogLevel.Warning : signalR.LogLevel.Information)
      // Deliberately no withAutomaticReconnect(). Its retries sleep on a timer of its own that
      // nothing outside can wake, so a player returning to the tab would sit out what is left of
      // a multi-minute wait. Every retry goes through establishSession() instead.
      // No withStatefulReconnect() either: resuming fails wherever something in front of the hub
      // will not carry the resumed connection id, and onResync already refetches authoritative
      // state after every reconnect.
      .build();

    this.hubConnection = connection;
    this.registerGameFeedHandlers();
    this.methodCallbacks.forEach((callbacks, methodName) =>
      callbacks.forEach(callback => connection.on(methodName, callback))
    );

    connection.serverTimeoutInMilliseconds = 2 * 60 * 1000;
    connection.keepAliveIntervalInMilliseconds = 15 * 1000;

    connection.onclose(error => {
      if (connection !== this.hubConnection) {
        return;
      }

      if (error) {
        console.error('SignalR connection closed', error);
      }

      this.discardConnection();
      void this.start();
    });

    return connection;
  }

  /** Resolves once the session is usable: socket up and this browser registered with the hub. */
  private start(): Promise<void> {
    if (this.startPromise === null && this.isConnected) {
      return Promise.resolve();
    }

    // One attempt at a time, shared by everyone who needs the connection meanwhile.
    this.startPromise ??= this.establishSession().finally(() => {
      this.startPromise = null;
    });

    return this.startPromise;
  }

  /** The only reconnect loop: first connect, dropped socket and forced restart all end up here. */
  private async establishSession(): Promise<void> {
    while (!(await this.tryEstablishSession())) {
      const delay = this.getRetryDelay(this.failedAttempts);
      this.failedAttempts += 1;
      await this.delay(delay);
    }

    this.failedAttempts = 0;
  }

  private async tryEstablishSession(): Promise<boolean> {
    const connection = this.ensureConnection();
    const isPatient = this.failedAttempts > 0 && this.pageVisibilityService.isVisible;
    const timeout = isPatient ? CONNECTION_RETRY_TIMEOUT_MS : CONNECTION_ATTEMPT_TIMEOUT_MS;

    try {
      this.connectionStateSignal.set(signalR.HubConnectionState.Connecting);
      await this.withTimeout(connection.start(), timeout, 'SignalR connection attempt timed out');
      this.connectionStateSignal.set(signalR.HubConnectionState.Connected);
      await this.withTimeout(this.registerSession(connection), timeout, 'SignalR registration timed out');
      return true;
    } catch (error) {
      console.error('SignalR connection failed; retrying', error);

      if (connection === this.hubConnection) {
        this.discardConnection();
      }

      return false;
    }
  }

  /**
   * A connection serves one session and is never started again. SignalR clears the transport of a
   * connection only after it has reported the close, and with it the transport of a start() made in
   * between, which then hangs. Nor can it abort a connect that hangs: stop() waits for that connect.
   */
  private discardConnection(): void {
    const connection = this.hubConnection;
    this.hubConnection = null;
    this.isRegistered = false;
    this.connectionStateSignal.set(signalR.HubConnectionState.Disconnected);

    if (connection && connection.state !== signalR.HubConnectionState.Disconnected) {
      void connection.stop().catch((): void => undefined);
    }
  }

  /** Turns a live socket into a usable session, the same way for a first connect and a reconnect. */
  private async registerSession(connection: signalR.HubConnection): Promise<void> {
    const isReconnection = this.hasConnectedBefore;

    // Must happen before registering: the hub answers that call by replaying the whole
    // feed, and those pushes arrive ahead of the invocation's own completion.
    if (isReconnection) {
      this.notifyGameFeedReset();
    }

    // The hub replays the whole feed in answer to registering: history, not news.
    this.gameFeedReplayDepth++;
    try {
      await connection.invoke('RegisterConnection', this.getOrCreateUserId());
    } finally {
      this.gameFeedReplayDepth--;
    }

    // Given up on meanwhile: the answer came after the timeout.
    if (connection !== this.hubConnection) {
      return;
    }

    this.hasConnectedBefore = true;
    this.isRegistered = true;

    // Anything the hub pushed while the transport was down is gone, so subscribers have to
    // refetch. Only once registered, though: without the connection-to-user mapping every
    // refetch throws.
    if (isReconnection) {
      this.notifyResyncCallbacks();
    }
  }

  private onForeground(context: IForegroundContext): void {
    if (!context.wasRestoredFromBackForwardCache && context.hiddenDurationMs < FOREGROUND_RECOVERY_MIN_HIDDEN_MS) {
      return;
    }

    void this.recoverConnection(context.wasRestoredFromBackForwardCache);
  }

  /** Coalesces overlapping events into a single recovery attempt. */
  private async recoverConnection(isSocketClosed = false): Promise<void> {
    // Cancels any background backoff so a waiting reconnect fires now that someone is
    // actually watching, rather than at the end of a multi-minute ceiling.
    this.wakePendingRetries();

    if (this.recoveryPromise !== null) {
      return this.recoveryPromise;
    }

    this.recoveryPromise = this.runRecovery(isSocketClosed);

    try {
      await this.recoveryPromise;
    } catch (error) {
      console.error('SignalR recovery failed', error);
    } finally {
      this.recoveryPromise = null;
    }
  }

  private async runRecovery(isSocketClosed: boolean): Promise<void> {
    // Nothing to recover while a reconnect is already in flight, and closing the
    // connection here would abort the attempt wakePendingRetries() just triggered.
    // That reconnect ends in registerSession(), which resyncs subscribers.
    if (!this.isConnected) {
      return;
    }

    // A back/forward cache restore always arrives with a closed socket, so skip the
    // probe and go straight to a reconnect.
    const needsReconnect = isSocketClosed || !(await this.isConnectionAlive());

    if (needsReconnect) {
      // Ends in registerSession(), which notifies subscribers itself.
      await this.restart();
      return;
    }

    this.notifyResyncCallbacks();
  }

  /**
   * `connection.state` still reports Connected over a socket the OS tore down while
   * the page was frozen, and the client-side timeout that would notice is itself a
   * throttled background timer. Only a completed round trip proves the transport works.
   */
  private async isConnectionAlive(): Promise<boolean> {
    if (this.hubConnection?.state !== signalR.HubConnectionState.Connected) {
      return false;
    }

    try {
      // Ping exists purely for this and pushes nothing back. RegisterConnection would
      // also prove the round trip, but it replays the game state and the whole chat
      // history and tells the opponent this player just reconnected -- on every single
      // return to the foreground.
      const ping = this.ensureConnection().invoke('Ping');
      await this.withTimeout(ping, CONNECTION_PROBE_TIMEOUT_MS, 'SignalR liveness probe timed out');
      return true;
    } catch (error) {
      console.error('SignalR connection is not responding; reconnecting', error);
      return false;
    }
  }

  private async restart(): Promise<void> {
    this.discardConnection();
    await this.start();
  }

  /** The browser's identity towards the hub. Site data can be cleared while the page is open. */
  private getOrCreateUserId(): string {
    const storageKey = `${environment.localStoragePrefix}user-id`;
    const userId = localStorage.getItem(storageKey) || CommonHelper.getNewGuid();
    localStorage.setItem(storageKey, userId);

    return userId;
  }

  private registerGameFeedHandlers(): void {
    const connection = this.ensureConnection();

    connection.on('ChatMessage', (message: IChatMessage) => {
      this.handleGameFeedEvent({ methodName: 'ChatMessage', message });
    });

    connection.on('PlayerHasLeftGame', (message: IPlayerHasLeftGameMessage) => {
      this.handleGameFeedEvent({ methodName: 'PlayerHasLeftGame', message });
    });

    connection.on('PlayerWantsRematch', (message: IPlayerWantsRematchMessage) => {
      this.handleGameFeedEvent({ methodName: 'PlayerWantsRematch', message });
    });

    connection.on('PlayerHasSurrendered', (message: IPlayerHasSurrenderedMessage) => {
      this.handleGameFeedEvent({ methodName: 'PlayerHasSurrendered', message });
    });

    connection.on('PlayerOnlyConnectionStatusChanged', (message: IPlayerOnlyConnectionStatusChangedMessage) => {
      this.handleGameFeedEvent({ methodName: 'PlayerOnlyConnectionStatusChanged', message });
    });
  }

  private handleGameFeedEvent(event: GameFeedEvent): void {
    const wasHandled = this.notifyGameFeedCallbacks(event);

    if (!wasHandled) {
      this.bufferGameFeedEvent(event);
    }
  }

  private replayPendingGameFeedEvents(callback: GameFeedCallback): void {
    Array.from(this.pendingGameFeedEvents.entries()).forEach(([gameId, pendingEvents]) => {
      const unhandledEvents = pendingEvents.filter(event => !this.notifyGameFeedCallback(callback, event));

      if (unhandledEvents.length === 0) {
        this.pendingGameFeedEvents.delete(gameId);
        return;
      }

      this.pendingGameFeedEvents.set(gameId, unhandledEvents);
    });
  }

  private notifyGameFeedCallbacks(event: GameFeedEvent): boolean {
    let wasHandled = false;

    this.gameFeedCallbacks.forEach(callback => {
      wasHandled = this.notifyGameFeedCallback(callback, event) || wasHandled;
    });

    return wasHandled;
  }

  private notifyGameFeedCallback(callback: GameFeedCallback, event: GameFeedEvent): boolean {
    try {
      return callback(event);
    } catch (error) {
      console.error('SignalR game feed handler failed', error);
      return false;
    }
  }

  private notifyGameFeedReset(): void {
    // The replay repopulates this too, so anything held for a screen that has not
    // subscribed yet would otherwise be duplicated as well.
    this.pendingGameFeedEvents.clear();

    this.gameFeedResetCallbacks.forEach(callback => {
      try {
        callback();
      } catch (error) {
        console.error('SignalR game feed reset handler failed', error);
      }
    });
  }

  private notifyResyncCallbacks(): void {
    this.resyncCallbacks.forEach(callback => {
      try {
        callback();
      } catch (error) {
        console.error('SignalR resync handler failed', error);
      }
    });
  }

  private bufferGameFeedEvent(event: GameFeedEvent): void {
    if (
      !this.pendingGameFeedEvents.has(event.message.gameId) &&
      this.pendingGameFeedEvents.size >= GAME_FEED_GAME_BUFFER_LIMIT
    ) {
      const oldestGameId = this.pendingGameFeedEvents.keys().next().value;
      if (oldestGameId) {
        this.pendingGameFeedEvents.delete(oldestGameId);
      }
    }

    const pendingEvents = this.pendingGameFeedEvents.get(event.message.gameId) ?? [];
    pendingEvents.push(event);
    pendingEvents.splice(0, pendingEvents.length - GAME_FEED_BUFFER_SIZE);
    this.pendingGameFeedEvents.set(event.message.gameId, pendingEvents);
  }

  private getRetryDelay(attempt: number): number {
    const ceiling = this.pageVisibilityService.isVisible
      ? RECONNECT_MAX_DELAY_VISIBLE_MS
      : RECONNECT_MAX_DELAY_HIDDEN_MS;
    const exponentialDelay = Math.min(RECONNECT_BASE_DELAY_MS * 2 ** attempt, ceiling);

    // Equal jitter keeps the backoff curve while stopping every client of a restarted
    // server from retrying on the same tick.
    return exponentialDelay / 2 + Math.random() * (exponentialDelay / 2);
  }

  private wakePendingRetries(): void {
    // Also for an attempt under way: if that one fails, the next must not be minutes off.
    this.failedAttempts = 0;

    // Copied first because each wake-up removes itself from the set.
    Array.from(this.pendingRetryWakeUps).forEach(wakeUp => wakeUp());
  }

  private delay(milliseconds: number): Promise<void> {
    return new Promise(resolve => {
      const finish = (): void => {
        window.clearTimeout(timeoutId);
        this.pendingRetryWakeUps.delete(finish);
        resolve();
      };

      const timeoutId = window.setTimeout(finish, milliseconds);
      this.pendingRetryWakeUps.add(finish);
    });
  }

  private withTimeout<T>(promise: Promise<T>, milliseconds: number, message: string): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const timeoutId = window.setTimeout(() => reject(new Error(message)), milliseconds);

      void promise.then(resolve, reject).finally(() => window.clearTimeout(timeoutId));
    });
  }
}
