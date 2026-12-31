import { type TranslationMap } from './translation-map';

export const frTranslations: TranslationMap = {
  'index.title': 'Chats et Souris. Jeu multijoueur',
  'index.meta_description': 'Jouez gratuitement au jeu Chats et Souris sur un échiquier. Jouez en ligne avec vos amis.',
  'index.meta_og_description': 'Jouez gratuitement à Chats et Souris avec vos amis',

  'home.title': 'CHAT & MULOT',
  'home.description': 'Jouez à Chats et Souris en ligne',
  'home.create_game': 'Créer une partie',
  'home.how_to_play': 'Règles',
  'home.language': 'Langue',
  'home.join_game_description': 'Rejoindre une partie',
  'home.no_games_available': '0 partie disponible',
  'home.game_does_not_exist': 'La partie n’existe pas',
  'home.table.player': 'Joueur',
  'home.table.join': 'Rejoindre',

  'loading_dialog.connecting': 'Connexion au serveur',
  'loading_dialog.loading': 'Chargement...',

  'select-language.select': 'Choisir une langue',

  'play.win': 'Tu as gagné !',
  'play.lose': 'Tu as perdu',
  'play.your_turn': 'À toi de jouer !',
  'play.cat_turn_info': 'Sélectionne un chat, puis déplace-le',
  'play.mouse_turn_info': 'Déplace la souris',
  'play.their_turn': 'Tour de l’adversaire',
  'play.is_thinking': 'réfléchit...',
  'play.how_to_play': 'règles',
  'play.exit': 'quitter',
  'play.surrender': 'abandonner',
  'play.surrender_question': 'Abandonner ?',
  'play.rematch': 'revanche',
  'play.rematch_awaiting': 'En attente',

  'join.title': 'Rejoindre une partie',
  'join.name': 'Ton nom',
  'join.start_game': 'Commencer',

  'create.title': 'Créer une partie',
  'create.name': 'Ton nom',
  'create.create_game': 'Créer une partie',
  'create.awaiting_title': 'En attente d’un autre joueur',
  'create.game_expired': 'Votre partie a expiré. Veuillez en créer une nouvelle',
  'create.share_link_description': 'Partage ce lien pour inviter quelqu’un à rejoindre ta partie',
  'create.share_link': 'Partager le lien',
  'create.link_copied': 'Lien copié',

  'how_to_play.title': 'Règles',
  'how_to_play-introduction_title': 'Introduction',
  'how_to_play-introduction_text_1': 'Le jeu Chats et Souris se joue sur un échiquier.',
  'how_to_play-introduction_text_2': 'On utilise 5 pièces : 1 blanche pour la souris et 4 noires pour les chats.',
  'how_to_play-moving_title': 'Comment déplacer les pièces ?',
  'how_to_play-moving_text':
    'Toutes les pièces se déplacent en diagonale sur les cases noires. La souris peut reculer, mais les chats ne le peuvent pas.',
  'how_to_play-goal_title': 'Quel est le but ?',
  'how_to_play-goal_text':
    'La souris doit atteindre la dernière rangée du plateau. Les chats doivent la coincer pour l’empêcher de faire le moindre mouvement.',
  'how_to_play-accept_button': 'Compris !',

  'chat.chat': 'Chat',
  'chat.send': 'Envoyer',
  'chat.send_placeholder': 'Écris un message...',
  'chat.player_has_left': 'a quitté la partie',
  'chat.player_wants_rematch': 'veut une revanche',
  'chat.player_has_surrendered': 'a abandonné',
  'chat.player_has_disconnected': 'est hors ligne',
  'chat.player_has_reconnected': 'est de retour en ligne',

  'select_team.select': 'Choisis ton équipe',
  'select_team.cats': 'chats',
  'select_team.mouse': 'souris',
  'select_team.opponent': 'adversaire',

  'button.cancel': 'Annuler',
  'button.yes': 'Oui',

  'error.missing_name': 'Saisis ton nom',
  'error.missing_team': 'Choisis ton équipe',
  'error.error_ocurred': 'Une erreur est survenue',

  'loader.loading': 'Chargement…',
  'play.board_label': 'Plateau de jeu',
  'play.board_instructions':
    'Utilisez les flèches pour vous déplacer entre les cases. Appuyez sur Entrée ou Espace sur l’une de vos pièces pour la sélectionner, puis sur une case marquée d’un point pour l’y déplacer. Appuyez sur Échap pour annuler la sélection.',
  'play.square_cat': 'chat',
  'play.square_mouse': 'souris',
  'play.square_empty': 'vide',
  'play.square_selected': 'sélectionnée',
  'play.square_can_move': 'peut bouger',
  'play.square_possible_move': 'déplacement possible',
  'play.announce_selection_cancelled': 'Sélection annulée',
  'play.announce_cat_moved': 'Un chat s’est déplacé de {$from} à {$to}',
  'play.announce_mouse_moved': 'La souris s’est déplacée de {$from} à {$to}',
  'play.announce_possible_moves': 'Sélectionnée. Déplacements possibles : {$moves}',
  'select_team.teams': 'Équipes',
  'chat.message_label': 'Message du chat'
};
