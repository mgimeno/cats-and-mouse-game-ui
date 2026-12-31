import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef, MatDialogState } from '@angular/material/dialog';
import { Subject } from 'rxjs';

import { TeamEnum } from 'src/app/shared/enums/team.enum';
import { type IGameListItem } from 'src/app/shared/interfaces/game-list-item.interface';
import { NotificationService } from 'src/app/shared/services/notification.service';
import { SignalrService } from 'src/app/shared/services/signalr-service';
import { environment } from 'src/environments/environment';
import { CreateGameDialogComponent } from './create-game-dialog.component';

describe('CreateGameDialogComponent', () => {
  let fixture: ComponentFixture<CreateGameDialogComponent>;
  let component: CreateGameDialogComponent;
  let gameListHandler: (message: { gameList: IGameListItem[] }) => void;
  let signalrService: { sendMessage: ReturnType<typeof vi.fn>; subscribeToMethod: ReturnType<typeof vi.fn> };
  let notificationService: {
    showError: ReturnType<typeof vi.fn>;
    showCommonError: ReturnType<typeof vi.fn>;
    showSuccess: ReturnType<typeof vi.fn>;
    showWarning: ReturnType<typeof vi.fn>;
  };
  let dialogRef: {
    close: ReturnType<typeof vi.fn>;
    getState: () => MatDialogState;
    keydownEvents: () => Subject<KeyboardEvent>;
  };
  let dialogState: MatDialogState;
  let dialogKeydownEvents: Subject<KeyboardEvent>;

  beforeEach(async () => {
    localStorage.clear();
    signalrService = {
      sendMessage: vi.fn().mockResolvedValue(createdGame()),
      subscribeToMethod: vi.fn((_: string, handler: typeof gameListHandler) => {
        gameListHandler = handler;
        return vi.fn();
      })
    };
    notificationService = { showError: vi.fn(), showCommonError: vi.fn(), showSuccess: vi.fn(), showWarning: vi.fn() };
    dialogState = MatDialogState.OPEN;
    dialogKeydownEvents = new Subject<KeyboardEvent>();
    dialogRef = { close: vi.fn(), getState: () => dialogState, keydownEvents: () => dialogKeydownEvents };

    await TestBed.configureTestingModule({
      imports: [CreateGameDialogComponent],
      providers: [
        provideZonelessChangeDetection(),
        { provide: SignalrService, useValue: signalrService },
        { provide: NotificationService, useValue: notificationService },
        { provide: MatDialogRef, useValue: dialogRef },
        { provide: MAT_DIALOG_DATA, useValue: null }
      ]
    })
      .overrideComponent(CreateGameDialogComponent, {
        set: { template: '', imports: [] }
      })
      .compileComponents();

    fixture = TestBed.createComponent(CreateGameDialogComponent);
    component = fixture.componentInstance;
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    TestBed.resetTestingModule();
    localStorage.clear();
  });

  it('rejects blank names and missing teams with inline errors', () => {
    component.formGroup.controls.userName.setValue('   ');
    component.formGroup.controls.teamId.setValue(null);

    component.onSubmit();

    expect(signalrService.sendMessage).not.toHaveBeenCalled();
    expect(component.isSubmitted()).toBe(true);
    expect(component.formGroup.controls.userName.touched).toBe(true);

    component.formGroup.controls.userName.setValue('Marta');
    component.onSubmit();

    expect(signalrService.sendMessage).not.toHaveBeenCalled();
    expect(component.formGroup.controls.teamId.invalid).toBe(true);
    expect(notificationService.showError).not.toHaveBeenCalled();
  });

  describe('when a pushed list lacks the created game', () => {
    beforeEach(async () => {
      component.formGroup.setValue({ userName: 'Marta', teamId: TeamEnum.Cats, gamePassword: null });
      component.onSubmit();
      await Promise.resolve();
      signalrService.sendMessage.mockClear();
    });

    it('goes back to the form once the hub confirms that the game is gone', async () => {
      signalrService.sendMessage.mockResolvedValue(null);

      gameListHandler({ gameList: [] });
      await Promise.resolve();

      expect(signalrService.sendMessage).toHaveBeenCalledWith('GetWaitingGame', { gameId: 'game-1' });
      expect(component.isGameCreated()).toBe(false);
      expect(notificationService.showWarning).toHaveBeenCalledOnce();
    });

    it('keeps waiting when the game is alive and the list was just out of date', async () => {
      signalrService.sendMessage.mockResolvedValue(createdGame());

      gameListHandler({ gameList: [] });
      await Promise.resolve();

      expect(component.isGameCreated()).toBe(true);
      expect(notificationService.showWarning).not.toHaveBeenCalled();
    });

    it('says nothing when the game stopped waiting because somebody joined', async () => {
      signalrService.sendMessage.mockResolvedValue(null);
      dialogState = MatDialogState.CLOSING;

      gameListHandler({ gameList: [] });
      await Promise.resolve();

      expect(notificationService.showWarning).not.toHaveBeenCalled();
    });

    it('does not ask while the list still has it', () => {
      gameListHandler({ gameList: [createdGame()] });

      expect(signalrService.sendMessage).not.toHaveBeenCalled();
    });
  });

  it('treats Escape as Cancel, cancelling a game already created', () => {
    dialogKeydownEvents.next(new KeyboardEvent('keydown', { key: 'Escape' }));

    expect(dialogRef.close).toHaveBeenCalledOnce();
    expect(signalrService.sendMessage).not.toHaveBeenCalled();
  });

  it('creates a game with a trimmed name and stores the player name', async () => {
    component.formGroup.setValue({
      userName: '  Marta  ',
      teamId: TeamEnum.Cats,
      gamePassword: 'secret'
    });

    component.onSubmit();
    await Promise.resolve();

    expect(signalrService.sendMessage).toHaveBeenCalledWith('CreateGame', {
      userName: 'Marta',
      teamId: TeamEnum.Cats,
      gamePassword: 'secret'
    });
    expect(localStorage.getItem(`${environment.localStoragePrefix}user-name`)).toBe('Marta');
    expect(component.isGameCreated()).toBe(true);
    expect(component.createdGame()).toEqual(createdGame());
    expect(component.joinGameUrl()).toBe(`${environment.websiteUrl}?game=game-1`);
  });

  it('keeps the join link query after the production subpath slash redirect', async () => {
    const originalWebsiteUrl = environment.websiteUrl;
    try {
      environment.websiteUrl = 'https://www.marcosgimeno.com/cats-and-mouse';
      component.formGroup.setValue({
        userName: 'Marta',
        teamId: TeamEnum.Cats,
        gamePassword: null
      });

      component.onSubmit();
      await Promise.resolve();

      expect(component.joinGameUrl()).toBe('https://www.marcosgimeno.com/cats-and-mouse/?game=game-1');
    } finally {
      environment.websiteUrl = originalWebsiteUrl;
    }
  });

  it('copies the share link when native share is not available', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    component.joinGameUrl.set('https://example.test?game=game-1');

    await component.onShareLinkClick();

    expect(writeText).toHaveBeenCalledWith('https://example.test?game=game-1');
    expect(notificationService.showSuccess).toHaveBeenCalledWith('Link copied');
  });

  it('shares only the game URL when native share is available', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'share', { value: share, configurable: true });
    component.joinGameUrl.set('https://example.test?game=game-1');

    await component.onShareLinkClick();

    expect(share).toHaveBeenCalledWith({
      url: 'https://example.test?game=game-1'
    });
  });

  it('cancels a created game before closing the dialog', () => {
    localStorage.setItem(`${environment.localStoragePrefix}user-id`, 'user-1');
    component.createdGame.set(createdGame());

    component.onCancelGame();

    expect(signalrService.sendMessage).toHaveBeenCalledWith('CancelGameThatHasNotStarted', {
      gameId: 'game-1',
      userId: 'user-1'
    });
    expect(dialogRef.close).toHaveBeenCalledOnce();
  });

  it('cancels again when the first try is lost with the socket, since the game outlives it', async () => {
    component.createdGame.set(createdGame());
    signalrService.sendMessage.mockRejectedValueOnce(new Error('Invocation canceled'));

    component.onCancelGame();
    await new Promise(resolve => setTimeout(resolve));

    expect(signalrService.sendMessage).toHaveBeenCalledTimes(2);
    expect(notificationService.showCommonError).not.toHaveBeenCalled();
  });
});

function createdGame(): IGameListItem {
  return {
    gameId: 'game-1',
    userId: 'user-1',
    userName: 'Marta',
    teamId: TeamEnum.Cats,
    isPasswordProtected: true
  };
}
