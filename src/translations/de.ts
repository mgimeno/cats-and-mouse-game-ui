import { type TranslationMap } from './translation-map';

export const deTranslations: TranslationMap = {
  'index.title': 'Katz und Maus. Mehrspieler-Spiel',
  'index.meta_description': 'Spiele Katz und Maus kostenlos auf einem Schachbrett. Spiele online mit Freunden.',
  'index.meta_og_description': 'Spiele Katz und Maus kostenlos mit Freunden',

  'home.title': 'KATZ & MAUS',
  'home.description': 'Spiele Katz und Maus online',
  'home.create_game': 'Partie erstellen',
  'home.how_to_play': 'Spielregeln',
  'home.language': 'Sprache',
  'home.join_game_description': 'Einer Partie beitreten',
  'home.no_games_available': '0 verfügbare Partien',
  'home.game_does_not_exist': 'Diese Partie existiert nicht',
  'home.table.player': 'Spieler',
  'home.table.join': 'Beitreten',

  'loading_dialog.connecting': 'Verbindung zum Server wird hergestellt',
  'loading_dialog.loading': 'Wird geladen...',

  'select-language.select': 'Sprache auswählen',

  'play.win': 'Du hast gewonnen!',
  'play.lose': 'Du hast verloren',
  'play.your_turn': 'Du bist dran!',
  'play.cat_turn_info': 'Wähle eine Katze aus und bewege sie',
  'play.mouse_turn_info': 'Bewege die Maus',
  'play.their_turn': 'Der Gegner ist dran',
  'play.is_thinking': 'denkt nach...',
  'play.how_to_play': 'Spielregeln',
  'play.exit': 'beenden',
  'play.surrender': 'aufgeben',
  'play.surrender_question': 'Aufgeben?',
  'play.rematch': 'Revanche',
  'play.rematch_awaiting': 'Warten',

  'join.title': 'Partie beitreten',
  'join.name': 'Dein Name',
  'join.start_game': 'Starten',

  'create.title': 'Partie erstellen',
  'create.name': 'Dein Name',
  'create.create_game': 'Partie erstellen',
  'create.awaiting_title': 'Warten auf einen zweiten Spieler',
  'create.game_expired': 'Deine Partie ist abgelaufen. Bitte erstelle eine neue',
  'create.share_link_description': 'Teile diesen Link, damit jemand deiner Partie beitreten kann',
  'create.share_link': 'Link teilen',
  'create.link_copied': 'Link kopiert',

  'how_to_play.title': 'Spielregeln',
  'how_to_play-introduction_title': 'Einführung',
  'how_to_play-introduction_text_1': 'Katz und Maus wird auf einem Schachbrett gespielt.',
  'how_to_play-introduction_text_2':
    'Es werden 5 Spielsteine verwendet: 1 weißer für die Maus und 4 schwarze für die Katzen.',
  'how_to_play-moving_title': 'Wie werden die Spielsteine bewegt?',
  'how_to_play-moving_text':
    'Alle Spielsteine ziehen diagonal auf den schwarzen Feldern. Die Maus darf rückwärts ziehen, die Katzen nicht.',
  'how_to_play-goal_title': 'Was ist das Ziel?',
  'how_to_play-goal_text':
    'Die Maus muss die letzte Reihe des Bretts erreichen. Die Katzen müssen die Maus so einkesseln, dass sie keinen Zug mehr machen kann.',
  'how_to_play-accept_button': 'Verstanden!',

  'chat.chat': 'Chat',
  'chat.send': 'Senden',
  'chat.send_placeholder': 'Nachricht schreiben...',
  'chat.player_has_left': 'hat die Partie verlassen',
  'chat.player_wants_rematch': 'möchte eine Revanche',
  'chat.player_has_surrendered': 'hat aufgegeben',
  'chat.player_has_disconnected': 'wurde getrennt',
  'chat.player_has_reconnected': 'ist wieder verbunden',

  'select_team.select': 'Wähle dein Team',
  'select_team.cats': 'Katzen',
  'select_team.mouse': 'Maus',
  'select_team.opponent': 'Gegner',

  'button.cancel': 'Abbrechen',
  'button.yes': 'Ja',

  'error.missing_name': 'Gib deinen Namen ein',
  'error.missing_team': 'Wähle dein Team',
  'error.error_ocurred': 'Ein Fehler ist aufgetreten',

  'loader.loading': 'Wird geladen…',
  'play.board_label': 'Spielbrett',
  'play.board_instructions':
    'Mit den Pfeiltasten bewegst du dich zwischen den Feldern. Drücke Enter oder die Leertaste auf einer deiner Figuren, um sie auszuwählen, und dann auf einem mit einem Punkt markierten Feld, um sie dorthin zu ziehen. Mit Escape brichst du die Auswahl ab.',
  'play.square_cat': 'Katze',
  'play.square_mouse': 'Maus',
  'play.square_empty': 'leer',
  'play.square_selected': 'ausgewählt',
  'play.square_can_move': 'kann ziehen',
  'play.square_possible_move': 'möglicher Zug',
  'play.announce_selection_cancelled': 'Auswahl aufgehoben',
  'play.announce_cat_moved': 'Eine Katze ist von {$from} nach {$to} gezogen',
  'play.announce_mouse_moved': 'Die Maus ist von {$from} nach {$to} gezogen',
  'play.announce_possible_moves': 'Ausgewählt. Mögliche Züge: {$moves}',
  'select_team.teams': 'Teams',
  'chat.message_label': 'Chatnachricht'
};
