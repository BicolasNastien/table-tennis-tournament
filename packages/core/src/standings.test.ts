import { describe, expect, it } from 'vitest';
import { computeStandings, ratio } from './standings';
import {
  type Game,
  type Id,
  MatchKind,
  type PlayedMatch,
  type Scoring,
  type StandingRow,
  TieBreak,
} from './types';

const SCORING: Scoring = { win: 2, loss: 1, forfeit: 0 };

describe('computeStandings (RG-06)', () => {
  // A bat B 3-0, A bat C 3-1, B bat C 3-2
  const matches = [
    played('A', 'B', '11-5 11-5 11-5'),
    played('A', 'C', '11-5 9-11 11-5 11-5'),
    played('B', 'C', '11-9 9-11 11-9 9-11 11-9'),
  ];

  it('ranks a pool without tie and computes the statistics', () => {
    expect(computeStandings(['A', 'B', 'C'], matches, SCORING, 5)).toEqual([
      {
        playerId: 'A',
        rank: 1,
        rankingPoints: 4,
        played: 2,
        wins: 2,
        losses: 0,
        forfeits: 0,
        sets: { won: 6, lost: 1 },
        gamePoints: { won: 75, lost: 41 },
        tieBreak: TieBreak.None,
      },
      {
        playerId: 'B',
        rank: 2,
        rankingPoints: 3,
        played: 2,
        wins: 1,
        losses: 1,
        forfeits: 0,
        sets: { won: 3, lost: 5 },
        gamePoints: { won: 66, lost: 82 },
        tieBreak: TieBreak.None,
      },
      {
        playerId: 'C',
        rank: 3,
        rankingPoints: 2,
        played: 2,
        wins: 0,
        losses: 2,
        forfeits: 0,
        sets: { won: 3, lost: 6 },
        gamePoints: { won: 75, lost: 93 },
        tieBreak: TieBreak.None,
      },
    ]);
  });

  it('throws on an incomplete match', () => {
    expect(() => computeStandings(['A', 'B'], [played('A', 'B', '11-5 11-5')], SCORING, 5)).toThrow(
      'Invalid match A - B: incomplete',
    );
  });

  it('ignores matches involving a player outside the list', () => {
    const rows = computeStandings(
      ['A', 'B'],
      [played('A', 'B', '11-5 11-5 11-5'), played('A', 'Z', '11-5 11-5 11-5')],
      SCORING,
      5,
    );
    expect(rows.map((r) => [r.playerId, r.played, r.rankingPoints])).toEqual([
      ['A', 1, 2],
      ['B', 1, 1],
    ]);
  });

  it('applies a custom scoring (3-1-0)', () => {
    const rows = computeStandings(['A', 'B', 'C'], matches, { win: 3, loss: 1, forfeit: 0 }, 5);
    expect(rows.map((r) => r.rankingPoints)).toEqual([6, 4, 2]);
  });

  it('ranks a player who has not played yet, with empty statistics', () => {
    const rows = computeStandings(
      ['A', 'B', 'C'],
      [played('A', 'B', '11-5 11-5 11-5')],
      SCORING,
      5,
    );
    expect(summary(rows)).toEqual([
      { id: 'A', rank: 1, tieBreak: TieBreak.None },
      { id: 'B', rank: 2, tieBreak: TieBreak.None },
      { id: 'C', rank: 3, tieBreak: TieBreak.None },
    ]);
    expect(rows[2]).toMatchObject({
      rankingPoints: 0,
      played: 0,
      sets: { won: 0, lost: 0 },
      gamePoints: { won: 0, lost: 0 },
    });
  });

  it('counts a forfeit as lost 11-0 in every game (RG-07) and 0 ranking point (RG-06)', () => {
    const rows = computeStandings(['A', 'B'], [forfeit('A', 'B', 'B')], SCORING, 5);
    expect(rows).toEqual([
      {
        playerId: 'A',
        rank: 1,
        rankingPoints: 2,
        played: 1,
        wins: 1,
        losses: 0,
        forfeits: 0,
        sets: { won: 3, lost: 0 },
        gamePoints: { won: 33, lost: 0 },
        tieBreak: TieBreak.None,
      },
      {
        playerId: 'B',
        rank: 2,
        rankingPoints: 0,
        played: 1,
        wins: 0,
        losses: 0,
        forfeits: 1,
        sets: { won: 0, lost: 3 },
        gamePoints: { won: 0, lost: 33 },
        tieBreak: TieBreak.None,
      },
    ]);
  });

  it('handles a forfeit declared by the first player of the match', () => {
    const rows = computeStandings(['A', 'B'], [forfeit('B', 'A', 'B')], SCORING, 5);
    expect(rows.map((r) => [r.playerId, r.wins, r.forfeits, r.sets])).toEqual([
      ['A', 1, 0, { won: 3, lost: 0 }],
      ['B', 0, 1, { won: 0, lost: 3 }],
    ]);
  });
});

describe('computeStandings tie-breaks (RG-07)', () => {
  it('breaks two 2-player ties by head-to-head', () => {
    // A 5 pts, B 5 pts (B bat A) ; C 4 pts, D 4 pts (C bat D)
    const rows = computeStandings(
      ['A', 'B', 'C', 'D'],
      [
        played('B', 'A', '11-5 11-5 11-5'),
        played('A', 'C', '11-5 11-5 11-5'),
        played('A', 'D', '11-5 11-5 11-5'),
        played('B', 'C', '11-5 11-5 11-5'),
        played('D', 'B', '11-5 11-5 11-5'),
        played('C', 'D', '11-5 11-5 11-5'),
      ],
      SCORING,
      5,
    );
    expect(summary(rows)).toEqual([
      { id: 'B', rank: 1, tieBreak: TieBreak.HeadToHead },
      { id: 'A', rank: 2, tieBreak: TieBreak.HeadToHead },
      { id: 'C', rank: 3, tieBreak: TieBreak.HeadToHead },
      { id: 'D', rank: 4, tieBreak: TieBreak.HeadToHead },
    ]);
  });

  it('breaks a 3-player triangle by sets ratio', () => {
    // A bat B 3-0, B bat C 3-0, C bat A 3-2 → A 5/3, B 3/3, C 3/5
    const rows = computeStandings(
      ['A', 'B', 'C'],
      [
        played('A', 'B', '11-5 11-5 11-5'),
        played('B', 'C', '11-5 11-5 11-5'),
        played('C', 'A', '11-5 5-11 11-5 5-11 11-5'),
      ],
      SCORING,
      5,
    );
    expect(summary(rows)).toEqual([
      { id: 'A', rank: 1, tieBreak: TieBreak.SetsRatio },
      { id: 'B', rank: 2, tieBreak: TieBreak.SetsRatio },
      { id: 'C', rank: 3, tieBreak: TieBreak.SetsRatio },
    ]);
  });

  it('breaks a 3-player triangle by game points ratio when sets are equal', () => {
    // Tous les matchs 3-0 → manches 3/3 pour chacun
    // A 60/36, B 36/48, C 48/60 → A, C, B
    const rows = computeStandings(
      ['A', 'B', 'C'],
      [
        played('A', 'B', '11-1 11-1 11-1'),
        played('B', 'C', '11-5 11-5 11-5'),
        played('C', 'A', '11-9 11-9 11-9'),
      ],
      SCORING,
      5,
    );
    expect(summary(rows)).toEqual([
      { id: 'A', rank: 1, tieBreak: TieBreak.PointsRatio },
      { id: 'C', rank: 2, tieBreak: TieBreak.PointsRatio },
      { id: 'B', rank: 3, tieBreak: TieBreak.PointsRatio },
    ]);
  });

  it('restarts from the first criterion for the remaining tied sub-group', () => {
    // D 5 pts ; A, B, C 4 pts chacun.
    // Entre A, B, C : A 3 pts, B 3 pts, C 2 pts (C a perdu par forfait contre B)
    // → C isolé aux points, puis A et B départagés par leur match direct (A bat B)
    const rows = computeStandings(
      ['A', 'B', 'C', 'D'],
      [
        played('A', 'B', '11-5 11-5 11-5'),
        forfeit('B', 'C', 'C'),
        played('C', 'A', '11-5 11-5 11-5'),
        played('D', 'A', '11-5 11-5 11-5'),
        played('D', 'B', '11-5 11-5 11-5'),
        played('C', 'D', '11-5 11-5 11-5'),
      ],
      SCORING,
      5,
    );
    expect(summary(rows)).toEqual([
      { id: 'D', rank: 1, tieBreak: TieBreak.None },
      { id: 'A', rank: 2, tieBreak: TieBreak.HeadToHead },
      { id: 'B', rank: 3, tieBreak: TieBreak.HeadToHead },
      { id: 'C', rank: 4, tieBreak: TieBreak.Points },
    ]);
  });

  it('breaks a 4-player tie into two head-to-head pairs', () => {
    // Poule de 5 : A, B, C, D 6 pts ; E 4 pts (2 victoires, 2 forfaits).
    // Entre A, B, C, D : C et D 5 pts, A et B 4 pts
    // → puis D bat C, A bat B
    const rows = computeStandings(
      ['A', 'B', 'C', 'D', 'E'],
      [
        played('A', 'B', '11-5 11-5 11-5'),
        played('C', 'A', '11-5 11-5 11-5'),
        played('D', 'A', '11-5 11-5 11-5'),
        played('C', 'B', '11-5 11-5 11-5'),
        played('B', 'D', '11-5 11-5 11-5'),
        played('D', 'C', '11-5 11-5 11-5'),
        forfeit('A', 'E', 'E'),
        forfeit('B', 'E', 'E'),
        played('E', 'C', '11-5 11-5 11-5'),
        played('E', 'D', '11-5 11-5 11-5'),
      ],
      SCORING,
      5,
    );
    expect(summary(rows)).toEqual([
      { id: 'D', rank: 1, tieBreak: TieBreak.HeadToHead },
      { id: 'C', rank: 2, tieBreak: TieBreak.HeadToHead },
      { id: 'A', rank: 3, tieBreak: TieBreak.HeadToHead },
      { id: 'B', rank: 4, tieBreak: TieBreak.HeadToHead },
      { id: 'E', rank: 5, tieBreak: TieBreak.None },
    ]);
    expect(rows.map((r) => r.rankingPoints)).toEqual([6, 6, 6, 6, 4]);
  });

  it('leaves tied players who have not met yet ex aequo, without draw', () => {
    // Début de poule : A bat B, C bat D. A et C (2 pts) ne se sont pas rencontrés,
    // B et D (1 pt) non plus.
    const rows = computeStandings(
      ['A', 'B', 'C', 'D'],
      [played('A', 'B', '11-5 11-5 11-5'), played('C', 'D', '11-5 11-5 11-5')],
      SCORING,
      5,
    );
    expect(summary(rows)).toEqual([
      { id: 'A', rank: 1, tieBreak: TieBreak.None },
      { id: 'C', rank: 1, tieBreak: TieBreak.None },
      { id: 'B', rank: 3, tieBreak: TieBreak.None },
      { id: 'D', rank: 3, tieBreak: TieBreak.None },
    ]);
  });

  describe('perfect tie', () => {
    // Triangle avec des scores identiques : tous les critères sont à égalité
    const perfectTie = [
      played('A', 'B', '11-5 11-5 11-5'),
      played('B', 'C', '11-5 11-5 11-5'),
      played('C', 'A', '11-5 11-5 11-5'),
    ];

    it('gives the same rank and flags the draw to do when no draw is recorded', () => {
      const rows = computeStandings(['A', 'B', 'C'], perfectTie, SCORING, 5);
      expect(summary(rows)).toEqual([
        { id: 'A', rank: 1, tieBreak: TieBreak.Unresolved },
        { id: 'B', rank: 1, tieBreak: TieBreak.Unresolved },
        { id: 'C', rank: 1, tieBreak: TieBreak.Unresolved },
      ]);
    });

    it('skips the following ranks after an unresolved tie', () => {
      // D perd tous ses matchs : il est 4ᵉ, pas 2ᵉ
      const rows = computeStandings(
        ['A', 'B', 'C', 'D'],
        [
          ...perfectTie,
          played('A', 'D', '11-5 11-5 11-5'),
          played('B', 'D', '11-5 11-5 11-5'),
          played('C', 'D', '11-5 11-5 11-5'),
        ],
        SCORING,
        5,
      );
      expect(rows.map((r) => r.rank)).toEqual([1, 1, 1, 4]);
    });

    it('applies the recorded draw', () => {
      const rows = computeStandings(['A', 'B', 'C'], perfectTie, SCORING, 5, [['C', 'A', 'B']]);
      expect(summary(rows)).toEqual([
        { id: 'C', rank: 1, tieBreak: TieBreak.Draw },
        { id: 'A', rank: 2, tieBreak: TieBreak.Draw },
        { id: 'B', rank: 3, tieBreak: TieBreak.Draw },
      ]);
    });
  });
});

describe('ratio (RG-07)', () => {
  it('divides won by lost', () => {
    expect(ratio(6, 3)).toBe(2);
  });

  it('is infinite when nothing was lost', () => {
    expect(ratio(6, 0)).toBe(Infinity);
  });
});

function games(score: string): Game[] {
  return score.split(' ').map((g) => {
    const [p1, p2] = g.split('-').map(Number);
    return { p1: p1!, p2: p2! };
  });
}

function played(p1: Id, p2: Id, score: string): PlayedMatch {
  return { kind: MatchKind.Played, p1, p2, games: games(score) };
}

function forfeit(p1: Id, p2: Id, forfeiter: Id): PlayedMatch {
  return { kind: MatchKind.Forfeit, p1, p2, forfeiter };
}

function summary(rows: StandingRow[]) {
  return rows.map((r) => ({ id: r.playerId, rank: r.rank, tieBreak: r.tieBreak }));
}
