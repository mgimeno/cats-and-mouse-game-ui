import { type TranslationMap } from './translation-map';

export const ptTranslations: TranslationMap = {
  'index.title': 'Gato e Rato. Jogo multijogador',
  'index.meta_description': 'Joga grátis ao Gato e Rato num tabuleiro de xadrez. Joga online com amigos.',
  'index.meta_og_description': 'Joga grátis ao Gato e Rato com amigos',

  'home.title': 'GATO E RATO',
  'home.description': 'Joga ao Gato e Rato online',
  'home.create_game': 'Criar partida',
  'home.how_to_play': 'Como jogar',
  'home.language': 'Idioma',
  'home.join_game_description': 'Juntar-se a uma partida',
  'home.no_games_available': '0 partidas disponíveis',
  'home.game_does_not_exist': 'A partida não existe',
  'home.table.player': 'Jogador',
  'home.table.join': 'Entrar',

  'loading_dialog.connecting': 'A ligar ao servidor',
  'loading_dialog.loading': 'A carregar...',

  'select-language.select': 'Seleciona um idioma',

  'play.win': 'Ganhaste!',
  'play.lose': 'Perdeste',
  'play.your_turn': 'É a tua vez!',
  'play.cat_turn_info': 'Seleciona um gato e move-o',
  'play.mouse_turn_info': 'Move o rato',
  'play.their_turn': 'Vez do adversário',
  'play.is_thinking': 'está a pensar...',
  'play.how_to_play': 'como jogar',
  'play.exit': 'sair',
  'play.surrender': 'desistir',
  'play.surrender_question': 'Queres desistir?',
  'play.rematch': 'desforra',
  'play.rematch_awaiting': 'À espera',

  'join.title': 'Entrar numa partida',
  'join.name': 'O teu nome',
  'join.start_game': 'Começar',

  'create.title': 'Criar partida',
  'create.name': 'O teu nome',
  'create.create_game': 'Criar partida',
  'create.awaiting_title': 'À espera de outro jogador',
  'create.game_expired': 'A tua partida expirou. Cria uma nova',
  'create.share_link_description': 'Partilha esta ligação para alguém entrar na tua partida',
  'create.share_link': 'Partilhar ligação',
  'create.link_copied': 'Ligação copiada',

  'how_to_play.title': 'Como jogar',
  'how_to_play-introduction_title': 'Introdução',
  'how_to_play-introduction_text_1': 'O jogo Gato e Rato joga-se num tabuleiro de xadrez.',
  'how_to_play-introduction_text_2':
    'São usadas 5 peças: 1 branca para representar o rato e 4 pretas para representar os gatos.',
  'how_to_play-moving_title': 'Como se movem as peças?',
  'how_to_play-moving_text':
    'Todas as peças se movem na diagonal pelas casas pretas. O rato pode mover-se para trás, mas os gatos não.',
  'how_to_play-goal_title': 'Qual é o objetivo?',
  'how_to_play-goal_text':
    'O rato deve chegar à última fila do tabuleiro, enquanto os gatos devem encurralá-lo para que não consiga fazer nenhum movimento.',
  'how_to_play-accept_button': 'Entendido!',

  'chat.chat': 'Chat',
  'chat.send': 'Enviar',
  'chat.send_placeholder': 'Escreve uma mensagem...',
  'chat.player_has_left': 'saiu da partida',
  'chat.player_wants_rematch': 'quer uma desforra',
  'chat.player_has_surrendered': 'desistiu',
  'chat.player_has_disconnected': 'ficou offline',
  'chat.player_has_reconnected': 'voltou a ficar online',

  'select_team.select': 'Escolhe a tua equipa',
  'select_team.cats': 'gatos',
  'select_team.mouse': 'rato',
  'select_team.opponent': 'adversário',

  'button.cancel': 'Cancelar',
  'button.yes': 'Sim',

  'error.missing_name': 'Escreve o teu nome',
  'error.missing_team': 'Escolhe a tua equipa',
  'error.error_ocurred': 'Ocorreu um erro',

  'loader.loading': 'A carregar…',
  'play.board_label': 'Tabuleiro de jogo',
  'play.board_instructions':
    'Usa as setas para te deslocares entre as casas. Prime Enter ou Espaço sobre uma das tuas peças para a selecionar e depois sobre uma casa marcada com um ponto para a mover para lá. Prime Escape para cancelar a seleção.',
  'play.square_cat': 'gato',
  'play.square_mouse': 'rato',
  'play.square_empty': 'vazia',
  'play.square_selected': 'selecionada',
  'play.square_can_move': 'pode mover-se',
  'play.square_possible_move': 'jogada possível',
  'play.announce_selection_cancelled': 'Seleção cancelada',
  'play.announce_cat_moved': 'Um gato moveu-se de {$from} para {$to}',
  'play.announce_mouse_moved': 'O rato moveu-se de {$from} para {$to}',
  'play.announce_possible_moves': 'Selecionada. Jogadas possíveis: {$moves}',
  'select_team.teams': 'Equipas',
  'chat.message_label': 'Mensagem do chat'
};
