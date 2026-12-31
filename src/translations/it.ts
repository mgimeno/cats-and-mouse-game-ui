import { type TranslationMap } from './translation-map';

export const itTranslations: TranslationMap = {
  'index.title': 'Gatti e Topo. Gioco multigiocatore',
  'index.meta_description': 'Gioca gratis a Gatti e Topo su una scacchiera. Gioca online con gli amici.',
  'index.meta_og_description': 'Gioca gratis a Gatti e Topo con gli amici',

  'home.title': 'MICI E TOPO',
  'home.description': 'Gioca a Gatti e Topo online',
  'home.create_game': 'Crea partita',
  'home.how_to_play': 'Come giocare',
  'home.language': 'Lingua',
  'home.join_game_description': 'Unisciti a una partita',
  'home.no_games_available': '0 partite disponibili',
  'home.game_does_not_exist': 'La partita non esiste',
  'home.table.player': 'Giocatore',
  'home.table.join': 'Entra',

  'loading_dialog.connecting': 'Connessione al server',
  'loading_dialog.loading': 'Caricamento...',

  'select-language.select': 'Seleziona una lingua',

  'play.win': 'Hai vinto!',
  'play.lose': 'Hai perso',
  'play.your_turn': 'Tocca a te!',
  'play.cat_turn_info': 'Seleziona un gatto e muovilo',
  'play.mouse_turn_info': 'Muovi il topo',
  'play.their_turn': 'Turno dell’avversario',
  'play.is_thinking': 'sta pensando...',
  'play.how_to_play': 'come giocare',
  'play.exit': 'esci',
  'play.surrender': 'arrenditi',
  'play.surrender_question': 'Vuoi arrenderti?',
  'play.rematch': 'rivincita',
  'play.rematch_awaiting': 'In attesa',

  'join.title': 'Entra in una partita',
  'join.name': 'Il tuo nome',
  'join.start_game': 'Inizia',

  'create.title': 'Crea partita',
  'create.name': 'Il tuo nome',
  'create.create_game': 'Crea partita',
  'create.awaiting_title': 'In attesa di un altro giocatore',
  'create.game_expired': 'La tua partita è scaduta. Creane una nuova',
  'create.share_link_description': 'Condividi questo link per invitare qualcuno alla tua partita',
  'create.share_link': 'Condividi link',
  'create.link_copied': 'Link copiato',

  'how_to_play.title': 'Come giocare',
  'how_to_play-introduction_title': 'Introduzione',
  'how_to_play-introduction_text_1': 'Il gioco Gatti e Topo si gioca su una scacchiera.',
  'how_to_play-introduction_text_2':
    'Si usano 5 pedine: 1 bianca per rappresentare il topo e 4 nere per rappresentare i gatti.',
  'how_to_play-moving_title': 'Come si muovono le pedine?',
  'how_to_play-moving_text':
    'Tutte le pedine si muovono in diagonale sulle caselle nere. Il topo può muoversi all’indietro, i gatti no.',
  'how_to_play-goal_title': 'Qual è l’obiettivo?',
  'how_to_play-goal_text':
    'Il topo deve raggiungere l’ultima fila della scacchiera, mentre i gatti devono intrappolarlo in modo che non possa fare alcuna mossa.',
  'how_to_play-accept_button': 'Capito!',

  'chat.chat': 'Chat',
  'chat.send': 'Invia',
  'chat.send_placeholder': 'Scrivi un messaggio...',
  'chat.player_has_left': 'ha lasciato la partita',
  'chat.player_wants_rematch': 'vuole una rivincita',
  'chat.player_has_surrendered': 'si è arreso',
  'chat.player_has_disconnected': 'è offline',
  'chat.player_has_reconnected': 'è di nuovo online',

  'select_team.select': 'Scegli la tua squadra',
  'select_team.cats': 'gatti',
  'select_team.mouse': 'topo',
  'select_team.opponent': 'avversario',

  'button.cancel': 'Annulla',
  'button.yes': 'Sì',

  'error.missing_name': 'Inserisci il tuo nome',
  'error.missing_team': 'Scegli la tua squadra',
  'error.error_ocurred': 'Si è verificato un errore',

  'loader.loading': 'Caricamento…',
  'play.board_label': 'Scacchiera di gioco',
  'play.board_instructions':
    'Usa le frecce per spostarti tra le caselle. Premi Invio o Spazio su uno dei tuoi pezzi per selezionarlo, poi su una casella segnata con un punto per spostarlo lì. Premi Esc per annullare la selezione.',
  'play.square_cat': 'gatto',
  'play.square_mouse': 'topo',
  'play.square_empty': 'vuota',
  'play.square_selected': 'selezionato',
  'play.square_can_move': 'può muoversi',
  'play.square_possible_move': 'mossa possibile',
  'play.announce_selection_cancelled': 'Selezione annullata',
  'play.announce_cat_moved': 'Un gatto si è spostato da {$from} a {$to}',
  'play.announce_mouse_moved': 'Il topo si è spostato da {$from} a {$to}',
  'play.announce_possible_moves': 'Selezionato. Mosse possibili: {$moves}',
  'select_team.teams': 'Squadre',
  'chat.message_label': 'Messaggio della chat'
};
