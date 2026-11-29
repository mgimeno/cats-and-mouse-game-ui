import { Injectable, inject } from '@angular/core';
import { type AriaLivePoliteness } from '@angular/cdk/a11y';
import { MatSnackBar, type MatSnackBarConfig } from '@angular/material/snack-bar';

import { COMMON_CONSTANTS } from '../constants/common';

@Injectable({
  providedIn: 'root'
})
export class NotificationService {
  private readonly snackBar = inject(MatSnackBar);

  showSuccess(text: string): void {
    this.open(text, 'success', COMMON_CONSTANTS.NOTIFICATION_DURATION_MILLISECONS, 'polite');
  }

  showCommonError(): void {
    this.showError();
  }

  showError(text?: string): void {
    this.open(
      text ?? $localize`:@@error.error_ocurred:An error has ocurred`,
      'error',
      COMMON_CONSTANTS.NOTIFICATION_ERROR_DURATION_MILLISECONS,
      // Something the player tried did not happen: worth interrupting for.
      'assertive'
    );
  }

  showWarning(text: string): void {
    this.open(text, 'warning', COMMON_CONSTANTS.NOTIFICATION_DURATION_MILLISECONS, 'polite');
  }

  showInfo(text: string): void {
    this.open(text, 'info', COMMON_CONSTANTS.NOTIFICATION_INFO_DURATION_MILLISECONS, 'polite');
  }

  private open(text: string, panelClass: string, duration: number, politeness: AriaLivePoliteness): void {
    const config: MatSnackBarConfig = {
      duration,
      politeness,
      panelClass: [panelClass]
    };

    this.snackBar.open(text, undefined, config);
  }
}
