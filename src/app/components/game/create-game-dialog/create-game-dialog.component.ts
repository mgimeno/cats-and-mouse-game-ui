import { hasModifierKey } from '@angular/cdk/keycodes';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  type ElementRef,
  Injector,
  afterNextRender,
  inject,
  signal,
  viewChild
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef, MatDialogState } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';

import { COMMON_CONSTANTS } from 'src/app/shared/constants/common';
import { type TeamEnum } from 'src/app/shared/enums/team.enum';
import { type IGameListItem } from 'src/app/shared/interfaces/game-list-item.interface';
import { type IGameListMessage } from 'src/app/shared/interfaces/game-list-message.interface';
import { LoaderComponent } from 'src/app/shared/components/loader/loader.component';
import { NotificationService } from 'src/app/shared/services/notification.service';
import { SignalrService } from '../../../shared/services/signalr-service';
import {
  TeamSelectComponent,
  type TeamFormControls
} from 'src/app/shared/components/team-select/team-select.component';
import { environment } from 'src/environments/environment';
import { filter } from 'rxjs';

@Component({
  imports: [
    ReactiveFormsModule,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    LoaderComponent,
    TeamSelectComponent
  ],
  templateUrl: './create-game-dialog.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class CreateGameDialogComponent {
  private readonly dialogRef = inject(MatDialogRef<CreateGameDialogComponent>);
  private readonly data = inject<IGameListItem | null>(MAT_DIALOG_DATA, { optional: true });
  private readonly signalrService = inject(SignalrService);
  private readonly notificationService = inject(NotificationService);
  private readonly injector = inject(Injector);

  private readonly userNameInput = viewChild<ElementRef<HTMLInputElement>>('userNameInput');
  private readonly teamSelect = viewChild(TeamSelectComponent);
  private readonly awaitingTitle = viewChild<ElementRef<HTMLElement>>('awaitingTitle');

  readonly isSubmitted = signal(false);
  readonly isGameCreated = signal(false);
  readonly joinGameUrl = signal<string | null>(null);
  readonly createdGame = signal<IGameListItem | null>(null);
  readonly maxUsernameLength = COMMON_CONSTANTS.MAX_USERNAME_LENGTH;
  readonly shareLinkText = $localize`:@@create.share_link:Share link`;

  readonly formGroup = new FormGroup<TeamFormControls>({
    userName: new FormControl<string | null>(localStorage.getItem(`${environment.localStoragePrefix}user-name`), [
      control => ((control.value as string | null)?.trim() ? null : { required: true }),
      control => Validators.maxLength(this.maxUsernameLength)(control)
    ]),
    teamId: new FormControl<TeamEnum | null>(null, control => Validators.required(control)),
    gamePassword: new FormControl<string | null>(null)
  });

  constructor() {
    if (this.data) {
      this.isGameCreated.set(true);
      this.createdGame.set(this.data);
      this.joinGameUrl.set(this.getJoinGameUrl(this.data.gameId));
    }

    // The game can end without this dialog being told: it expired, or the server restarted.
    const unsubscribe = this.signalrService.subscribeToMethod<IGameListMessage>('GameList', ({ gameList }) => {
      const gameId = this.createdGame()?.gameId;

      if (gameId && !gameList.some(game => game.gameId === gameId)) {
        this.checkGameStillExists(gameId);
      }
    });
    inject(DestroyRef).onDestroy(unsubscribe);

    // Dialogs here ignore Escape so a stray key press cannot strand a created game. Escape still
    // works the way keyboard users expect: it does exactly what the visible Cancel button does.
    this.dialogRef
      .keydownEvents()
      .pipe(
        filter(event => event.key === 'Escape' && !hasModifierKey(event)),
        takeUntilDestroyed()
      )
      .subscribe(event => {
        event.preventDefault();

        if (this.isGameCreated()) {
          this.onCancelGame();
        } else {
          this.onCancel();
        }
      });
  }

  onSubmit(): void {
    this.isSubmitted.set(true);

    if (this.formGroup.invalid) {
      // The errors are shown next to each field; focus goes to the first one so it is read out.
      if (this.formGroup.controls.userName.invalid) {
        this.formGroup.controls.userName.markAsTouched();
        this.userNameInput()?.nativeElement.focus();
      } else if (this.formGroup.controls.teamId.invalid) {
        this.teamSelect()?.focus();
      }

      return;
    }

    const userName = this.formGroup.controls.userName.value?.trim();
    const teamId = this.formGroup.controls.teamId.value;
    if (!userName || teamId === null) {
      return;
    }

    const message = {
      userName,
      teamId,
      gamePassword: this.formGroup.controls.gamePassword.value
    };

    localStorage.setItem(`${environment.localStoragePrefix}user-name`, userName);

    this.signalrService
      .sendMessage<IGameListItem>('CreateGame', message)
      .then(game => {
        this.isGameCreated.set(true);
        this.createdGame.set(game);
        this.joinGameUrl.set(this.getJoinGameUrl(game.gameId));

        // The form, and the button that had focus, are gone: land on the new heading so the
        // player hears where they are instead of focus falling back to the page.
        afterNextRender(() => this.awaitingTitle()?.nativeElement.focus(), { injector: this.injector });
      })
      .catch(reason => {
        console.error(reason);
        this.notificationService.showCommonError();
      });
  }

  async onShareLinkClick(): Promise<void> {
    const joinGameUrl = this.joinGameUrl();
    if (!joinGameUrl) {
      return;
    }

    try {
      if (navigator.share) {
        await navigator.share({
          url: joinGameUrl
        });
        return;
      }

      await navigator.clipboard.writeText(joinGameUrl);
      this.notificationService.showSuccess($localize`:@@create.link_copied:Link copied`);
    } catch (reason) {
      if (reason instanceof DOMException && reason.name === 'AbortError') {
        return;
      }

      console.error(reason);
      this.notificationService.showCommonError();
    }
  }

  onCancel(): void {
    this.dialogRef.close();
  }

  onCancelGame(): void {
    const createdGame = this.createdGame();
    if (!createdGame) {
      this.dialogRef.close();
      return;
    }

    const cancelGameModel = {
      gameId: createdGame.gameId,
      userId: localStorage.getItem(`${environment.localStoragePrefix}user-id`)
    };

    const cancelGame = (): Promise<unknown> =>
      this.signalrService.sendMessage('CancelGameThatHasNotStarted', cancelGameModel);

    // The game outlives a dropped socket, so a cancellation lost with one is sent again: otherwise
    // somebody could still join a game its creator believes is gone.
    cancelGame()
      .catch(cancelGame)
      .catch(reason => {
        console.error(reason);
        this.notificationService.showCommonError();
      });

    this.dialogRef.close();
  }

  /**
   * A list without the game does not prove that it is gone: the list is capped, and one built just
   * before the game was created can arrive just after it. So the hub is asked about this game.
   */
  private checkGameStillExists(gameId: string): void {
    this.signalrService
      .sendMessage<IGameListItem | null>('GetWaitingGame', { gameId })
      .then(game => {
        // Once somebody joins, the game stops waiting and this dialog is already closing.
        const isStillShown = this.createdGame()?.gameId === gameId && this.dialogRef.getState() === MatDialogState.OPEN;

        if (game || !isStillShown) {
          return;
        }

        this.isGameCreated.set(false);
        this.createdGame.set(null);
        this.joinGameUrl.set(null);
        this.notificationService.showWarning(
          $localize`:@@create.game_expired:Your game has expired. Please create a new one`
        );
      })
      .catch(reason => console.error(reason));
  }

  private getJoinGameUrl(gameId: string): string {
    const websiteUrl = environment.websiteUrl.endsWith('/') ? environment.websiteUrl : `${environment.websiteUrl}/`;
    const url = new URL(websiteUrl);
    url.searchParams.set('game', gameId);

    return url.toString();
  }
}
