import { LiveAnnouncer } from '@angular/cdk/a11y';
import { Grid, GridCell, GridCellWidget, GridRow } from '@angular/aria/grid';
import {
  ChangeDetectionStrategy,
  Component,
  type OnDestroy,
  type OnInit,
  computed,
  inject,
  signal
} from '@angular/core';
import { Router } from '@angular/router';
import { MatBottomSheet } from '@angular/material/bottom-sheet';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';

import { ChatComponent } from '../chat/chat.component';
import { ChessBoxComponent } from '../chess-box/chess-box.component';
import { COMMON_CONSTANTS } from '../../../shared/constants/common';
import { CommonHelper } from 'src/app/shared/utils/common-util';
import { FigureTypeEnum } from 'src/app/shared/enums/figure-type.enum';
import { GameStateService } from 'src/app/shared/services/game-state.service';
import { ConfirmationDialogComponent } from 'src/app/shared/components/confirmation-dialog/confirmation-dialog.component';
import { type IChessBox } from '../../../shared/interfaces/chess-box.interface';
import { type IFigure } from '../../../shared/interfaces/figure.interface';
import { type IFigurePosition } from '../../../shared/interfaces/figure-position.interface';
import { type IGameStatus } from '../../../shared/interfaces/game-status.interface';
import { type IPlayer } from 'src/app/shared/interfaces/player.interface';
import { type IPlayerHasInProgressGameMessage } from 'src/app/shared/interfaces/player-has-in-progress-game-message';
import { HowToPlayDialogComponent } from '../../how-to-play-dialog/how-to-play-dialog.component';
import { LoaderComponent } from 'src/app/shared/components/loader/loader.component';
import { NotificationService } from 'src/app/shared/services/notification.service';
import { SignalrService } from '../../../shared/services/signalr-service';
import { TeamEnum } from 'src/app/shared/enums/team.enum';
import { TurnAlertService } from 'src/app/shared/services/turn-alert.service';
import { WakeLockService } from 'src/app/shared/services/wake-lock.service';

interface GameInfo {
  header: string;
  subHeader: string | null;
  colourClass: 'green' | 'red';
}

/** One square as the board renders it: what it looks like and what assistive technology hears. */
export interface BoardSquare {
  chessBox: IChessBox;
  /** e.g. "c7, cat, can move". */
  label: string;
  /** Whether pressing the square does anything right now. */
  isActionable: boolean;
}

/** A move the board already shows while the hub has yet to confirm it. */
interface PendingMove extends IFigurePosition {
  figureId: number;
  /** The socket dropped before the answer came, so the move may or may not have been made. */
  isAnswerLost?: boolean;
}

const BOARD_COLUMN_NAMES = 'abcdefgh';

enum TurnInfoStateEnum {
  Initial = 'Initial',
  MyTurn = 'MyTurn',
  TheirTurn = 'TheirTurn',
  IWon = 'IWon',
  ILost = 'ILost'
}

@Component({
  imports: [
    Grid,
    GridRow,
    GridCell,
    GridCellWidget,
    MatButtonModule,
    MatIconModule,
    LoaderComponent,
    ChessBoxComponent,
    ChatComponent
  ],
  templateUrl: './play-game.component.html',
  styleUrls: ['./play-game.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PlayGameComponent implements OnInit, OnDestroy {
  private readonly signalrService = inject(SignalrService);
  private readonly gameStateService = inject(GameStateService);
  private readonly router = inject(Router);
  private readonly notificationService = inject(NotificationService);
  private readonly dialog = inject(MatDialog);
  private readonly bottomSheet = inject(MatBottomSheet);
  private readonly turnAlertService = inject(TurnAlertService);
  private readonly wakeLockService = inject(WakeLockService);
  private readonly liveAnnouncer = inject(LiveAnnouncer);
  private readonly unsubscribeCallbacks: (() => void)[] = [];

  readonly boardLabel = $localize`:@@play.board_label:Game board`;
  readonly turnInfoState = signal(TurnInfoStateEnum.Initial);
  readonly gameStatus = signal<IGameStatus | null>(null);
  readonly chessBoard = signal<IChessBox[][]>(
    CommonHelper.buildChessBoard(COMMON_CONSTANTS.PLAY_CHESS_BOARD_ROWS, COMMON_CONSTANTS.PLAY_CHESS_BOARD_COLUMNS)
  );
  readonly chessBoxCurrentlySelected = signal<IChessBox | null>(null);
  readonly hasSentRematchRequest = signal(false);
  readonly gameInfo = computed(() => this.buildGameInfo());
  readonly boardSquares = computed(() => this.buildBoardSquares());

  private readonly pendingMove = signal<PendingMove | null>(null);

  ngOnInit(): void {
    this.unsubscribeCallbacks.push(
      this.gameStateService.subscribeToGameStatus(gameStatus => {
        const previousGameStatus = this.gameStatus();
        const previousTurnInfoState = this.turnInfoState();

        // Any other status was sent before the hub got to the move, and the board goes on showing it.
        if (this.pendingMove()?.isAnswerLost || this.hasPendingMoveBeenMade(gameStatus)) {
          this.pendingMove.set(null);
        }

        this.gameStatus.set(gameStatus);
        this.chessBoxCurrentlySelected.set(null);
        this.updateChessBoard();
        this.alertUserIfItsTheirTurnOrGameOver();
        this.resetSentRematchRequestIfNeeded();
        this.updateTurnInfoState();
        this.updateWakeLock();
        this.announceGameUpdate(previousGameStatus, previousTurnInfoState);
      }),
      this.signalrService.subscribeToMethod<IPlayerHasInProgressGameMessage>('HasInProgressGame', message => {
        // A finished game is not in progress either, but its result, chat and rematch are still here.
        if (message.hasInProgressGame || this.isGameOver()) {
          return;
        }

        // Only with a game on the board: it expired, or a server restart took it.
        if (this.gameStatus()) {
          this.notificationService.showError($localize`:@@home.game_does_not_exist:Game does not exist`);
        }

        void this.router.navigate(['/']);
      }),
      // The board renders whatever the last push said, so a transport that died while
      // the page was backgrounded leaves it confidently wrong. Refetch instead.
      this.signalrService.onResync(() => {
        this.requestInProgressGame();
      })
    );

    // The hub has usually pushed the game before this screen opened: when somebody joined it, or in answer
    // to registering. What it leaves to be asked for is a finished game that the player reloads the page on.
    void this.signalrService.whenConnected().then(() => {
      if (!this.gameStatus()) {
        this.requestInProgressGame();
      }
    });
  }

  onChessBoxClicked(rowIndex: number, columnIndex: number): void {
    if (!this.canPlay()) {
      return;
    }

    const clickedChessBox = this.chessBoard()[rowIndex][columnIndex];
    const selectedChessBox = this.chessBoxCurrentlySelected();
    const canMoveSelectedFigure = selectedChessBox?.figure?.canMoveToPositions.some(
      position => position.rowIndex === rowIndex && position.columnIndex === columnIndex
    );

    if (canMoveSelectedFigure) {
      this.moveCurrentlySelectedFigure(rowIndex, columnIndex);
      return;
    }

    if (clickedChessBox.canFigureBeSelected && this.getNumberOfMyFiguresThatICanMove() > 1) {
      if (clickedChessBox.isFigureSelected) {
        this.applySelection(null);
        this.announce($localize`:@@play.announce_selection_cancelled:Selection cancelled`);
      } else {
        this.applySelection(clickedChessBox);
        this.announcePossibleMoves(clickedChessBox);
      }
    }
  }

  /**
   * Tabbing into the board on your turn lands on the piece you are about to move (the selected one,
   * or the first one that can move) rather than wherever the grid's focus was last left, so keyboard
   * and screen reader players start where the action is. Pointer focus and moves within the board
   * are left alone.
   */
  onBoardFocusIn(event: FocusEvent): void {
    const board = event.currentTarget as HTMLElement;
    const target = event.target as HTMLElement;

    if (
      board.contains(event.relatedTarget as Node | null) ||
      !target.matches(':focus-visible') ||
      target.getAttribute('aria-disabled') !== 'true'
    ) {
      return;
    }

    const squares = this.boardSquares().flat();
    const selectedIndex = squares.findIndex(square => square.chessBox.isFigureSelected);
    const index = selectedIndex !== -1 ? selectedIndex : squares.findIndex(square => square.isActionable);

    if (index !== -1) {
      board.querySelectorAll<HTMLElement>('.board-square-button')[index]?.focus();
    }
  }

  /** Escape on the board: drops the current selection, unless it is the only piece that can move. */
  cancelSelection(): void {
    const selectedChessBox = this.chessBoxCurrentlySelected();
    if (!selectedChessBox || !this.isMyTurn() || this.getNumberOfMyFiguresThatICanMove() <= 1) {
      return;
    }

    this.applySelection(null);
    this.announce($localize`:@@play.announce_selection_cancelled:Selection cancelled`);
  }

  getMyPlayer(): IPlayer {
    const gameStatus = this.getGameStatus();
    return gameStatus.players[gameStatus.myPlayerIndex];
  }

  getEnemyPlayer(): IPlayer {
    const gameStatus = this.getGameStatus();
    return gameStatus.players[gameStatus.myPlayerIndex === 0 ? 1 : 0];
  }

  isGameOver(): boolean {
    return this.gameStatus()?.players.some(player => player.isWinner) ?? false;
  }

  isMyTurn(): boolean {
    return this.gameStatus() ? this.getMyPlayer().isTheirTurn : false;
  }

  amITheWinner(): boolean {
    return this.gameStatus() ? this.getMyPlayer().isWinner : false;
  }

  hasAnyPlayerLeft(): boolean {
    return this.gameStatus()?.players.some(player => player.hasUserLeftTheGame) ?? false;
  }

  openHowToPlayDialog(): void {
    this.dialog.open(HowToPlayDialogComponent, { height: '100%', width: '100%' });
  }

  isRematchButtonVisible(): boolean {
    return this.isGameOver() && !this.hasAnyPlayerLeft();
  }

  isRematchButtonEnabled(): boolean {
    return this.isRematchButtonVisible() && !this.hasSentRematchRequest();
  }

  sendRematchRequest(): void {
    const gameStatus = this.gameStatus();
    if (!gameStatus || this.hasSentRematchRequest()) {
      return;
    }

    this.hasSentRematchRequest.set(true);
    this.signalrService.sendMessage('PlayerWantsToRematch', { gameId: gameStatus.gameId }).catch(reason => {
      console.error(reason);
      // Refused, for one, while the opponent plays somebody else: asking again later may work.
      this.hasSentRematchRequest.set(false);
      this.notificationService.showCommonError();
    });
  }

  exitGame(): void {
    const gameStatus = this.gameStatus();
    if (!gameStatus) {
      void this.router.navigate(['/']);
      return;
    }

    this.signalrService
      .sendMessage('ExitGame', { gameId: gameStatus.gameId })
      .then(() => {
        void this.router.navigate(['/']);
      })
      .catch(reason => {
        console.error(reason);
        this.notificationService.showCommonError();
      });
  }

  surrender(): void {
    const dialogTitle = $localize`:@@play.surrender_question:Surrender?`;
    const bottomSheetRef = this.bottomSheet.open(ConfirmationDialogComponent, {
      data: { dialogTitle, dialogBody: null },
      ariaLabel: dialogTitle
    });

    bottomSheetRef.afterDismissed().subscribe((confirmed: boolean) => {
      if (confirmed) {
        this.signalrService.sendMessage('Surrender').catch(reason => {
          console.error(reason);
          this.notificationService.showCommonError();
        });
      }
    });
  }

  ngOnDestroy(): void {
    this.unsubscribeCallbacks.forEach(unsubscribe => unsubscribe());
    this.turnAlertService.clear();
    this.wakeLockService.setEnabled(false);
  }

  private requestInProgressGame(): void {
    this.signalrService.sendMessage('SendInProgressGameStatusToCaller').catch(reason => {
      console.error(reason);

      // The hub answers a missing game with a message, not an error. When the socket dropped with the
      // question on its way, the reconnection asks again: the game itself is still alive.
      if (!this.signalrService.isConnected) {
        return;
      }

      this.notificationService.showCommonError();

      if (!this.gameStatus()) {
        void this.router.navigate(['/']);
      }
    });
  }

  private buildGameInfo(): GameInfo {
    if (!this.gameStatus()) {
      return { header: '', subHeader: null, colourClass: 'red' };
    }

    if (this.isGameOver()) {
      return this.amITheWinner()
        ? { header: $localize`:@@play.win:You win!`, subHeader: null, colourClass: 'green' }
        : { header: $localize`:@@play.lose:You lose`, subHeader: null, colourClass: 'red' };
    }

    if (this.isMyTurn()) {
      return {
        header: $localize`:@@play.your_turn:Your turn!`,
        subHeader: this.amICatsPlayer()
          ? $localize`:@@play.cat_turn_info:select a cat and then move it`
          : $localize`:@@play.mouse_turn_info:move the mouse piece`,
        colourClass: 'green'
      };
    }

    return {
      header: $localize`:@@play.their_turn:Their turn`,
      subHeader: `${this.getEnemyPlayer().name} ${$localize`:@@play.is_thinking:is thinking...`}`,
      colourClass: 'red'
    };
  }

  private buildBoardSquares(): BoardSquare[][] {
    const canPlay = this.canPlay();
    const canChooseBetweenFigures = canPlay && this.getNumberOfMyFiguresThatICanMove() > 1;

    return this.chessBoard().map((row, rowIndex) =>
      row.map((chessBox, columnIndex) => ({
        chessBox,
        label: this.describeSquare(chessBox, rowIndex, columnIndex),
        isActionable:
          canPlay &&
          (chessBox.canBeNewPositionForSelectedFigure || (chessBox.canFigureBeSelected && canChooseBetweenFigures))
      }))
    );
  }

  private describeSquare(chessBox: IChessBox, rowIndex: number, columnIndex: number): string {
    const parts = [this.getSquareName(rowIndex, columnIndex), this.getFigureName(chessBox.figure)];

    if (chessBox.isFigureSelected) {
      parts.push($localize`:@@play.square_selected:selected`);
    } else if (chessBox.canFigureBeSelected) {
      parts.push($localize`:@@play.square_can_move:can move`);
    } else if (chessBox.canBeNewPositionForSelectedFigure) {
      parts.push($localize`:@@play.square_possible_move:possible move`);
    }

    return parts.join(', ');
  }

  /** Chess notation: files a-h from left to right, ranks 8-1 from top to bottom. */
  private getSquareName(rowIndex: number, columnIndex: number): string {
    return `${BOARD_COLUMN_NAMES[columnIndex]}${COMMON_CONSTANTS.PLAY_CHESS_BOARD_ROWS - rowIndex}`;
  }

  private getFigureName(figure: IFigure | null): string {
    if (!figure) {
      return $localize`:@@play.square_empty:empty`;
    }

    return figure.typeId === FigureTypeEnum.Cat
      ? $localize`:@@play.square_cat:cat`
      : $localize`:@@play.square_mouse:mouse`;
  }

  /**
   * Says out loud what sighted players see change on the board: whichever piece just moved, and
   * whose turn it is now. A reconnection resync that changes nothing stays silent.
   */
  private announceGameUpdate(previousGameStatus: IGameStatus | null, previousTurnInfoState: TurnInfoStateEnum): void {
    const gameStatus = this.gameStatus();
    if (!gameStatus) {
      return;
    }

    // A rematch starts over with every piece back home: that is a new board, not a dozen moves.
    const isNewGame =
      previousGameStatus?.gameId !== gameStatus.gameId ||
      (previousGameStatus.players.some(player => player.isWinner) && !this.isGameOver());
    const moves = isNewGame ? [] : this.describeMoves(previousGameStatus, gameStatus);
    const hasTurnInfoChanged = isNewGame || previousTurnInfoState !== this.turnInfoState();

    if (!moves.length && !hasTurnInfoChanged) {
      return;
    }

    const { header, subHeader } = this.gameInfo();
    // "Your turn!" already ends a sentence; "Their turn" needs a full stop before the subheader
    // or a screen reader runs the two together.
    const turnInfo = subHeader ? `${header}${/[.!?]$/.test(header) ? '' : '.'} ${subHeader}` : header;
    const message = [...moves, turnInfo].join('. ');

    // The end of the game is worth interrupting for; everything else waits its turn.
    this.announce(message, this.isGameOver() ? 'assertive' : 'polite');
  }

  private describeMoves(previousGameStatus: IGameStatus, gameStatus: IGameStatus): string[] {
    const previousFigures = new Map(
      previousGameStatus.players.flatMap(player => player.figures).map(figure => [figure.id, figure])
    );

    return gameStatus.players
      .flatMap(player => player.figures)
      .flatMap(figure => {
        const previousFigure = previousFigures.get(figure.id);
        if (
          !previousFigure ||
          (previousFigure.position.rowIndex === figure.position.rowIndex &&
            previousFigure.position.columnIndex === figure.position.columnIndex)
        ) {
          return [];
        }

        const from = this.getSquareName(previousFigure.position.rowIndex, previousFigure.position.columnIndex);
        const to = this.getSquareName(figure.position.rowIndex, figure.position.columnIndex);

        return [
          figure.typeId === FigureTypeEnum.Cat
            ? $localize`:@@play.announce_cat_moved:A cat moved from ${from}:from: to ${to}:to:`
            : $localize`:@@play.announce_mouse_moved:The mouse moved from ${from}:from: to ${to}:to:`
        ];
      });
  }

  private announcePossibleMoves(chessBox: IChessBox): void {
    const moves = (chessBox.figure?.canMoveToPositions ?? [])
      .map(position => this.getSquareName(position.rowIndex, position.columnIndex))
      .join(', ');

    this.announce($localize`:@@play.announce_possible_moves:Selected. Possible moves: ${moves}:moves:`);
  }

  private announce(message: string, politeness: 'polite' | 'assertive' = 'polite'): void {
    void this.liveAnnouncer.announce(message, politeness);
  }

  private getGameStatus(): IGameStatus {
    const gameStatus = this.gameStatus();
    if (!gameStatus) {
      throw new Error('Game status is not available');
    }

    return gameStatus;
  }

  /** Not while a move is on its way: a second tap on the square would send it again, and be refused. */
  private canPlay(): boolean {
    return this.isMyTurn() && !this.pendingMove();
  }

  private amICatsPlayer(): boolean {
    return this.getMyPlayer().teamId === TeamEnum.Cats;
  }

  private updateTurnInfoState(): void {
    if (this.isGameOver()) {
      this.turnInfoState.set(this.amITheWinner() ? TurnInfoStateEnum.IWon : TurnInfoStateEnum.ILost);
      return;
    }

    this.turnInfoState.set(this.isMyTurn() ? TurnInfoStateEnum.MyTurn : TurnInfoStateEnum.TheirTurn);
  }

  private alertUserIfItsTheirTurnOrGameOver(): void {
    if (!this.isMyTurn() && !this.isGameOver()) {
      this.turnAlertService.clear();
      return;
    }

    // The header already says exactly what happened ("Your turn!", "You win!"), in the
    // player's language, so it doubles as the tab title while they are away.
    this.turnAlertService.alert(this.gameInfo().header);
  }

  private updateWakeLock(): void {
    // Only worth holding the screen open while there is a live opponent to wait for.
    this.wakeLockService.setEnabled(!this.isGameOver() && !this.hasAnyPlayerLeft());
  }

  private resetSentRematchRequestIfNeeded(): void {
    if (!this.isGameOver() && this.hasSentRematchRequest()) {
      this.hasSentRematchRequest.set(false);
    }
  }

  private getFigureInPosition(rowIndex: number, columnIndex: number): IFigure | null {
    const gameStatus = this.gameStatus();
    if (!gameStatus) {
      return null;
    }

    const pendingMove = this.pendingMove();

    return (
      gameStatus.players
        .flatMap(player => player.figures)
        .find(figure => {
          const position = figure.id === pendingMove?.figureId ? pendingMove : figure.position;

          return position.rowIndex === rowIndex && position.columnIndex === columnIndex;
        }) ?? null
    );
  }

  private updateChessBoard(): void {
    const nextBoard = this.chessBoard().map((row, rowIndex) =>
      row.map((chessBox, columnIndex) => {
        const figure = this.getFigureInPosition(rowIndex, columnIndex);

        return {
          ...chessBox,
          figure,
          isFigureSelected: false,
          canFigureBeSelected:
            this.canPlay() && !!figure && this.isMyFigure(figure.id) && figure.canMoveToPositions.length > 0,
          canBeNewPositionForSelectedFigure: false
        };
      })
    );

    this.chessBoard.set(nextBoard);

    if (this.canPlay() && this.getNumberOfMyFiguresThatICanMove() === 1) {
      const onlyFigureThatICanMove = this.getMyPlayer().figures.find(figure => figure.canMoveToPositions.length > 0);
      if (onlyFigureThatICanMove) {
        this.applySelection(
          nextBoard[onlyFigureThatICanMove.position.rowIndex][onlyFigureThatICanMove.position.columnIndex]
        );
      }
    }
  }

  private applySelection(selectedChessBox: IChessBox | null): void {
    const selectedFigureId = selectedChessBox?.figure?.id ?? null;
    const allowedMoves = selectedChessBox?.figure?.canMoveToPositions ?? [];
    let selectedBoxInNextBoard: IChessBox | null = null;

    const nextBoard = this.chessBoard().map((row, rowIndex) =>
      row.map((chessBox, columnIndex) => {
        const isSelected = selectedFigureId !== null && chessBox.figure?.id === selectedFigureId;
        const nextChessBox = {
          ...chessBox,
          isFigureSelected: isSelected,
          canBeNewPositionForSelectedFigure: allowedMoves.some(
            position => position.rowIndex === rowIndex && position.columnIndex === columnIndex
          )
        };

        if (isSelected) {
          selectedBoxInNextBoard = nextChessBox;
        }

        return nextChessBox;
      })
    );

    if (selectedFigureId !== null) {
      allowedMoves.forEach(position => {
        nextBoard[position.rowIndex][position.columnIndex] = {
          ...nextBoard[position.rowIndex][position.columnIndex],
          canBeNewPositionForSelectedFigure: true
        };
      });
    }

    this.chessBoard.set(nextBoard);
    this.chessBoxCurrentlySelected.set(selectedBoxInNextBoard);
  }

  private getNumberOfMyFiguresThatICanMove(): number {
    return this.getMyPlayer().figures.filter(figure => figure.canMoveToPositions.length > 0).length;
  }

  private isMyFigure(figureId: number): boolean {
    return this.getMyPlayer().figures.some(figure => figure.id === figureId);
  }

  private moveCurrentlySelectedFigure(rowIndex: number, columnIndex: number): void {
    const selectedFigure = this.chessBoxCurrentlySelected()?.figure;
    if (!selectedFigure) {
      return;
    }

    // The hub itself listed this square as one the piece can move to, so the board does not wait a round
    // trip to show it there. Whose turn it is, and whether that won the game, stays for the hub to say.
    const move = { figureId: selectedFigure.id, rowIndex, columnIndex };
    this.showPendingMove(move);

    this.signalrService.sendMessage('Move', move).catch(reason => {
      console.error(reason);

      // Taking the move back could be wrong. The reconnection brings a status, and that one knows.
      if (!this.signalrService.isConnected) {
        this.pendingMove.set({ ...move, isAnswerLost: true });
        return;
      }

      this.showPendingMove(null);
      this.notificationService.showCommonError();
    });
  }

  private hasPendingMoveBeenMade(gameStatus: IGameStatus): boolean {
    const move = this.pendingMove();

    return gameStatus.players
      .flatMap(player => player.figures)
      .some(
        ({ id, position }) =>
          id === move?.figureId && position.rowIndex === move.rowIndex && position.columnIndex === move.columnIndex
      );
  }

  private showPendingMove(move: PendingMove | null): void {
    this.pendingMove.set(move);
    this.chessBoxCurrentlySelected.set(null);
    this.updateChessBoard();
  }
}
