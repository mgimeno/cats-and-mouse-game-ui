import { type TranslationMap } from './translation-map';

export const esTranslations: TranslationMap = {
  'index.title': 'El Gato y el Ratón. Juego multijugador',
  'index.meta_description':
    'Juega gratis al juego del Gato y el Ratón en un tablero de ajedrez. Juega online con amigos.',
  'index.meta_og_description': 'Juega gratis al Gato y el Ratón con amigos',

  'home.title': 'GATO Y RATÓN',
  'home.description': 'Juega al gato y el ratón online',
  'home.create_game': 'Crear partida',
  'home.how_to_play': 'Cómo jugar',
  'home.language': 'Idioma',
  'home.join_game_description': 'Unirse a una partida',
  'home.no_games_available': '0 partidas disponibles',
  'home.game_does_not_exist': 'La partida no existe',
  'home.table.player': 'Jugador',
  'home.table.join': 'Entrar',

  'loading_dialog.connecting': 'Conectando al servidor',
  'loading_dialog.loading': 'Cargando...',

  'select-language.select': 'Selecciona un idioma',

  'play.win': '¡Ganaste!',
  'play.lose': 'Perdiste',
  'play.your_turn': '¡Tu turno!',
  'play.cat_turn_info': 'Selecciona un gato y muévelo',
  'play.mouse_turn_info': 'Mueve el ratón',
  'play.their_turn': 'Turno del oponente',
  'play.is_thinking': 'está pensando...',
  'play.how_to_play': 'cómo jugar',
  'play.exit': 'salir',
  'play.surrender': 'rendirse',
  'play.surrender_question': '¿Te rindes?',
  'play.rematch': 'revancha',
  'play.rematch_awaiting': 'Esperando',

  'join.title': 'Entrar a una partida',
  'join.name': 'Tu nombre',
  'join.start_game': 'Empezar',

  'create.title': 'Crear partida',
  'create.name': 'Tu nombre',
  'create.create_game': 'Crear partida',
  'create.awaiting_title': 'Esperando a otro jugador',
  'create.game_expired': 'Tu partida ha caducado. Crea una nueva',
  'create.share_link_description': 'Comparte este enlace para que se unan a tu partida',
  'create.share_link': 'Compartir enlace',
  'create.link_copied': 'Enlace copiado',

  'how_to_play.title': 'Cómo jugar',
  'how_to_play-introduction_title': 'Introducción',
  'how_to_play-introduction_text_1': 'Al Gato y el Ratón se juega en un tablero de ajedrez.',
  'how_to_play-introduction_text_2':
    'Se usan 5 piezas: 1 blanca para representar al ratón y 4 negras para representar a los gatos.',
  'how_to_play-moving_title': '¿Cómo se mueven las piezas?',
  'how_to_play-moving_text':
    'Todas las piezas se mueven en diagonal sobre las casillas negras. El ratón puede moverse hacia atrás, pero los gatos no.',
  'how_to_play-goal_title': '¿Cuál es el objetivo?',
  'how_to_play-goal_text':
    'El ratón debe alcanzar la última fila del tablero, mientras que los gatos deben arrinconarlo para que no pueda hacer ningún movimiento.',
  'how_to_play-accept_button': '¡Entendido!',

  'chat.chat': 'Chat',
  'chat.send': 'Enviar',
  'chat.send_placeholder': 'Envía un mensaje...',
  'chat.player_has_left': 'ha dejado la partida',
  'chat.player_wants_rematch': 'quiere la revancha',
  'chat.player_has_surrendered': 'se ha rendido',
  'chat.player_has_disconnected': 'se ha desconectado',
  'chat.player_has_reconnected': 'se ha reconectado',

  'select_team.select': 'Elige tu equipo',
  'select_team.cats': 'gatos',
  'select_team.mouse': 'ratón',
  'select_team.opponent': 'oponente',

  'button.cancel': 'Cancelar',
  'button.yes': 'Sí',

  'error.missing_name': 'Escribe tu nombre',
  'error.missing_team': 'Elige tu equipo',
  'error.error_ocurred': 'Ha ocurrido un error',

  'loader.loading': 'Cargando…',
  'play.board_label': 'Tablero de juego',
  'play.board_instructions':
    'Usa las flechas para moverte entre las casillas. Pulsa Intro o Espacio sobre una de tus piezas para seleccionarla y luego sobre una casilla marcada con un punto para moverla allí. Pulsa Escape para cancelar la selección.',
  'play.square_cat': 'gato',
  'play.square_mouse': 'ratón',
  'play.square_empty': 'vacía',
  'play.square_selected': 'seleccionada',
  'play.square_can_move': 'puede moverse',
  'play.square_possible_move': 'movimiento posible',
  'play.announce_selection_cancelled': 'Selección cancelada',
  'play.announce_cat_moved': 'Un gato se ha movido de {$from} a {$to}',
  'play.announce_mouse_moved': 'El ratón se ha movido de {$from} a {$to}',
  'play.announce_possible_moves': 'Seleccionada. Movimientos posibles: {$moves}',
  'select_team.teams': 'Equipos',
  'chat.message_label': 'Mensaje del chat'
};
