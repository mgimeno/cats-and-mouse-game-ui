import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * Decorative "cat chasing a mouse" spinner.
 *
 * The animation itself is hidden from assistive technology; a polite status region carries
 * `label` instead, so a screen reader user hears that something is in progress rather than
 * nothing at all.
 *
 * Its styles are global (src/styles/_loader.scss), since index.html repeats this markup on the startup
 * screen. startup-screen.service.spec.ts fails if the two ever differ.
 */
@Component({
  selector: 'app-loader',
  templateUrl: './loader.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class LoaderComponent {
  readonly label = input($localize`:@@loader.loading:Loading…`);
}
