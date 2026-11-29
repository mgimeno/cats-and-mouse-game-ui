import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { ChessBoxColorEnum } from '../../../shared/enums/chess-box-color.enum';
import { FigureTypeEnum } from '../../../shared/enums/figure-type.enum';
import { type IChessBox } from '../../../shared/interfaces/chess-box.interface';

/**
 * Paints one square. Purely visual: the play board wraps it in a grid cell and a button that
 * carry its accessible name, and the home logo board is hidden from assistive technology.
 */
@Component({
  selector: 'app-chess-box',
  templateUrl: './chess-box.component.html',
  styleUrl: './chess-box.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ChessBoxComponent {
  readonly chessBox = input.required<IChessBox>();

  readonly figureTypeEnum = FigureTypeEnum;
  readonly chessBoxColorEnum = ChessBoxColorEnum;

  hasFigureOfType(figureType: FigureTypeEnum): boolean {
    return this.chessBox().figure?.typeId === figureType;
  }
}
