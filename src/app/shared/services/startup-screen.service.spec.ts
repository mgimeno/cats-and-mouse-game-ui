import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import axe from 'axe-core';

import indexHtml from 'src/index.html' with { loader: 'text' };
import { LoaderComponent } from '../components/loader/loader.component';
import { StartupScreenService } from './startup-screen.service';

describe('StartupScreenService', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
    document.body.innerHTML = new DOMParser().parseFromString(indexHtml, 'text/html').body.innerHTML;
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    document.body.innerHTML = '';
  });

  it('uncovers the app and lets the player into it', () => {
    const service = TestBed.inject(StartupScreenService);
    expect(service.visible()).toBe(true);
    expect(document.querySelector('app-root')?.hasAttribute('inert')).toBe(true);

    service.dismiss();

    expect(service.visible()).toBe(false);
    expect(document.getElementById('startup-screen')).toBeNull();
    expect(document.querySelector('app-root')?.hasAttribute('inert')).toBe(false);
  });

  it('is not up when the page has no such screen', () => {
    document.body.innerHTML = '<app-root></app-root>';

    expect(TestBed.inject(StartupScreenService).visible()).toBe(false);
  });

  it('shows the same loader as LoaderComponent, whose markup index.html has to repeat', () => {
    const fixture = TestBed.createComponent(LoaderComponent);
    fixture.detectChanges();

    const component = (fixture.nativeElement as HTMLElement).querySelector('.loader');
    const startupScreen = document.querySelector('#startup-screen .loader-container > .loader');

    expect(component).not.toBeNull();
    expect(outline(startupScreen)).toEqual(outline(component));
  });

  it('has the title that polyfills.ts fills in, and no accessibility violations once it has', async () => {
    const title = document.querySelector('#startup-screen > #startup-screen-title');
    expect(title).not.toBeNull();
    (title as HTMLElement).textContent = 'Connecting to server';

    const { violations } = await axe.run(document.getElementById('startup-screen'), {
      rules: { 'color-contrast': { enabled: false }, region: { enabled: false } }
    });

    expect(violations).toEqual([]);
  });

  /** What the markup amounts to, whatever the whitespace, the comments and the order of the attributes. */
  function outline(element: Element | null): object | null {
    return (
      element && {
        tag: element.tagName,
        attributes: Object.fromEntries(Array.from(element.attributes, ({ name, value }) => [name, value])),
        children: Array.from(element.children, outline)
      }
    );
  }
});
