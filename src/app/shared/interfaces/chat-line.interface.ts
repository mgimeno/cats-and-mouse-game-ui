import { type TeamEnum } from '../enums/team.enum';

export interface IChatLine {
  userName: string;
  teamId: TeamEnum;
  message: string;
  /** A line the player typed, as opposed to a game event ("Marta has left the game"). */
  isPlayerMessage?: boolean;

  class: string;
}
