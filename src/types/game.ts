export type StandId =
  | 'star_platinum'
  | 'the_world'
  | 'king_crimson'
  | 'ball_breaker'
  | 'tusk_act_4'
  | 'crazy_diamond';

export type GameState = 'TITLE_MENU' | 'PLAYING' | 'PAUSED' | 'GAME_OVER';

export type GameMode = '1P_CPU' | '2P_LOCAL';

export type PlayerSide = 'left' | 'right';

export interface StandCharacter {
  id: StandId;
  name: string;
  japaneseCallout: string;
  romajiCallout: string;
  abilityName: string;
  shortDesc: string;
  cooldownSeconds: number;
  primaryColor: string;
  secondaryColor: string;
  glowColor: string;
}

export interface MatchConfig {
  mode: GameMode;
  leftStand: StandId;
  rightStand: StandId;
  targetScore: number;
}

export interface HudSnapshot {
  leftScore: number;
  rightScore: number;
  leftCooldown: number;
  rightCooldown: number;
  leftActiveLabel: string | null;
  rightActiveLabel: string | null;
  leftShieldHits: number;
  leftShieldTime: number;
  rightShieldHits: number;
  rightShieldTime: number;
  timeStopRemaining: number;
  timeStopOwner: PlayerSide | null;
}

export interface MatchResult {
  winner: PlayerSide;
  leftScore: number;
  rightScore: number;
  leftStand: StandId;
  rightStand: StandId;
  abilitiesUsedLeft: number;
  abilitiesUsedRight: number;
  longestRally: number;
}
