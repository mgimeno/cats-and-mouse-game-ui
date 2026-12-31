import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { MatBottomSheet } from '@angular/material/bottom-sheet';
import { MatDialog } from '@angular/material/dialog';
import { ActivatedRoute, Router } from '@angular/router';
import { of } from 'rxjs';

import { MessageToClientTypeEnum } from 'src/app/shared/enums/message-to-client-type.enum';
import { TeamEnum } from 'src/app/shared/enums/team.enum';
import { type IGameListItem } from 'src/app/shared/interfaces/game-list-item.interface';
import { type IGameListMessage } from 'src/app/shared/interfaces/game-list-message.interface';
import { NotificationService } from 'src/app/shared/services/notification.service';
import { SignalrService } from 'src/app/shared/services/signalr-service';
import { environment } from 'src/environments/environment';
import { HomeComponent } from './home.component';

describe('HomeComponent', () => {
  let fixture: ComponentFixture<HomeComponent>;
  let component: HomeComponent;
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
  let dialog: { open: ReturnType<typeof vi.fn> };
  let bottomSheet: { open: ReturnType<typeof vi.fn> };
  let router: { navigate: ReturnType<typeof vi.fn> };
  let notificationService: { showCommonError: ReturnType<typeof vi.fn>; showError: ReturnType<typeof vi.fn> };
  let queryParamGet: ReturnType<typeof vi.fn>;
  let dialogRefs: { close: ReturnType<typeof vi.fn> }[];

  beforeEach(async () => {
    localStorage.clear();
    subscriptions = new Map();
    dialogRefs = [];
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
    dialog = {
      open: vi.fn(() => {
        const ref = { close: vi.fn() };
        dialogRefs.push(ref);
        return ref;
      })
    };
    bottomSheet = { open: vi.fn(() => ({ afterDismissed: () => of(undefined) })) };
    router = { navigate: vi.fn().mockResolvedValue(true) };
    notificationService = { showCommonError: vi.fn(), showError: vi.fn() };
    queryParamGet = vi.fn(() => null);

    await TestBed.configureTestingModule({
      imports: [HomeComponent],
      providers: [
        provideZonelessChangeDetection(),
        { provide: SignalrService, useValue: signalrService },
        { provide: NotificationService, useValue: notificationService },
        { provide: Router, useValue: router },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParamMap: {
                get: queryParamGet
              }
            }
          }
        },
        { provide: MatDialog, useValue: dialog },
        { provide: MatBottomSheet, useValue: bottomSheet }
      ]
    })
      .overrideComponent(HomeComponent, {
        set: { template: '', imports: [] }
      })
      .compileComponents();

    fixture = TestBed.createComponent(HomeComponent);
    component = fixture.componentInstance;
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    localStorage.clear();
  });

  it('requests lobby state and filters out this user own game', async () => {
    localStorage.setItem(`${environment.localStoragePrefix}user-id`, 'user-1');
    fixture.detectChanges();

    emit('GameList', {
      typeId: MessageToClientTypeEnum.GameList,
      gameList: [game({ gameId: 'own', userId: 'user-1' }), game({ gameId: 'other', userId: 'user-2' })]
    } satisfies IGameListMessage);

    expect(signalrService.sendMessage).toHaveBeenCalledWith('SendWhetherHasInProgressGameToCaller');
    expect(signalrService.sendMessage).toHaveBeenCalledWith('SendGamesAwaitingForSecondPlayerToCallerAsync');
    expect(component.games()).toEqual([game({ gameId: 'other', userId: 'user-2' })]);
    await vi.waitFor(() => expect(dialog.open).toHaveBeenCalledOnce());
  });

  it('leaves the lobby state to the hub, which pushes it on its own while the connection registers', () => {
    signalrService.isConnected = false;

    component.ngOnInit();

    expect(signalrService.sendMessage).not.toHaveBeenCalled();
  });

  it('shows the games the hub pushed before the lobby opened', () => {
    emit('GameList', { typeId: MessageToClientTypeEnum.GameList, gameList: [game({ userId: 'user-2' })] });

    component.ngOnInit();

    expect(component.games()).toEqual([game({ userId: 'user-2' })]);
  });

  it('subscribes to lobby messages before requesting lobby state', () => {
    component.ngOnInit();

    expect(signalrService.subscribeToMethod).toHaveBeenCalledWith('GameList', expect.any(Function));
    expect(signalrService.subscribeToMethod.mock.invocationCallOrder[0]).toBeLessThan(
      signalrService.sendMessage.mock.invocationCallOrder[0]
    );
  });

  it('opens join dialog from the URL only when the game exists', async () => {
    queryParamGet.mockReturnValue('game-2');
    fixture.detectChanges();

    emit('GameList', {
      typeId: MessageToClientTypeEnum.GameList,
      gameList: [game({ gameId: 'game-2', userId: 'user-2' })]
    } satisfies IGameListMessage);

    expect(router.navigate).toHaveBeenCalledWith([], expect.anything());
    await vi.waitFor(() => expect(dialog.open).toHaveBeenCalledOnce());
    expect(notificationService.showError).not.toHaveBeenCalled();
  });

  describe('a shared link to a game that is not on the list', () => {
    beforeEach(() => {
      queryParamGet.mockReturnValue('game-2');
    });

    it('opens the join dialog when the game waits for its creator to come back', async () => {
      const sharedGame = game({ gameId: 'game-2', userId: '' });
      await openLink(sharedGame);

      expect(signalrService.sendMessage).toHaveBeenCalledWith('GetWaitingGame', { gameId: 'game-2' });
      expect(dialog.open).toHaveBeenCalledExactlyOnceWith(
        expect.anything(),
        expect.objectContaining({ data: sharedGame })
      );
    });

    it('opens one dialog when two lists arrive before the link has left the address bar', async () => {
      await openLink(game({ gameId: 'game-2', userId: '' }));
      emit('GameList', { typeId: MessageToClientTypeEnum.GameList, gameList: [] } satisfies IGameListMessage);
      await Promise.resolve();

      expect(dialog.open).toHaveBeenCalledOnce();
    });

    it('says that the game does not exist when the hub does not know it', async () => {
      await openLink(null);

      expect(dialog.open).not.toHaveBeenCalled();
      expect(notificationService.showError).toHaveBeenCalledWith('Game does not exist');
    });

    it('does not offer players to join their own game', async () => {
      await openLink(game({ gameId: 'game-2', userId: 'user-1' }));

      expect(dialog.open).not.toHaveBeenCalled();
      expect(notificationService.showError).not.toHaveBeenCalled();
    });

    async function openLink(waitingGame: IGameListItem | null): Promise<void> {
      fixture.detectChanges();
      signalrService.sendMessage.mockResolvedValue(waitingGame);
      emit('GameList', { typeId: MessageToClientTypeEnum.GameList, gameList: [] } satisfies IGameListMessage);
      await settle();
    }
  });

  it('shows an error for a missing join game', () => {
    component.games.set([]);

    component.openJoinGameDialog('missing');

    expect(dialog.open).not.toHaveBeenCalled();
    expect(notificationService.showError).toHaveBeenCalledWith('Game does not exist');
  });

  it('refetches lobby state on resync', () => {
    component.ngOnInit();
    signalrService.sendMessage.mockClear();

    resync();

    expect(signalrService.sendMessage).toHaveBeenCalledWith('SendWhetherHasInProgressGameToCaller');
    expect(signalrService.sendMessage).toHaveBeenCalledWith('SendGamesAwaitingForSecondPlayerToCallerAsync');
  });

  it('closes open dialogs and routes to play when the game starts', async () => {
    fixture.detectChanges();
    component.games.set([game({ gameId: 'game-1' })]);
    component.openCreateGameDialog(game({ gameId: 'game-1' }));
    await settle();
    component.openJoinGameDialog(game({ gameId: 'game-1' }).gameId);
    await settle();
    component.openHowToPlayDialog();
    await settle();
    expect(dialogRefs).toHaveLength(3);

    emit('GameStatus', { gameStatus: { gameId: 'game-1', myPlayerIndex: 0, players: [] } });

    expect(dialogRefs.every(ref => ref.close.mock.calls.length === 1)).toBe(true);
    expect(router.navigate).toHaveBeenCalledWith(['/play']);
  });

  it('opens one dialog however often its button is pressed while the code for it loads', async () => {
    fixture.detectChanges();

    component.openCreateGameDialog();
    component.openCreateGameDialog();
    component.openHowToPlayDialog();
    await settle();

    expect(dialog.open).toHaveBeenCalledOnce();
  });

  it('opens nothing on top of a game that started while the code for a dialog loaded', async () => {
    fixture.detectChanges();

    component.openHowToPlayDialog();
    emit('GameStatus', { gameStatus: { gameId: 'game-1', myPlayerIndex: 0, players: [] } });
    await settle();

    expect(dialog.open).not.toHaveBeenCalled();
  });

  it('opens the language sheet, which comes with the dialogs', async () => {
    fixture.detectChanges();

    component.openSelectLanguage();
    await settle();

    expect(bottomSheet.open).toHaveBeenCalledOnce();
  });

  /** Long enough for a dialog's code to load: the tests bundle it as a chunk of its own, like the build does. */
  async function settle(): Promise<void> {
    await import('./home-dialogs');
    await new Promise(resolve => setTimeout(resolve));
  }

  function emit(methodName: string, message: unknown): void {
    const callback = subscriptions.get(methodName);

    expect(callback).toBeDefined();
    callback?.(message);
  }
});

function game(overrides: Partial<IGameListItem>): IGameListItem {
  return {
    gameId: 'game-1',
    userId: 'user-1',
    userName: 'Marta',
    teamId: TeamEnum.Cats,
    isPasswordProtected: false,
    ...overrides
  };
}
