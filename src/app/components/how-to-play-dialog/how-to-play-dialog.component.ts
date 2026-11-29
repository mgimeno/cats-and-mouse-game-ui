import { hasModifierKey } from '@angular/cdk/keycodes';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { filter } from 'rxjs';

@Component({
  imports: [MatButtonModule, MatDialogModule],
  templateUrl: './how-to-play-dialog.component.html',
  styleUrls: ['./how-to-play-dialog.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class HowToPlayDialogComponent {
  private readonly dialogRef = inject(MatDialogRef<HowToPlayDialogComponent>);

  constructor() {
    // Read-only content: Escape closes it like the "Got it!" button does.
    this.dialogRef
      .keydownEvents()
      .pipe(
        filter(event => event.key === 'Escape' && !hasModifierKey(event)),
        takeUntilDestroyed()
      )
      .subscribe(event => {
        event.preventDefault();
        this.onClose();
      });
  }

  onClose(): void {
    this.dialogRef.close();
  }
}
