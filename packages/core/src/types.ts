export type Id = string;

export interface Player {
  id: Id;
  lastName: string;
  firstName: string;
  club: string;
  points: number;
}

export type Game = Record<Side, number>;

export const GameError = {
  InvalidScore: 'invalid-score',
  BelowEleven: 'below-eleven',
  LoserTooHigh: 'loser-too-high',
  NotTwoPointsGap: 'not-two-points-gap',
} as const;

export type GameError = (typeof GameError)[keyof typeof GameError];

export const MatchKind = {
  Played: 'played',
  Forfeit: 'forfeit',
} as const;

export type MatchKind = (typeof MatchKind)[keyof typeof MatchKind];

interface Played {
  kind: typeof MatchKind.Played;
  p1: Id;
  p2: Id;
  games: Game[];
}

interface Forfeit {
  kind: typeof MatchKind.Forfeit;
  p1: Id;
  p2: Id;
  forfeiter: Id;
}

export type PlayedMatch = Played | Forfeit;

export interface Scoring {
  win: number;
  loss: number;
  forfeit: number;
}

export type BestOf = 3 | 5 | 7;

export type Side = 'p1' | 'p2';

export interface Outcome {
  winner: Side;
  sets: Record<Side, number>;
  points: Record<Side, number>;
}

export const MatchError = {
  Incomplete: 'incomplete',
  ExtraGames: 'extra-games',
} as const;

export type MatchError = (typeof MatchError)[keyof typeof MatchError];

export interface ClubConflict {
  club: string;
  playerIds: Id[];
}

export interface PoolDraft {
  letter: string;
  players: Player[];
  clubConflicts: ClubConflict[];
}

export const TieBreak = {
  None: 'none',
  HeadToHead: 'head-to-head',
  Points: 'points',
  SetsRatio: 'sets-ratio',
  PointsRatio: 'points-ratio',
  Draw: 'draw',
  Unresolved: 'unresolved',
} as const;
export type TieBreak = (typeof TieBreak)[keyof typeof TieBreak];

export interface StandingRow {
  playerId: Id;
  rank: number;
  rankingPoints: number;
  played: number;
  wins: number;
  losses: number;
  forfeits: number;
  sets: { won: number; lost: number };
  gamePoints: { won: number; lost: number };
  tieBreak: TieBreak;
}

export type DrawLot = Id[][];

// RG-08: a player qualified from a pool, for the main or the consolation bracket
export interface Qualified {
  playerId: Id;
  pool: string;
  rank: number;
}

// A match of the knockout bracket. In round 1, a null player is a bye;
// in later rounds, it is a player not known yet.
export interface BracketSlot {
  id: Id;
  round: number;
  slot: number;
  p1: Id | null;
  p2: Id | null;
  winner: Id | null;
}

export const Phase = {
  Pool: 'pool',
  Main: 'main',
  Consolation: 'consolation',
} as const;

export type Phase = (typeof Phase)[keyof typeof Phase];

export const MatchStatus = {
  Pending: 'pending',
  Ready: 'ready',
  Playing: 'playing',
  Done: 'done',
} as const;

export type MatchStatus = (typeof MatchStatus)[keyof typeof MatchStatus];

// RG-11: what the scheduler needs to know about a match
export interface MatchState {
  id: Id;
  phase: Phase;
  p1: Id | null;
  p2: Id | null;
  status: MatchStatus;
  umpire: Id | null;
  order: number; // rotation order in the pool (RG-05), or round in the bracket
  waitingSince: number; // timestamp (ms) since the players are waiting: the lower, the longer
}
