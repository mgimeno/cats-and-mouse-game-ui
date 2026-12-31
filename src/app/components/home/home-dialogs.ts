/**
 * Everything the lobby only needs once a button is pressed, as a single chunk. These dialogs bring in
 * the whole forms stack, which every visitor would otherwise download before seeing the lobby.
 */
export { MatBottomSheet } from '@angular/material/bottom-sheet';
export { CreateGameDialogComponent } from '../game/create-game-dialog/create-game-dialog.component';
export { JoinGameDialogComponent } from '../game/join-game-dialog/join-game-dialog.component';
export { HowToPlayDialogComponent } from '../how-to-play-dialog/how-to-play-dialog.component';
export { SelectLanguageComponent } from '../select-language/select-language.component';
