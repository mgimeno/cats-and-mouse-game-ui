import {
  ChangeDetectionStrategy,
  Component,
  type ElementRef,
  effect,
  input,
  signal,
  viewChildren
} from '@angular/core';
import { type FormControl, type FormGroup, ReactiveFormsModule } from '@angular/forms';

import { TeamEnum } from '../../enums/team.enum';
import { type IGameListItem } from '../../interfaces/game-list-item.interface';

export interface TeamFormControls {
  userName: FormControl<string | null>;
  teamId: FormControl<TeamEnum | null>;
  gamePassword: FormControl<string | null>;
}

interface TeamOption {
  value: TeamEnum;
  label: string;
  figureClass: 'cat-figure' | 'mouse-figure';
}

let nextUniqueId = 0;

@Component({
  selector: 'app-team-select',
  imports: [ReactiveFormsModule],
  templateUrl: './team-select.component.html',
  styleUrls: ['./team-select.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class TeamSelectComponent {
  readonly formGroup = input.required<FormGroup<TeamFormControls>>();
  readonly game = input<IGameListItem | null>(null);
  /** Set by the parent form once it has been submitted, so the error does not shout up front. */
  readonly showRequiredError = input(false);
  readonly formValueVersion = signal(0);

  readonly teamEnum = TeamEnum;
  readonly catsText = $localize`:@@select_team.cats:cats`;
  readonly mouseText = $localize`:@@select_team.mouse:mouse`;
  readonly opponentText = $localize`:@@select_team.opponent:opponent`;
  readonly teamOptions: readonly TeamOption[] = [
    { value: TeamEnum.Cats, label: this.catsText, figureClass: 'cat-figure' },
    { value: TeamEnum.Mouse, label: this.mouseText, figureClass: 'mouse-figure' }
  ];

  readonly radioGroupName = `team-select-${nextUniqueId}`;
  readonly errorId = `team-select-error-${nextUniqueId++}`;

  private readonly teamRadios = viewChildren<ElementRef<HTMLInputElement>>('teamRadio');

  readonly formValueChangesEffect = effect(onCleanup => {
    const subscription = this.formGroup().valueChanges.subscribe(() => {
      this.formValueVersion.update(version => version + 1);
    });

    onCleanup(() => subscription.unsubscribe());
  });

  getTeamName(teamEnum: TeamEnum): string {
    this.formValueVersion();

    const game = this.game();
    const formGroup = this.formGroup();

    if (game) {
      return game.teamId === teamEnum ? game.userName : (formGroup.controls.userName.value ?? '');
    }

    if (formGroup.controls.teamId.value === null) {
      return teamEnum === TeamEnum.Cats ? this.catsText : this.mouseText;
    }

    return formGroup.controls.teamId.value === teamEnum ? (formGroup.controls.userName.value ?? '') : this.opponentText;
  }

  isMyTeamSelected(teamEnum: TeamEnum): boolean {
    this.formValueVersion();

    const selectedTeamId = this.formGroup().controls.teamId.value;
    return selectedTeamId !== null && selectedTeamId === teamEnum;
  }

  isOpponentTeamSelected(teamEnum: TeamEnum): boolean {
    this.formValueVersion();

    const selectedTeamId = this.formGroup().controls.teamId.value;
    return selectedTeamId !== null && selectedTeamId !== teamEnum;
  }

  canSelectTeam(): boolean {
    return this.game() == null;
  }

  /** Moves focus into the group, e.g. when the form is submitted without a team. */
  focus(): void {
    this.teamRadios()[0]?.nativeElement.focus();
  }
}
