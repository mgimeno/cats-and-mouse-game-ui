import { DOCUMENT, Injectable, inject, signal } from '@angular/core';

/**
 * The "Connecting to server" screen that index.html carries, painted while the bundle is still
 * downloading.
 *
 * It is a sibling of the app rather than its initial content, which Angular throws away as it starts:
 * it has to stay up until there is a page worth uncovering. The app underneath is `inert` meanwhile,
 * because covering it hides it from the eye but not from the Tab key or a screen reader.
 */
@Injectable({
  providedIn: 'root'
})
export class StartupScreenService {
  private readonly document = inject(DOCUMENT);
  private readonly visibleSignal = signal(this.findElement() !== null);

  readonly visible = this.visibleSignal.asReadonly();

  /** Uncovers the app, for good: a connection that drops later has a dialog of its own. */
  dismiss(): void {
    this.findElement()?.remove();
    this.document.querySelector('app-root')?.removeAttribute('inert');
    this.visibleSignal.set(false);
  }

  private findElement(): HTMLElement | null {
    return this.document.getElementById('startup-screen');
  }
}
