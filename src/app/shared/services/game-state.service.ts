import { DestroyRef, Injectable, inject } from '@angular/core';

import { type IGameListItem } from '../interfaces/game-list-item.interface';
import { type IGameListMessage } from '../interfaces/game-list-message.interface';
import { type IGameStartMessage } from '../interfaces/game-start-message.interface';
import { type IGameStatusMessage } from '../interfaces/game-status-message.interface';
import { type IGameStatus } from '../interfaces/game-status.interface';
import { type IPlayerHasInProgressGameMessage } from '../interfaces/player-has-in-progress-game-message';
import { SignalrService } from './signalr-service';

type GameListCallback = (gameList: IGameListItem[]) => void;
type GameStatusCallback = (gameStatus: IGameStatus) => void;

/**
 * What the hub last said about the lobby and the game in progress, kept for screens that open later.
 *
 * The hub pushes both without being asked, often before the screen that shows them exists: a game's
 * first status goes out the moment somebody joins, with the lobby still on screen, and the answer to
 * registering can arrive while the first screen is loading. A screen that only starts listening once it
 * opens has missed that push and has to ask again, behind a loader. This service listens from the start
 * and hands each new subscriber the latest at once.
 */
@Injectable({
  providedIn: 'root'
})
export class GameStateService {
  private readonly signalrService = inject(SignalrService);
  private readonly gameListCallbacks = new Set<GameListCallback>();
  private readonly gameStatusCallbacks = new Set<GameStatusCallback>();

  private gameList: IGameListItem[] | null = null;
  // Never a finished game: whoever opens the play screen next would land in one they are done with.
  private gameInProgress: IGameStatus | null = null;

  constructor() {
    const unsubscribeCallbacks = [
      this.signalrService.subscribeToMethod<IGameListMessage>('GameList', ({ gameList }) => {
        this.gameList = gameList;
        this.gameListCallbacks.forEach(callback => callback(gameList));
      }),
      this.signalrService.subscribeToMethod<IGameStatusMessage>('GameStatus', ({ gameStatus }) => {
        // The hub leaves players out of the lobby's news, so by the end of the game this list would be old.
        this.gameList = null;
        this.gameInProgress = gameStatus.players.some(player => player.isWinner) ? null : gameStatus;
        this.gameStatusCallbacks.forEach(callback => callback(gameStatus));
      }),
      // Sent ahead of a new game's first status, so the previous game cannot flash up in between.
      this.signalrService.subscribeToMethod<IGameStartMessage>('GameStart', () => {
        this.gameInProgress = null;
      }),
      this.signalrService.subscribeToMethod<IPlayerHasInProgressGameMessage>(
        'HasInProgressGame',
        ({ hasInProgressGame }) => {
          if (!hasInProgressGame) {
            this.gameInProgress = null;
          }
        }
      ),
      // Whatever changed while the connection was down was never pushed. The hub now says it all again.
      this.signalrService.onGameFeedReset(() => {
        this.gameList = null;
        this.gameInProgress = null;
      })
    ];

    inject(DestroyRef).onDestroy(() => unsubscribeCallbacks.forEach(unsubscribe => unsubscribe()));
  }

  /** Runs `callback` with the open games: at once if the hub has pushed them already, then on every change. */
  subscribeToGameList(callback: GameListCallback): () => void {
    this.gameListCallbacks.add(callback);

    if (this.gameList) {
      callback(this.gameList);
    }

    return () => this.gameListCallbacks.delete(callback);
  }

  /** Runs `callback` with the game in progress, at once if there is one, then on every status the hub pushes. */
  subscribeToGameStatus(callback: GameStatusCallback): () => void {
    this.gameStatusCallbacks.add(callback);

    if (this.gameInProgress) {
      callback(this.gameInProgress);
    }

    return () => this.gameStatusCallbacks.delete(callback);
  }
}
