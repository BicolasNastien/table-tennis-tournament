import { describe, expect, it } from 'vitest';
import { readyMatches } from './scheduler';
import { type Id, type MatchState, MatchStatus, Phase } from './types';

describe('readyMatches (RG-11)', () => {
  it('keeps a pending match whose two players are free', () => {
    expect(ids(readyMatches([match('m1', 'A', 'B')], new Set()))).toEqual(['m1']);
  });

  it('keeps a match already marked ready', () => {
    const m = match('m1', 'A', 'B', { status: MatchStatus.Ready });
    expect(ids(readyMatches([m], new Set()))).toEqual(['m1']);
  });

  it('excludes matches being played or already done', () => {
    const matches = [
      match('m1', 'A', 'B', { status: MatchStatus.Playing }),
      match('m2', 'C', 'D', { status: MatchStatus.Done }),
    ];
    expect(readyMatches(matches, new Set())).toEqual([]);
  });

  it('excludes a bracket match whose players are not known yet', () => {
    const matches = [
      match('m1', 'A', null, { phase: Phase.Main }),
      match('m2', null, 'B', { phase: Phase.Main }),
    ];
    expect(readyMatches(matches, new Set())).toEqual([]);
  });

  it('excludes a player who plays or umpires another match (US-32)', () => {
    const matches = [
      match('playing', 'A', 'B', { status: MatchStatus.Playing, umpire: 'C' }),
      match('m1', 'A', 'D'), // A joue déjà
      match('m2', 'E', 'B'), // B joue déjà
      match('m3', 'C', 'F'), // C arbitre
      match('m4', 'D', 'F'),
    ];
    expect(ids(readyMatches(matches, new Set()))).toEqual(['m4']);
  });

  it('excludes the players marked busy by the caller', () => {
    const matches = [match('m1', 'A', 'B'), match('m2', 'C', 'D')];
    expect(ids(readyMatches(matches, new Set(['C'])))).toEqual(['m1']);
  });

  it('sorts by phase, then rotation order, then waiting time', () => {
    const matches = [
      match('main', 'A', 'B', { phase: Phase.Main, order: 1, waitingSince: 0 }),
      match('pool-order2', 'C', 'D', { order: 2, waitingSince: 0 }),
      match('pool-order1-recent', 'E', 'F', { order: 1, waitingSince: 200 }),
      match('pool-order1-old', 'G', 'H', { order: 1, waitingSince: 100 }),
      match('consolation', 'I', 'J', { phase: Phase.Consolation, order: 1, waitingSince: 50 }),
    ];
    expect(ids(readyMatches(matches, new Set()))).toEqual([
      'pool-order1-old',
      'pool-order1-recent',
      'pool-order2',
      // tableau principal et consolante ont la même priorité : main attend depuis plus longtemps
      'main',
      'consolation',
    ]);
  });

  it('does not modify the input matches', () => {
    const matches = [match('m2', 'C', 'D', { order: 2 }), match('m1', 'A', 'B', { order: 1 })];
    const copy = structuredClone(matches);
    readyMatches(matches, new Set());
    expect(matches).toEqual(copy);
  });
});

function match(
  id: Id,
  p1: Id | null,
  p2: Id | null,
  overrides: Partial<MatchState> = {},
): MatchState {
  return {
    id,
    phase: Phase.Pool,
    p1,
    p2,
    status: MatchStatus.Pending,
    umpire: null,
    order: 1,
    waitingSince: 0,
    ...overrides,
  };
}

function ids(matches: MatchState[]): Id[] {
  return matches.map((m) => m.id);
}
