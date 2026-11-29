import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * Decorative "cat chasing a mouse" spinner.
 *
 * The animation itself is hidden from assistive technology; a polite status region carries
 * `label` instead, so a screen reader user hears that something is in progress rather than
 * nothing at all.
 */
@Component({
  selector: 'app-loader',
  templateUrl: './loader.component.html',
  styleUrls: ['./loader.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class LoaderComponent {
  readonly label = input($localize`:@@loader.loading:Loading…`);
}
