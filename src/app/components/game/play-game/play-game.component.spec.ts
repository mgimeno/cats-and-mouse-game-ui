import { LiveAnnouncer } from '@angular/cdk/a11y';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { MatBottomSheet } from '@angular/material/bottom-sheet';
import { MatDialog } from '@angular/material/dialog';
import { Router } from '@angular/router';
import { of } from 'rxjs';

import { FigureTypeEnum } from 'src/app/shared/enums/figure-type.enum';
import { MessageToClientTypeEnum } from 'src/app/shared/enums/message-to-client-type.enum';
import { TeamEnum } from 'src/app/shared/enums/team.enum';
import { type IGameStatus } from 'src/app/shared/interfaces/game-status.interface';
import { type IGameStatusMessage } from 'src/app/shared/interfaces/game-status-message.interface';
import { NotificationService } from 'src/app/shared/services/notification.service';
import { SignalrService } from 'src/app/shared/services/signalr-service';
import { TurnAlertService } from 'src/app/shared/services/turn-alert.service';
import { WakeLockService } from 'src/app/shared/services/wake-lock.service';
import { PlayGameComponent } from './play-game.component';

describe('PlayGameComponent', () => {
  let fixture: ComponentFixture<PlayGameComponent>;
  let component: PlayGameComponent;
  let signalrService: {
    isConnected: boolean;
    whenConnected: ReturnType<typeof vi.fn>;
    sendMessage: ReturnType<typeof vi.fn>;
    subscribeToMethod: ReturnType<typeof vi.fn>;
    onResync: ReturnType<typeof vi.fn>;
    onGameFeedReset: ReturnType<typeof vi.fn>;
  };
  let subscriptions: Map<string, (message: unknown) => void>;
  let resync: () => void;
  let turnAlertService: { alert: ReturnType<typeof vi.fn>; clear: ReturnType<typeof vi.fn> };
  let wakeLockService: { setEnabled: ReturnType<typeof vi.fn> };
  let router: { navigate: ReturnType<typeof vi.fn> };
  let notificationService: { showCommonError: ReturnType<typeof vi.fn>; showError: ReturnType<typeof vi.fn> };
  let liveAnnouncer: { announce: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    liveAnnouncer = { announce: vi.fn().mockResolvedValue(undefined) };
    subscriptions = new Map();
    turnAlertService = { alert: vi.fn(), clear: vi.fn() };
    wakeLockService = { setEnabled: vi.fn() };

    signalrService = {
      isConnected: true,
      whenConnected: vi.fn().mockResolvedValue(undefined),
      sendMessage: vi.fn().mockResolvedValue(undefined),
      subscribeToMethod: vi.fn((methodName: string, callback: (message: unknown) => void) => {
        const earlier = subscriptions.get(methodName);
        subscriptions.set(methodName, message => {
          earlier?.(message);
          callback(message);
        });
        return vi.fn();
      }),
      onResync: vi.fn((callback: () => void) => {
        resync = callback;
        return vi.fn();
      }),
      onGameFeedReset: vi.fn(() => vi.fn())
    };
    router = { navigate: vi.fn().mockResolvedValue(true) };
    notificationService = { showCommonError: vi.fn(), showError: vi.fn() };

    await TestBed.configureTestingModule({
      imports: [PlayGameComponent],
      providers: [
        provideZonelessChangeDetection(),
        { provide: SignalrService, useValue: signalrService },
        { provide: Router, useValue: router },
        { provide: NotificationService, useValue: notificationService },
        { provide: TurnAlertService, useValue: turnAlertService },
        { provide: WakeLockService, useValue: wakeLockService },
        { provide: LiveAnnouncer, useValue: liveAnnouncer },
        { provide: MatDialog, useValue: { open: vi.fn() } },
        { provide: MatBottomSheet, useValue: { open: vi.fn(() => ({ afterDismissed: () => of(false) })) } }
      ]
    })
      .overrideComponent(PlayGameComponent, {
        set: { template: '', imports: [] }
      })
      .compileComponents();

    fixture = TestBed.createComponent(PlayGameComponent);
    component = fixture.componentInstance;
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('loads game status, updates the board, and auto-selects the only movable own piece', () => {
    component.ngOnInit();

    emitGameStatus(gameStatusWithOneMovableCat());

    expect(component.gameStatus()?.gameId).toBe('game-1');
    expect(component.turnInfoState()).toBe('MyTurn');
    expect(component.gameInfo()).toEqual({
      header: 'Your turn!',
      subHeader: 'select a cat and then move it',
      colourClass: 'green'
    });
    expect(component.chessBoard()[2][1].figure?.id).toBe(1);
    expect(component.chessBoard()[2][1].isFigureSelected).toBe(true);
    expect(component.chessBoard()[3][0].canBeNewPositionForSelectedFigure).toBe(true);
    expect(component.chessBoard()[3][2].canBeNewPositionForSelectedFigure).toBe(true);
    expect(turnAlertService.alert).toHaveBeenCalledWith('Your turn!');
    expect(wakeLockService.setEnabled).toHaveBeenLastCalledWith(true);
  });

  it('clears the turn alert while waiting on the opponent', () => {
    component.ngOnInit();

    emitGameStatus({
      ...gameStatusWithOneMovableCat(),
      players: [
        { ...gameStatusWithOneMovableCat().players[0], isTheirTurn: false },
        { ...gameStatusWithOneMovableCat().players[1], isTheirTurn: true }
      ]
    });

    expect(turnAlertService.clear).toHaveBeenCalled();
    expect(turnAlertService.alert).not.toHaveBeenCalled();
  });

  it('alerts with the result and stops holding the screen awake once the game is over', () => {
    component.ngOnInit();

    emitGameStatus({
      ...gameStatusWithOneMovableCat(),
      players: [
        { ...gameStatusWithOneMovableCat().players[0], isWinner: true, isTheirTurn: false },
        { ...gameStatusWithOneMovableCat().players[1], isTheirTurn: false }
      ]
    });

    expect(turnAlertService.alert).toHaveBeenCalledWith('You win!');
    expect(wakeLockService.setEnabled).toHaveBeenLastCalledWith(false);
  });

  it('refetches the game on resync, because a dead transport leaves the board stale', () => {
    component.ngOnInit();
    signalrService.sendMessage.mockClear();

    resync();

    expect(signalrService.sendMessage).toHaveBeenCalledWith('SendInProgressGameStatusToCaller');
  });

  it('goes home when the game on the board is gone, but stays on a finished game', () => {
    component.ngOnInit();
    emitGameStatus({
      ...gameStatusWithOneMovableCat(),
      players: [
        { ...gameStatusWithOneMovableCat().players[0], isWinner: true, isTheirTurn: false },
        { ...gameStatusWithOneMovableCat().players[1], isTheirTurn: false }
      ]
    });
    subscriptions.get('HasInProgressGame')?.({ hasInProgressGame: false });
    expect(router.navigate).not.toHaveBeenCalled();

    emitGameStatus(gameStatusWithOneMovableCat());
    subscriptions.get('HasInProgressGame')?.({ hasInProgressGame: false });
    expect(router.navigate).toHaveBeenCalledWith(['/']);
    expect(notificationService.showError).toHaveBeenCalledWith('Game does not exist');
  });

  it('drops the turn alert and the wake lock when leaving the game', () => {
    component.ngOnInit();

    component.ngOnDestroy();

    expect(turnAlertService.clear).toHaveBeenCalled();
    expect(wakeLockService.setEnabled).toHaveBeenLastCalledWith(false);
  });

  it('subscribes to game status before requesting the current game', async () => {
    fixture.detectChanges();
    await settle();

    expect(signalrService.subscribeToMethod).toHaveBeenCalledWith('GameStatus', expect.any(Function));
    expect(signalrService.subscribeToMethod.mock.invocationCallOrder[0]).toBeLessThan(
      signalrService.sendMessage.mock.invocationCallOrder[0]
    );
  });

  it('opens on the game the hub pushed while the lobby was still on screen, without asking for it again', async () => {
    emitGameStatus(gameStatusWithOneMovableCat());

    fixture.detectChanges();

    expect(component.gameStatus()?.gameId).toBe('game-1');
    await settle();
    expect(signalrService.sendMessage).not.toHaveBeenCalled();
  });

  it('gives the hub the chance to push the game by itself before asking for it', async () => {
    let connect: () => void = () => undefined;
    signalrService.whenConnected.mockReturnValue(new Promise<void>(resolve => (connect = resolve)));

    fixture.detectChanges();
    await settle();
    expect(signalrService.sendMessage).not.toHaveBeenCalled();

    connect();
    await settle();
    expect(signalrService.sendMessage).toHaveBeenCalledExactlyOnceWith('SendInProgressGameStatusToCaller');
  });

  it('selects among multiple movable figures and sends the selected move', () => {
    component.ngOnInit();
    emitGameStatus(gameStatusWithTwoMovableCats());

    component.onChessBoxClicked(2, 1);
    expect(component.chessBoard()[2][1].isFigureSelected).toBe(true);

    component.onChessBoxClicked(3, 0);

    expect(signalrService.sendMessage).toHaveBeenCalledWith('Move', {
      figureId: 1,
      rowIndex: 3,
      columnIndex: 0
    });
  });

  describe('a move the hub has not answered yet', () => {
    let rejectMove: (reason: Error) => void;

    beforeEach(() => {
      signalrService.sendMessage.mockReturnValue(new Promise((_, reject) => (rejectMove = reject)));
      fixture.detectChanges();
      emitGameStatus(gameStatusWithTwoMovableCats());
      component.onChessBoxClicked(2, 1);
      component.onChessBoxClicked(3, 0);
    });

    it('is on the board at once, with nothing left to press', () => {
      expect(component.chessBoard()[2][1].figure).toBeNull();
      expect(component.chessBoard()[3][0].figure?.id).toBe(1);
      expect(
        component
          .boardSquares()
          .flat()
          .some(square => square.isActionable)
      ).toBe(false);
      // Whose turn it is stays for the hub to say: this move may have won the game.
      expect(component.gameInfo().header).toBe('Your turn!');
    });

    it('is not sent again by a second tap on the square', () => {
      component.onChessBoxClicked(3, 0);

      expect(sentMoves()).toBe(1);
    });

    it('is confirmed by the status that has it, and the next turn can be played before the answer comes', () => {
      const afterBothMoved = gameStatusWithTwoMovableCats();
      afterBothMoved.players[0].figures[0].position = { rowIndex: 3, columnIndex: 0 };
      afterBothMoved.players[0].figures[0].canMoveToPositions = [{ rowIndex: 4, columnIndex: 1 }];
      emitGameStatus(afterBothMoved);

      component.onChessBoxClicked(3, 0);
      component.onChessBoxClicked(4, 1);

      expect(sentMoves()).toBe(2);
    });

    it('stays on the board when a status arrives that the hub sent before it', () => {
      emitGameStatus(gameStatusWithTwoMovableCats());

      expect(component.chessBoard()[2][1].figure).toBeNull();
      expect(component.chessBoard()[3][0].figure?.id).toBe(1);
    });

    it('is taken back, with an error, when the hub refuses it', async () => {
      rejectMove(new Error('This figure cannot be moved to that position'));
      await settle();

      expect(component.chessBoard()[2][1].figure?.id).toBe(1);
      expect(component.chessBoard()[3][0].figure).toBeNull();
      expect(component.boardSquares()[2][1].isActionable).toBe(true);
      expect(notificationService.showCommonError).toHaveBeenCalledOnce();
    });

    it('waits for the next status when the socket drops with the answer, since the move may have been made', async () => {
      signalrService.isConnected = false;
      rejectMove(new Error('Invocation canceled'));
      await settle();

      expect(component.chessBoard()[3][0].figure?.id).toBe(1);
      expect(notificationService.showCommonError).not.toHaveBeenCalled();

      emitGameStatus(gameStatusWithTwoMovableCats());

      expect(component.chessBoard()[2][1].figure?.id).toBe(1);
      expect(component.chessBoard()[3][0].figure).toBeNull();
      expect(component.boardSquares()[2][1].isActionable).toBe(true);
    });

    function sentMoves(): number {
      return signalrService.sendMessage.mock.calls.filter(([method]) => method === 'Move').length;
    }
  });

  it('does not select or move when it is not this player turn', () => {
    component.ngOnInit();
    emitGameStatus({
      ...gameStatusWithTwoMovableCats(),
      players: [
        { ...gameStatusWithTwoMovableCats().players[0], isTheirTurn: false },
        { ...gameStatusWithTwoMovableCats().players[1], isTheirTurn: true }
      ]
    });

    component.onChessBoxClicked(2, 1);
    component.onChessBoxClicked(3, 0);

    expect(component.chessBoxCurrentlySelected()).toBeNull();
    expect(signalrService.sendMessage).not.toHaveBeenCalledWith('Move', expect.anything());
  });

  it('shows rematch only after game over and resets a sent rematch when a new game starts', () => {
    component.ngOnInit();
    emitGameStatus({
      ...gameStatusWithOneMovableCat(),
      players: [
        { ...gameStatusWithOneMovableCat().players[0], isWinner: true, isTheirTurn: false },
        { ...gameStatusWithOneMovableCat().players[1], isTheirTurn: false }
      ]
    });

    component.sendRematchRequest();
    component.sendRematchRequest();

    expect(component.isRematchButtonVisible()).toBe(true);
    expect(component.isRematchButtonEnabled()).toBe(false);
    expect(signalrService.sendMessage).toHaveBeenCalledExactlyOnceWith('PlayerWantsToRematch', { gameId: 'game-1' });

    emitGameStatus(gameStatusWithOneMovableCat());

    expect(component.hasSentRematchRequest()).toBe(false);
  });

  it('lets the player ask for a rematch again after a refusal', async () => {
    component.ngOnInit();
    emitGameStatus({
      ...gameStatusWithOneMovableCat(),
      players: [
        { ...gameStatusWithOneMovableCat().players[0], isWinner: true, isTheirTurn: false },
        { ...gameStatusWithOneMovableCat().players[1], isTheirTurn: false }
      ]
    });
    signalrService.sendMessage.mockRejectedValueOnce(new Error('Opponent is playing another game'));

    component.sendRematchRequest();
    expect(component.isRematchButtonEnabled()).toBe(false);
    await Promise.resolve();
    await Promise.resolve();

    expect(notificationService.showCommonError).toHaveBeenCalledOnce();
    expect(component.isRematchButtonEnabled()).toBe(true);
  });

  it('routes home and shows an error when loading the in-progress game fails', async () => {
    signalrService.sendMessage.mockRejectedValueOnce(new Error('missing'));

    fixture.detectChanges();
    await settle();

    expect(notificationService.showCommonError).toHaveBeenCalledOnce();
    expect(router.navigate).toHaveBeenCalledWith(['/']);
  });

  it('stays in the game when the socket drops while asking for it, since the reconnection asks again', async () => {
    signalrService.sendMessage.mockRejectedValueOnce(new Error('Invocation canceled'));
    signalrService.isConnected = false;

    fixture.detectChanges();
    await settle();

    expect(notificationService.showCommonError).not.toHaveBeenCalled();
    expect(router.navigate).not.toHaveBeenCalled();
  });

  describe('accessibility', () => {
    it('names every square with its coordinate, its content and what it can do', () => {
      component.ngOnInit();
      emitGameStatus(gameStatusWithOneMovableCat());

      const squares = component.boardSquares();

      expect(squares[0][0].label).toBe('a8, empty');
      expect(squares[2][1].label).toBe('b6, cat, selected');
      expect(squares[2][3].label).toBe('d6, cat');
      expect(squares[3][0].label).toBe('a5, empty, possible move');
      expect(squares[5][4].label).toBe('e3, mouse');
      // The only piece that can move is already selected, so pressing it again does nothing.
      expect(squares[2][1].isActionable).toBe(false);
      expect(squares[3][0].isActionable).toBe(true);
      expect(squares[0][0].isActionable).toBe(false);
    });

    it('marks movable pieces and nothing else as actionable when there is a choice to make', () => {
      component.ngOnInit();
      emitGameStatus(gameStatusWithTwoMovableCats());

      const squares = component.boardSquares();

      expect(squares[2][1].label).toBe('b6, cat, can move');
      expect(squares[2][1].isActionable).toBe(true);
      expect(squares[2][3].isActionable).toBe(true);
      expect(squares[5][4].isActionable).toBe(false);
    });

    it('makes nothing actionable while the opponent is thinking', () => {
      component.ngOnInit();
      emitGameStatus(opponentTurn(gameStatusWithTwoMovableCats()));

      expect(
        component
          .boardSquares()
          .flat()
          .some(square => square.isActionable)
      ).toBe(false);
    });

    it('announces whose turn it is when the game loads', () => {
      component.ngOnInit();
      emitGameStatus(gameStatusWithOneMovableCat());

      expect(liveAnnouncer.announce).toHaveBeenCalledWith('Your turn! select a cat and then move it', 'polite');
    });

    it('announces the opponent move followed by the new turn', () => {
      component.ngOnInit();
      emitGameStatus(opponentTurn(gameStatusWithOneMovableCat()));
      liveAnnouncer.announce.mockClear();

      const afterMouseMove = gameStatusWithOneMovableCat();
      afterMouseMove.players[1].figures[0].position = { rowIndex: 4, columnIndex: 3 };
      emitGameStatus(afterMouseMove);

      expect(liveAnnouncer.announce).toHaveBeenCalledOnce();
      expect(liveAnnouncer.announce).toHaveBeenCalledWith(
        'The mouse moved from e3 to d4. Your turn! select a cat and then move it',
        'polite'
      );
    });

    it('stays silent when a resync brings nothing new', () => {
      component.ngOnInit();
      emitGameStatus(gameStatusWithOneMovableCat());
      liveAnnouncer.announce.mockClear();

      emitGameStatus(gameStatusWithOneMovableCat());

      expect(liveAnnouncer.announce).not.toHaveBeenCalled();
    });

    it('announces the end of the game assertively', () => {
      component.ngOnInit();
      emitGameStatus(gameStatusWithOneMovableCat());

      emitGameStatus({
        ...gameStatusWithOneMovableCat(),
        players: [
          { ...gameStatusWithOneMovableCat().players[0], isWinner: true, isTheirTurn: false },
          { ...gameStatusWithOneMovableCat().players[1], isTheirTurn: false }
        ]
      });

      expect(liveAnnouncer.announce).toHaveBeenLastCalledWith('You win!', 'assertive');
    });

    it('announces the possible moves of a selected piece and lets Escape cancel the selection', () => {
      component.ngOnInit();
      emitGameStatus(gameStatusWithTwoMovableCats());

      component.onChessBoxClicked(2, 1);

      expect(liveAnnouncer.announce).toHaveBeenLastCalledWith('Selected. Possible moves: a5, c5', 'polite');

      component.cancelSelection();

      expect(component.chessBoxCurrentlySelected()).toBeNull();
      expect(component.chessBoard()[2][1].isFigureSelected).toBe(false);
      expect(liveAnnouncer.announce).toHaveBeenLastCalledWith('Selection cancelled', 'polite');
    });

    it('keeps the only movable piece selected on Escape', () => {
      fixture.detectChanges();
      emitGameStatus(gameStatusWithOneMovableCat());

      component.cancelSelection();

      expect(component.chessBoard()[2][1].isFigureSelected).toBe(true);
    });
  });

  function settle(): Promise<void> {
    return new Promise(resolve => setTimeout(resolve));
  }

  function emitGameStatus(gameStatus: IGameStatus): void {
    const callback = subscriptions.get('GameStatus');

    expect(callback).toBeDefined();
    callback?.({ typeId: MessageToClientTypeEnum.GameStatus, gameStatus } satisfies IGameStatusMessage);
  }
});

function gameStatusWithOneMovableCat(): IGameStatus {
  return {
    gameId: 'game-1',
    myPlayerIndex: 0,
    players: [
      {
        name: 'Marta',
        teamId: TeamEnum.Cats,
        isTheirTurn: true,
        isWinner: false,
        hasUserLeftTheGame: false,
        figures: [
          {
            id: 1,
            typeId: FigureTypeEnum.Cat,
            position: { rowIndex: 2, columnIndex: 1 },
            canMoveToPositions: [
              { rowIndex: 3, columnIndex: 0 },
              { rowIndex: 3, columnIndex: 2 }
            ]
          },
          {
            id: 2,
            typeId: FigureTypeEnum.Cat,
            position: { rowIndex: 2, columnIndex: 3 },
            canMoveToPositions: []
          }
        ]
      },
      {
        name: 'Alex',
        teamId: TeamEnum.Mouse,
        isTheirTurn: false,
        isWinner: false,
        hasUserLeftTheGame: false,
        figures: [
          {
            id: 9,
            typeId: FigureTypeEnum.Mouse,
            position: { rowIndex: 5, columnIndex: 4 },
            canMoveToPositions: [{ rowIndex: 4, columnIndex: 3 }]
          }
        ]
      }
    ]
  };
}

function opponentTurn(gameStatus: IGameStatus): IGameStatus {
  return {
    ...gameStatus,
    players: [
      { ...gameStatus.players[0], isTheirTurn: false },
      { ...gameStatus.players[1], isTheirTurn: true }
    ]
  };
}

function gameStatusWithTwoMovableCats(): IGameStatus {
  const gameStatus = gameStatusWithOneMovableCat();

  return {
    ...gameStatus,
    players: [
      {
        ...gameStatus.players[0],
        figures: [
          gameStatus.players[0].figures[0],
          {
            ...gameStatus.players[0].figures[1],
            canMoveToPositions: [{ rowIndex: 3, columnIndex: 4 }]
          }
        ]
      },
      gameStatus.players[1]
    ]
  };
}
