import { describe, expect, it } from 'vitest';
import { advance, buildBracket } from './bracket';
import type { BracketSlot, Qualified } from './types';

describe('buildBracket (RG-08, RG-09)', () => {
  it('places 4 pools of 2 qualified, the 2nd of each pool in the opposite half', () => {
    // Têtes de série 1A, 1B, 1C, 1D ; positions standard d'un tableau de 8 : 1, 8, 5, 4 | 3, 6, 7, 2
    const bracket = buildBracket(qualified(['A', 'B', 'C', 'D'], 2));
    expect(firstRound(bracket)).toEqual([
      ['A1', 'C2'],
      ['B2', 'D1'],
      ['C1', 'A2'],
      ['D2', 'B1'],
    ]);
  });

  it('gives the byes to the best seeds and advances them (RG-10)', () => {
    // 3 poules × 2 qualifiés = 6 joueurs → tableau de 8 avec 2 exempts, pour A1 et B1
    expect(buildBracket(qualified(['A', 'B', 'C'], 2))).toEqual([
      { id: 'r1m0', round: 1, slot: 0, p1: 'A1', p2: null, winner: 'A1' },
      { id: 'r1m1', round: 1, slot: 1, p1: 'C2', p2: 'B2', winner: null },
      { id: 'r1m2', round: 1, slot: 2, p1: 'C1', p2: 'A2', winner: null },
      { id: 'r1m3', round: 1, slot: 3, p1: null, p2: 'B1', winner: 'B1' },
      { id: 'r2m0', round: 2, slot: 0, p1: 'A1', p2: null, winner: null },
      { id: 'r2m1', round: 2, slot: 1, p1: null, p2: 'B1', winner: null },
      { id: 'r3m0', round: 3, slot: 0, p1: null, p2: null, winner: null },
    ]);
  });

  it('keeps every pool in opposite halves with byes (5 pools, bracket of 16)', () => {
    const bracket = buildBracket(qualified(['A', 'B', 'C', 'D', 'E'], 2));
    const top = firstRound(bracket).slice(0, 4).flat();
    const bottom = firstRound(bracket).slice(4).flat();
    for (const pool of ['A', 'B', 'C', 'D', 'E']) {
      expect(top.includes(`${pool}1`)).not.toBe(top.includes(`${pool}2`));
      expect(bottom.includes(`${pool}1`)).not.toBe(bottom.includes(`${pool}2`));
    }
    // 10 joueurs, 6 exempts : un par match du 1er tour où joue une des 6 meilleures têtes de série
    expect(bracket.filter((m) => m.round === 1 && (m.p1 === null || m.p2 === null))).toHaveLength(
      6,
    );
  });

  it('orders the seeds by rank then by pool, whatever the input order', () => {
    const bracket = buildBracket(qualified(['A', 'B', 'C', 'D'], 2).reverse());
    expect(firstRound(bracket)[0]).toEqual(['A1', 'C2']);
  });

  it('builds a consolation bracket with the same rules (US-22)', () => {
    // 3es et 4es de 2 poules : les 3es sont têtes de série
    const players: Qualified[] = [
      { playerId: 'A3', pool: 'A', rank: 3 },
      { playerId: 'A4', pool: 'A', rank: 4 },
      { playerId: 'B3', pool: 'B', rank: 3 },
      { playerId: 'B4', pool: 'B', rank: 4 },
    ];
    expect(firstRound(buildBracket(players))).toEqual([
      ['A3', 'B4'],
      ['A4', 'B3'],
    ]);
  });

  it('uses the best free seed when the opposite half is full', () => {
    // 4 qualifiés d'une même poule : A3 et A4 ne peuvent pas tous aller dans la moitié opposée à A1
    expect(firstRound(buildBracket(qualified(['A'], 4)))).toEqual([
      ['A1', 'A4'],
      ['A3', 'A2'],
    ]);
  });

  it('builds a final for 2 players', () => {
    expect(buildBracket(qualified(['A'], 2))).toEqual([
      { id: 'r1m0', round: 1, slot: 0, p1: 'A1', p2: 'A2', winner: null },
    ]);
  });

  it('throws with less than 2 players', () => {
    expect(() => buildBracket(qualified(['A'], 1))).toThrow('at least 2 players');
  });
});

describe('advance (RG-10)', () => {
  const bracket = buildBracket(qualified(['A', 'B', 'C', 'D'], 2));

  it('records the winner and moves him to the next round', () => {
    const next = advance(advance(bracket, 'r1m0', 'A1'), 'r1m1', 'D1');
    expect(find(next, 'r1m0').winner).toBe('A1');
    expect(find(next, 'r2m0')).toMatchObject({ p1: 'A1', p2: 'D1', winner: null });
  });

  it('records the winner of the final without moving him', () => {
    let next = bracket;
    for (const [id, winner] of [
      ['r1m0', 'A1'],
      ['r1m1', 'D1'],
      ['r1m2', 'C1'],
      ['r1m3', 'B1'],
      ['r2m0', 'A1'],
      ['r2m1', 'B1'],
      ['r3m0', 'B1'],
    ] as const) {
      next = advance(next, id, winner);
    }
    expect(find(next, 'r3m0')).toEqual({
      id: 'r3m0',
      round: 3,
      slot: 0,
      p1: 'A1',
      p2: 'B1',
      winner: 'B1',
    });
  });

  it('allows a correction while the next match is not decided (F-35)', () => {
    const next = advance(advance(bracket, 'r1m0', 'A1'), 'r1m0', 'C2');
    expect(find(next, 'r1m0').winner).toBe('C2');
    expect(find(next, 'r2m0').p1).toBe('C2');
  });

  it('refuses a correction once the next match is decided (US-23)', () => {
    let next = advance(advance(bracket, 'r1m0', 'A1'), 'r1m1', 'D1');
    next = advance(next, 'r2m0', 'A1');
    expect(() => advance(next, 'r1m0', 'C2')).toThrow('next match is already decided');
  });

  it('throws for an unknown match', () => {
    expect(() => advance(bracket, 'r9m9', 'A1')).toThrow('Unknown match r9m9');
  });

  it('throws when the winner does not play the match', () => {
    expect(() => advance(bracket, 'r1m0', 'B1')).toThrow('B1 does not play r1m0');
  });

  it('throws when a player of the match is not known yet', () => {
    expect(() => advance(bracket, 'r2m0', 'A1')).toThrow('r2m0 is not ready');
  });

  it('does not modify the input bracket', () => {
    const copy = structuredClone(bracket);
    advance(bracket, 'r1m0', 'A1');
    expect(bracket).toEqual(copy);
  });
});

// `pools` × `perPool` qualifiés, nommés A1, A2, B1… (lettre de poule + rang)
function qualified(pools: string[], perPool: number): Qualified[] {
  return pools.flatMap((pool) =>
    Array.from({ length: perPool }, (_, i) => ({
      playerId: `${pool}${i + 1}`,
      pool,
      rank: i + 1,
    })),
  );
}

function firstRound(bracket: BracketSlot[]): (string | null)[][] {
  return bracket.filter((m) => m.round === 1).map((m) => [m.p1, m.p2]);
}

function find(bracket: BracketSlot[], id: string): BracketSlot {
  return bracket.find((m) => m.id === id)!;
}
