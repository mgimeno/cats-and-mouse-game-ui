import { DestroyRef, Injector, afterNextRender, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatDialog } from '@angular/material/dialog';
import { NavigationEnd, Router } from '@angular/router';
import { filter, take } from 'rxjs';

/**
 * Single-page navigation does not move focus, so a keyboard or screen reader user is left on the
 * link they pressed (or on nothing, if it was removed) while the page changes under them. After a
 * navigation, this moves focus to the new view's `<h1>`, as the Angular accessibility guide
 * recommends, unless the view already placed focus inside `<main>` itself (an autofocused
 * field, say).
 *
 * Navigations the app makes on its own before the user has done anything (the first load,
 * restoring saved state into the URL) leave focus alone, so a fresh page still starts at the top
 * with the skip link.
 *
 * Call from an injection context, e.g. the root component's constructor.
 */
export function focusMainHeadingOnNavigation(mainElementId: string): void {
  const router = inject(Router);
  const dialog = inject(MatDialog);
  const injector = inject(Injector);
  const destroyRef = inject(DestroyRef);

  let hasUserInteracted = false;
  const markInteraction = (): void => {
    hasUserInteracted = true;
    document.removeEventListener('pointerdown', markInteraction, true);
    document.removeEventListener('keydown', markInteraction, true);
  };

  document.addEventListener('pointerdown', markInteraction, true);
  document.addEventListener('keydown', markInteraction, true);
  destroyRef.onDestroy(markInteraction);

  router.events
    .pipe(
      filter(event => event instanceof NavigationEnd),
      filter(() => hasUserInteracted),
      takeUntilDestroyed(destroyRef)
    )
    .subscribe(() => {
      // A dialog that is still closing restores focus when it is gone; wait for that first.
      if (dialog.openDialogs.length) {
        dialog.afterAllClosed.pipe(take(1), takeUntilDestroyed(destroyRef)).subscribe(() => {
          setTimeout(() => focusMainHeading(mainElementId));
        });
        return;
      }

      afterNextRender(() => focusMainHeading(mainElementId), { injector });
    });
}

function focusMainHeading(mainElementId: string): void {
  const main = document.getElementById(mainElementId);
  const activeElement = document.activeElement;

  if (!main || (activeElement && activeElement !== main && main.contains(activeElement))) {
    return;
  }

  const target = main.querySelector<HTMLElement>('h1') ?? main;

  // Focusable from script only: it must not become a Tab stop.
  if (!target.hasAttribute('tabindex')) {
    target.setAttribute('tabindex', '-1');
  }

  target.focus({ preventScroll: true });
}
