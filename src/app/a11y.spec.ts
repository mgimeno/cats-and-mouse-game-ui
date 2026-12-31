import { Component, provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatBottomSheet } from '@angular/material/bottom-sheet';
import { MAT_DIALOG_DATA, MAT_DIALOG_DEFAULT_OPTIONS, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { ActivatedRoute, Router } from '@angular/router';
import axe from 'axe-core';
import { NEVER, Subject, of } from 'rxjs';

import { DIALOG_DEFAULT_OPTIONS } from './app.config';
import { ChatComponent } from './components/game/chat/chat.component';
import { CreateGameDialogComponent } from './components/game/create-game-dialog/create-game-dialog.component';
import { JoinGameDialogComponent } from './components/game/join-game-dialog/join-game-dialog.component';
import { PlayGameComponent } from './components/game/play-game/play-game.component';
import { HomeComponent } from './components/home/home.component';
import { HowToPlayDialogComponent } from './components/how-to-play-dialog/how-to-play-dialog.component';
import { SelectLanguageComponent } from './components/select-language/select-language.component';
import { MAT_BOTTOM_SHEET_DATA, MatBottomSheetRef } from '@angular/material/bottom-sheet';
import { LoaderComponent } from './shared/components/loader/loader.component';
import { TeamSelectComponent, type TeamFormControls } from './shared/components/team-select/team-select.component';
import { FigureTypeEnum } from './shared/enums/figure-type.enum';
import { MessageToClientTypeEnum } from './shared/enums/message-to-client-type.enum';
import { TeamEnum } from './shared/enums/team.enum';
import { type IGameListItem } from './shared/interfaces/game-list-item.interface';
import { type IGameStatus } from './shared/interfaces/game-status.interface';
import { NotificationService } from './shared/services/notification.service';
import { SignalrService } from './shared/services/signalr-service';
import { TurnAlertService } from './shared/services/turn-alert.service';
import { WakeLockService } from './shared/services/wake-lock.service';

/**
 * Renders the real templates and runs axe-core over them (WCAG 2.0-2.2 A/AA plus best
 * practices). jsdom has no layout engine, so colour contrast and target size are checked in the
 * browser instead; everything structural (names, roles, states, labels, ARIA validity) is here.
 */
async function expectNoA11yViolations(element: Element): Promise<void> {
  const { violations } = await axe.run(element, {
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] },
    rules: {
      'color-contrast': { enabled: false },
      // Fragments are tested on their own; the landmarks live in the app shell.
      region: { enabled: false }
    }
  });

  expect(
    violations.map(violation => `${violation.id}: ${violation.nodes.map(node => node.target).join(' | ')}`)
  ).toEqual([]);
}

describe('Accessibility', () => {
  let signalrService: {
    isConnected: boolean;
    whenConnected: ReturnType<typeof vi.fn>;
    sendMessage: ReturnType<typeof vi.fn>;
    subscribeToMethod: ReturnType<typeof vi.fn>;
    subscribeToGameFeed: ReturnType<typeof vi.fn>;
    onResync: ReturnType<typeof vi.fn>;
    onGameFeedReset: ReturnType<typeof vi.fn>;
    connected: ReturnType<typeof signal<boolean>>;
  };
  let subscriptions: Map<string, (message: unknown) => void>;

  beforeEach(() => {
    localStorage.clear();
    subscriptions = new Map();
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
      subscribeToGameFeed: vi.fn(() => vi.fn()),
      onResync: vi.fn(() => vi.fn()),
      onGameFeedReset: vi.fn(() => vi.fn()),
      connected: signal(true)
    };
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    document.body.innerHTML = '';
  });

  function configure(providers: unknown[] = []): void {
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        { provide: SignalrService, useValue: signalrService },
        { provide: NotificationService, useValue: { showError: vi.fn(), showCommonError: vi.fn() } },
        { provide: Router, useValue: { navigate: vi.fn().mockResolvedValue(true), events: NEVER, url: '/' } },
        ...(providers as never[])
      ]
    });
  }

  describe('game board', () => {
    let settle: () => Promise<void>;

    async function renderBoard(): Promise<HTMLElement> {
      configure([
        { provide: TurnAlertService, useValue: { alert: vi.fn(), clear: vi.fn() } },
        { provide: WakeLockService, useValue: { setEnabled: vi.fn() } },
        { provide: MatDialog, useValue: { open: vi.fn() } },
        { provide: MatBottomSheet, useValue: { open: vi.fn(() => ({ afterDismissed: () => of(false) })) } }
      ]);

      const fixture = TestBed.createComponent(PlayGameComponent);
      document.body.appendChild(fixture.nativeElement as HTMLElement);
      fixture.detectChanges();

      subscriptions.get('GameStatus')?.({ typeId: MessageToClientTypeEnum.GameStatus, gameStatus: gameStatus() });
      await fixture.whenStable();
      settle = () => fixture.whenStable();

      return fixture.nativeElement as HTMLElement;
    }

    it('has no axe violations', async () => {
      const element = await renderBoard();

      await expectNoA11yViolations(element);
    });

    it('is an 8 x 8 grid of named square buttons with a single Tab stop', async () => {
      const element = await renderBoard();
      const grid = element.querySelector('[role="grid"]');
      const rows = grid?.querySelectorAll('[role="row"]');
      const buttons = Array.from(grid?.querySelectorAll<HTMLButtonElement>('[role="gridcell"] > button') ?? []);

      expect(grid?.getAttribute('aria-label')).toBe('Game board');
      expect(grid?.getAttribute('aria-describedby')).toBe('board-instructions');
      expect(rows?.length).toBe(8);
      expect(buttons.length).toBe(64);
      expect(buttons.filter(button => button.tabIndex === 0).length).toBe(1);
      expect(buttons[0].getAttribute('aria-label')).toBe('a8, empty');
      expect(buttons[17].getAttribute('aria-label')).toBe('b6, cat, can move');
      expect(buttons[17].hasAttribute('aria-disabled')).toBe(false);
      expect(buttons[0].getAttribute('aria-disabled')).toBe('true');
    });

    it('lands keyboard focus on a movable piece and moves between squares with the arrow keys', async () => {
      const element = await renderBoard();
      const buttons = Array.from(element.querySelectorAll<HTMLButtonElement>('[role="gridcell"] > button'));

      // Tabbing in onto a square with nothing to do (a8) goes to the first piece that can move.
      buttons[0].focus();
      await settle();

      expect(document.activeElement).toBe(buttons[17]);
      expect(buttons[17].getAttribute('aria-label')).toBe('b6, cat, can move');

      buttons[17].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
      await settle();

      expect(document.activeElement).toBe(buttons[18]);

      buttons[18].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
      await settle();

      expect(document.activeElement).toBe(buttons[26]);
    });
  });

  it('home screen has no axe violations', async () => {
    configure([
      { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: { get: (): string | null => null } } } },
      { provide: MatDialog, useValue: { open: vi.fn() } },
      { provide: MatBottomSheet, useValue: { open: vi.fn() } }
    ]);

    const fixture = TestBed.createComponent(HomeComponent);
    fixture.detectChanges();
    subscriptions.get('GameList')?.({ gameList: [game()] });
    await fixture.whenStable();

    const element = fixture.nativeElement as HTMLElement;
    const joinButton = element.querySelector<HTMLButtonElement>('td button');

    expect(element.querySelector('h1')?.textContent).toContain('Cats & Mouse');
    expect(joinButton?.getAttribute('aria-describedby')).toBe('player-game-1');
    expect(element.querySelector('#player-game-1')?.textContent).toContain('Marta');
    await expectNoA11yViolations(element);
  });

  describe('dialogs', () => {
    const dialogRef = { close: vi.fn(), keydownEvents: () => new Subject<KeyboardEvent>() };

    it('open as named dialogs, focused, with the app defaults', async () => {
      configure([{ provide: MAT_DIALOG_DEFAULT_OPTIONS, useValue: DIALOG_DEFAULT_OPTIONS }]);

      TestBed.inject(MatDialog).open(HowToPlayDialogComponent);
      await new Promise(resolve => setTimeout(resolve));

      const container = document.querySelector('mat-dialog-container');

      expect(container?.getAttribute('role')).toBe('dialog');
      expect(document.getElementById(container?.getAttribute('aria-labelledby') ?? '')?.textContent).toContain(
        'How to play'
      );
      TestBed.inject(MatDialog).closeAll();
    });

    it('create game form has no axe violations and labels its name field', async () => {
      configure([
        { provide: MatDialogRef, useValue: dialogRef },
        { provide: MAT_DIALOG_DATA, useValue: null }
      ]);

      const fixture = TestBed.createComponent(CreateGameDialogComponent);
      fixture.detectChanges();
      await fixture.whenStable();

      const element = fixture.nativeElement as HTMLElement;

      expect(element.querySelector('input[type="text"]')?.getAttribute('aria-labelledby')).toBe(
        'create-game-name-label'
      );
      expect(element.querySelectorAll('fieldset input[type="radio"]').length).toBe(2);
      await expectNoA11yViolations(element);
    });

    it('join game form has no axe violations', async () => {
      configure([
        { provide: MatDialogRef, useValue: dialogRef },
        { provide: MAT_DIALOG_DATA, useValue: game() }
      ]);

      const fixture = TestBed.createComponent(JoinGameDialogComponent);
      fixture.detectChanges();
      await fixture.whenStable();

      await expectNoA11yViolations(fixture.nativeElement as HTMLElement);
    });

    it('how to play has no axe violations', async () => {
      configure([{ provide: MatDialogRef, useValue: dialogRef }]);

      const fixture = TestBed.createComponent(HowToPlayDialogComponent);
      fixture.detectChanges();
      await fixture.whenStable();

      await expectNoA11yViolations(fixture.nativeElement as HTMLElement);
    });

    it('language picker marks the current language and the language of each option', async () => {
      configure([
        { provide: MatBottomSheetRef, useValue: { dismiss: vi.fn() } },
        { provide: MAT_BOTTOM_SHEET_DATA, useValue: { currentLanguageCode: 'es' } }
      ]);

      const fixture = TestBed.createComponent(SelectLanguageComponent);
      fixture.detectChanges();
      await fixture.whenStable();

      const element = fixture.nativeElement as HTMLElement;
      const current = element.querySelector('[aria-current="true"]');

      expect(current?.getAttribute('lang')).toBe('es');
      expect(current?.textContent).toContain('Español');
      expect(element.querySelectorAll('[aria-current]').length).toBe(1);
      await expectNoA11yViolations(element);
    });
  });

  describe('team select', () => {
    @Component({
      imports: [ReactiveFormsModule, TeamSelectComponent],
      template: `<form [formGroup]="formGroup">
        <app-team-select [formGroup]="formGroup" [showRequiredError]="showError()" />
      </form>`
    })
    class TeamSelectHostComponent {
      readonly showError = signal(false);
      readonly formGroup = new FormGroup<TeamFormControls>({
        userName: new FormControl<string | null>('Marta'),
        teamId: new FormControl<TeamEnum | null>(null),
        gamePassword: new FormControl<string | null>(null)
      });
    }

    it('is a named radio group whose choice reaches the form', async () => {
      configure();

      const fixture = TestBed.createComponent(TeamSelectHostComponent);
      fixture.detectChanges();
      await fixture.whenStable();

      const element = fixture.nativeElement as HTMLElement;
      const radios = Array.from(element.querySelectorAll<HTMLInputElement>('input[type="radio"]'));

      expect(element.querySelector('legend')?.textContent).toContain('Select a team');
      expect(radios.map(radio => radio.name)).toEqual([radios[0].name, radios[0].name]);
      expect(radios[0].name).toBeTruthy();

      radios[1].click();
      await fixture.whenStable();

      expect(fixture.componentInstance.formGroup.controls.teamId.value).toBe(TeamEnum.Mouse);
      await expectNoA11yViolations(element);
    });

    it('ties the required error to the group', async () => {
      configure();

      const fixture = TestBed.createComponent(TeamSelectHostComponent);
      fixture.componentInstance.showError.set(true);
      fixture.detectChanges();
      await fixture.whenStable();

      const element = fixture.nativeElement as HTMLElement;
      const errorId = element.querySelector('fieldset')?.getAttribute('aria-describedby');

      expect(errorId).toBeTruthy();
      expect(element.querySelector(`#${errorId}`)?.textContent).toContain('Select a team');
      await expectNoA11yViolations(element);
    });
  });

  it('chat is a labelled log with a labelled message field', async () => {
    configure();

    const fixture = TestBed.createComponent(ChatComponent);
    fixture.componentRef.setInput('gameId', 'game-1');
    fixture.componentRef.setInput('canSendMessages', true);
    fixture.detectChanges();
    await fixture.whenStable();

    const element = fixture.nativeElement as HTMLElement;

    expect(element.querySelector('[role="log"]')?.getAttribute('aria-labelledby')).toBe('chat-title');
    expect(element.querySelector('input')?.getAttribute('aria-label')).toBe('Chat message');
    await expectNoA11yViolations(element);
  });

  it('loader is a polite status with text', async () => {
    configure();

    const fixture = TestBed.createComponent(LoaderComponent);
    fixture.detectChanges();
    await fixture.whenStable();

    const status = (fixture.nativeElement as HTMLElement).querySelector('[role="status"]');

    expect(status?.textContent).toContain('Loading…');
    expect(status?.querySelector('.loader')?.getAttribute('aria-hidden')).toBe('true');
    await expectNoA11yViolations(fixture.nativeElement as HTMLElement);
  });
});

function game(): IGameListItem {
  return {
    gameId: 'game-1',
    userId: 'someone-else',
    userName: 'Marta',
    teamId: TeamEnum.Cats,
    isPasswordProtected: false
  };
}

function gameStatus(): IGameStatus {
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
            canMoveToPositions: [{ rowIndex: 3, columnIndex: 0 }]
          },
          {
            id: 2,
            typeId: FigureTypeEnum.Cat,
            position: { rowIndex: 2, columnIndex: 3 },
            canMoveToPositions: [{ rowIndex: 3, columnIndex: 4 }]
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
