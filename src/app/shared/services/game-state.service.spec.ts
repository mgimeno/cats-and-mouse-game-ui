import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { TeamEnum } from '../enums/team.enum';
import { type IGameListItem } from '../interfaces/game-list-item.interface';
import { type IGameStatus } from '../interfaces/game-status.interface';
import { type IPlayer } from '../interfaces/player.interface';
import { GameStateService } from './game-state.service';
import { SignalrService } from './signalr-service';

describe('GameStateService', () => {
  let service: GameStateService;
  let push: (methodName: string, message?: unknown) => void;
  let reconnect: () => void;

  beforeEach(() => {
    const subscriptions = new Map<string, (message: unknown) => void>();
    push = (methodName, message): void => subscriptions.get(methodName)?.(message);

    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        {
          provide: SignalrService,
          useValue: {
            subscribeToMethod: (methodName: string, callback: (message: unknown) => void): (() => boolean) => {
              subscriptions.set(methodName, callback);
              return () => subscriptions.delete(methodName);
            },
            onGameFeedReset: (callback: () => void): (() => void) => {
              reconnect = callback;
              return () => undefined;
            }
          }
        }
      ]
    });

    service = TestBed.inject(GameStateService);
  });

  it('hands a screen what the hub pushed before it opened, and every change after that', () => {
    const onGameList = vi.fn();
    push('GameList', { gameList: [game('a')] });

    service.subscribeToGameList(onGameList);
    expect(onGameList).toHaveBeenCalledExactlyOnceWith([game('a')]);

    push('GameList', { gameList: [] });
    expect(onGameList).toHaveBeenLastCalledWith([]);
  });

  it('hands the play screen the game that started while the lobby was still on screen', () => {
    const onGameStatus = vi.fn();
    push('GameStart');
    push('GameStatus', { gameStatus: gameStatus('a') });

    service.subscribeToGameStatus(onGameStatus);

    expect(onGameStatus).toHaveBeenCalledExactlyOnceWith(gameStatus('a'));
  });

  it('waits for the first push when there has been none', () => {
    const onGameList = vi.fn();
    const onGameStatus = vi.fn();

    service.subscribeToGameList(onGameList);
    service.subscribeToGameStatus(onGameStatus);

    expect(onGameList).not.toHaveBeenCalled();
    expect(onGameStatus).not.toHaveBeenCalled();
  });

  it('stops calling a screen that has closed', () => {
    const onGameStatus = vi.fn();
    const unsubscribe = service.subscribeToGameStatus(onGameStatus);

    unsubscribe();
    push('GameStatus', { gameStatus: gameStatus('a') });

    expect(onGameStatus).not.toHaveBeenCalled();
  });

  it('passes on the end of a game, but never keeps a finished one for the next screen', () => {
    const onScreen = vi.fn();
    const openedLater = vi.fn();
    service.subscribeToGameStatus(onScreen);

    push('GameStatus', { gameStatus: gameStatus('a', true) });
    service.subscribeToGameStatus(openedLater);

    expect(onScreen).toHaveBeenCalledOnce();
    expect(openedLater).not.toHaveBeenCalled();
  });

  it.each([
    ['a new game starts', (): void => push('GameStart')],
    ['the hub knows of no game in progress', (): void => push('HasInProgressGame', { hasInProgressGame: false })],
    ['the connection had to be made again', (): void => reconnect()]
  ])('forgets the last game when %s', (_, happen) => {
    const onGameStatus = vi.fn();
    push('GameStatus', { gameStatus: gameStatus('a') });

    happen();
    service.subscribeToGameStatus(onGameStatus);

    expect(onGameStatus).not.toHaveBeenCalled();
  });

  it.each([
    [
      'a game starts, since players in one get no lobby news',
      (): void => push('GameStatus', { gameStatus: gameStatus('a') })
    ],
    ['the connection had to be made again', (): void => reconnect()]
  ])('forgets the open games when %s', (_, happen) => {
    const onGameList = vi.fn();
    push('GameList', { gameList: [game('a')] });

    happen();
    service.subscribeToGameList(onGameList);

    expect(onGameList).not.toHaveBeenCalled();
  });
});

function game(gameId: string): IGameListItem {
  return { gameId, userId: '', userName: 'Marta', teamId: TeamEnum.Cats, isPasswordProtected: false };
}

function gameStatus(gameId: string, isOver = false): IGameStatus {
  const player: Omit<IPlayer, 'name' | 'teamId'> = {
    isTheirTurn: false,
    isWinner: false,
    figures: [],
    hasUserLeftTheGame: false
  };

  return {
    gameId,
    myPlayerIndex: 0,
    players: [
      { ...player, name: 'Marta', teamId: TeamEnum.Cats, isWinner: isOver },
      { ...player, name: 'Alex', teamId: TeamEnum.Mouse }
    ]
  };
}
