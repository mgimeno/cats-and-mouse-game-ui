import { provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { Meta, Title } from '@angular/platform-browser';
import { Router } from '@angular/router';

import { NEVER } from 'rxjs';
import { type IPlayerHasInProgressGameMessage } from './shared/interfaces/player-has-in-progress-game-message';
import { SignalrService } from './shared/services/signalr-service';
import { StartupScreenService } from './shared/services/startup-screen.service';
import { ChunkLoadReloadService } from './shared/services/chunk-load-reload.service';
import { AppComponent } from './app.component';

describe('AppComponent', () => {
  let fixture: ComponentFixture<AppComponent>;
  let router: {
    url: string;
    navigate: ReturnType<typeof vi.fn>;
    events: typeof NEVER;
    lastSuccessfulNavigation: ReturnType<typeof signal<object | null>>;
  };
  let subscriptions: Map<string, (message: unknown) => void>;
  let signalrService: {
    connected: ReturnType<typeof signal<boolean>>;
    startConnection: ReturnType<typeof vi.fn>;
    subscribeToMethod: ReturnType<typeof vi.fn>;
    onGameFeedReset: ReturnType<typeof vi.fn>;
  };
  let startupScreenService: { visible: ReturnType<typeof signal<boolean>>; dismiss: ReturnType<typeof vi.fn> };
  let dialog: { open: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    localStorage.clear();
    subscriptions = new Map();
    router = {
      url: '/?game=game-1',
      navigate: vi.fn().mockResolvedValue(true),
      events: NEVER,
      lastSuccessfulNavigation: signal<object | null>(null)
    };
    signalrService = {
      connected: signal(true),
      startConnection: vi.fn(),
      onGameFeedReset: vi.fn(() => vi.fn()),
      subscribeToMethod: vi.fn((methodName: string, callback: (message: unknown) => void) => {
        const earlier = subscriptions.get(methodName);
        subscriptions.set(methodName, message => {
          earlier?.(message);
          callback(message);
        });
        return vi.fn();
      })
    };
    startupScreenService = {
      visible: signal(false),
      dismiss: vi.fn(() => startupScreenService.visible.set(false))
    };
    dialog = { open: vi.fn(() => ({ close: vi.fn() })) };

    await TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [
        provideZonelessChangeDetection(),
        { provide: SignalrService, useValue: signalrService },
        { provide: StartupScreenService, useValue: startupScreenService },
        { provide: Router, useValue: router },
        { provide: MatDialog, useValue: dialog },
        {
          provide: Meta,
          useValue: {
            updateTag: vi.fn(),
            getTag: vi.fn(() => null),
            removeTag: vi.fn(),
            addTags: vi.fn()
          }
        },
        { provide: Title, useValue: { setTitle: vi.fn() } },
        {
          provide: ChunkLoadReloadService,
          useValue: {
            isChunkLoadError: vi.fn(() => false),
            reloadIfChunkLoadError: vi.fn()
          }
        }
      ]
    })
      .overrideComponent(AppComponent, {
        set: { template: '', imports: [] }
      })
      .compileComponents();
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    localStorage.clear();
  });

  it('keeps a shared game URL when the browser has no in-progress game', () => {
    createComponent();

    emitHasInProgressGame(false);

    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('routes to play when the browser has an in-progress game', () => {
    createComponent();

    emitHasInProgressGame(true);

    expect(router.navigate).toHaveBeenCalledWith(['/play']);
  });

  it('leaves the play screen to decide what no game in progress means', () => {
    router.url = '/play';
    createComponent();

    emitHasInProgressGame(false);

    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('subscribes to in-progress game messages', () => {
    createComponent();

    expect(signalrService.subscribeToMethod).toHaveBeenCalledWith('HasInProgressGame', expect.any(Function));
  });

  it('opens a connection dialog the player cannot dismiss when not connected', () => {
    signalrService.connected.set(false);
    createComponent();

    expect(dialog.open).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ disableClose: true }));
  });

  it('opens the connection itself, once everything that keeps what the hub pushes is listening', () => {
    createComponent();

    expect(signalrService.startConnection).toHaveBeenCalledOnce();
    expect(subscriptions.has('GameList')).toBe(true);
    expect(subscriptions.has('GameStatus')).toBe(true);
    expect(Math.max(...signalrService.subscribeToMethod.mock.invocationCallOrder)).toBeLessThan(
      signalrService.startConnection.mock.invocationCallOrder[0]
    );
  });

  describe('while the startup screen is up', () => {
    beforeEach(() => {
      startupScreenService.visible.set(true);
      signalrService.connected.set(false);
      createComponent();
    });

    it('leaves it to that screen to say that the app is connecting', () => {
      expect(dialog.open).not.toHaveBeenCalled();
    });

    it('takes it down once there is a connection and a page to show, whichever comes last', () => {
      signalrService.connected.set(true);
      fixture.detectChanges();
      expect(startupScreenService.dismiss).not.toHaveBeenCalled();

      router.lastSuccessfulNavigation.set({});
      fixture.detectChanges();
      expect(startupScreenService.dismiss).toHaveBeenCalledOnce();
    });

    it('uses the dialog again for a connection that drops afterwards', () => {
      router.lastSuccessfulNavigation.set({});
      signalrService.connected.set(true);
      fixture.detectChanges();

      signalrService.connected.set(false);
      fixture.detectChanges();

      expect(dialog.open).toHaveBeenCalledOnce();
    });
  });

  function createComponent(): void {
    fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
  }

  function emitHasInProgressGame(hasInProgressGame: boolean): void {
    const callback = subscriptions.get('HasInProgressGame');

    expect(callback).toBeDefined();
    callback?.({ hasInProgressGame } satisfies Partial<IPlayerHasInProgressGameMessage>);
  }
});
