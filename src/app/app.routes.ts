import { type Routes } from '@angular/router';

import { HomeComponent } from './components/home/home.component';

export const routes: Routes = [
  // Not lazy: it is the first screen of nearly every visit, and as a chunk it could only start to
  // download once the main bundle had run.
  { path: '', component: HomeComponent },
  {
    path: 'play',
    loadComponent: () =>
      import('./components/game/play-game/play-game.component').then(component => component.PlayGameComponent),
    data: { preload: true, preloadPriority: 10 }
  },
  { path: '**', redirectTo: '' }
];
