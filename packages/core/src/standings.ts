import { forfeitOutcome, matchOutcome } from './match';
import {
  type BestOf,
  type DrawLot,
  type Id,
  MatchKind,
  type Outcome,
  type PlayedMatch,
  type Scoring,
  type Side,
  type StandingRow,
  TieBreak,
} from './types';

type Stats = Omit<StandingRow, 'playerId' | 'rank' | 'tieBreak'>;

// Players sharing the same place: more than one id means ex aequo
interface Placement {
  ids: Id[];
  tieBreak: TieBreak;
}

// RG-06, RG-07
export function computeStandings(
  players: Id[],
  matches: PlayedMatch[],
  scoring: Scoring,
  bestOf: BestOf,
  draws: DrawLot = [],
): StandingRow[] {
  const stats = computeStats(players, matches, scoring, bestOf);

  const placements = splitBy(players, (id) => stats.get(id)!.rankingPoints).flatMap((group) =>
    rankGroup(group, matches, scoring, bestOf, draws, TieBreak.None),
  );

  const rows: StandingRow[] = [];
  let rank = 1;
  for (const placement of placements) {
    for (const id of placement.ids) {
      rows.push({ playerId: id, rank, ...stats.get(id)!, tieBreak: placement.tieBreak });
    }
    // Ex aequo players share a rank, the following ranks are skipped (1, 1, 3)
    rank += placement.ids.length;
  }

  return rows;
}

// RG-07: a ratio with 0 as denominator is infinite
export function ratio(won: number, lost: number): number {
  return lost === 0 ? Infinity : won / lost;
}

// RG-07: orders a group of players tied on ranking points.
// `tieBreak` is the criterion that isolated this group from the others.
function rankGroup(
  group: Id[],
  matches: PlayedMatch[],
  scoring: Scoring,
  bestOf: BestOf,
  draws: DrawLot,
  tieBreak: TieBreak,
): Placement[] {
  if (group.length === 1) {
    return [{ ids: group, tieBreak }];
  }

  const inner = matches.filter((m) => group.includes(m.p1) && group.includes(m.p2));

  // Tied players who have not all met yet stay ex aequo, without draw
  if (!allPlayed(group, inner)) {
    return [{ ids: group, tieBreak: TieBreak.None }];
  }

  const stats = computeStats(group, inner, scoring, bestOf);

  if (group.length === 2) {
    const [winner, loser] = splitBy(group, (id) => stats.get(id)!.wins).flat();
    return [
      { ids: [winner!], tieBreak: TieBreak.HeadToHead },
      { ids: [loser!], tieBreak: TieBreak.HeadToHead },
    ];
  }

  const criteria: [TieBreak, (id: Id) => number][] = [
    [TieBreak.Points, (id) => stats.get(id)!.rankingPoints],
    [TieBreak.SetsRatio, (id) => ratio(stats.get(id)!.sets.won, stats.get(id)!.sets.lost)],
    [
      TieBreak.PointsRatio,
      (id) => ratio(stats.get(id)!.gamePoints.won, stats.get(id)!.gamePoints.lost),
    ],
  ];

  for (const [criterion, key] of criteria) {
    const subGroups = splitBy(group, key);
    if (subGroups.length > 1) {
      // At least one player is separated: restart from the first criterion for each sub-group
      return subGroups.flatMap((sub) => rankGroup(sub, matches, scoring, bestOf, draws, criterion));
    }
  }

  // Perfect tie: apply the recorded draw, if any
  const draw = draws.find((d) => d.length === group.length && group.every((id) => d.includes(id)));
  if (draw) {
    return draw.map((id) => ({ ids: [id], tieBreak: TieBreak.Draw }));
  }

  return [{ ids: group, tieBreak: TieBreak.Unresolved }];
}

// RG-06: statistics of each player, counting only the matches between `players`
function computeStats(
  players: Id[],
  matches: PlayedMatch[],
  scoring: Scoring,
  bestOf: BestOf,
): Map<Id, Stats> {
  const stats = new Map<Id, Stats>(players.map((id) => [id, emptyStats()]));

  for (const match of matches) {
    const p1 = stats.get(match.p1);
    const p2 = stats.get(match.p2);
    if (!p1 || !p2) {
      continue;
    }

    const outcome = outcomeOf(match, bestOf);
    addResult(p1, 'p1', outcome, match, scoring);
    addResult(p2, 'p2', outcome, match, scoring);
  }

  return stats;
}

function outcomeOf(match: PlayedMatch, bestOf: BestOf): Outcome {
  if (match.kind === MatchKind.Forfeit) {
    return forfeitOutcome(match.forfeiter === match.p1 ? 'p1' : 'p2', bestOf);
  }

  const outcome = matchOutcome(match.games, bestOf);
  if (typeof outcome === 'string') {
    throw new Error(`Invalid match ${match.p1} - ${match.p2}: ${outcome}`);
  }

  return outcome;
}

function addResult(
  stats: Stats,
  side: Side,
  outcome: Outcome,
  match: PlayedMatch,
  scoring: Scoring,
): void {
  const other: Side = side === 'p1' ? 'p2' : 'p1';

  stats.played++;
  stats.sets.won += outcome.sets[side];
  stats.sets.lost += outcome.sets[other];
  stats.gamePoints.won += outcome.points[side];
  stats.gamePoints.lost += outcome.points[other];

  if (outcome.winner === side) {
    stats.wins++;
    stats.rankingPoints += scoring.win;
  } else if (match.kind === MatchKind.Forfeit) {
    stats.forfeits++;
    stats.rankingPoints += scoring.forfeit;
  } else {
    stats.losses++;
    stats.rankingPoints += scoring.loss;
  }
}

function emptyStats(): Stats {
  return {
    rankingPoints: 0,
    played: 0,
    wins: 0,
    losses: 0,
    forfeits: 0,
    sets: { won: 0, lost: 0 },
    gamePoints: { won: 0, lost: 0 },
  };
}

// Groups the players by decreasing value of `key`; tied players keep their order
function splitBy(group: Id[], key: (id: Id) => number): Id[][] {
  const values = [...new Set(group.map(key))].sort((a, b) => b - a);
  return values.map((value) => group.filter((id) => key(id) === value));
}

// True if every pair of players of the group has played its match
function allPlayed(group: Id[], matches: PlayedMatch[]): boolean {
  return group.every((a, i) =>
    group
      .slice(i + 1)
      .every((b) => matches.some((m) => (m.p1 === a && m.p2 === b) || (m.p1 === b && m.p2 === a))),
  );
}
