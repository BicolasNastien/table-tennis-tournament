import type { BracketSlot, Id, Qualified } from './types';

// RG-08, RG-09
export function buildBracket(qualified: Qualified[]): BracketSlot[] {
  if (qualified.length < 2) {
    throw new Error(`A bracket needs at least 2 players (got ${qualified.length}).`);
  }

  const size = nextPowerOfTwo(qualified.length);
  const positions = seedPositions(size);
  const seeds = assignSeeds(qualified, positions);

  // Seeds above the number of players are byes (RG-09: given to the best seeds)
  const lines = positions.map((seed) => seeds.get(seed) ?? null);

  const bracket: BracketSlot[] = [];
  for (let round = 1, matches = size / 2; matches >= 1; round++, matches /= 2) {
    for (let slot = 0; slot < matches; slot++) {
      const p1 = round === 1 ? lines[2 * slot]! : null;
      const p2 = round === 1 ? lines[2 * slot + 1]! : null;
      bracket.push({ id: matchId(round, slot), round, slot, p1, p2, winner: null });
    }
  }

  // RG-10: a bye moves its opponent to the next round without match
  let result = bracket;
  for (const match of bracket.filter((m) => m.round === 1)) {
    if (match.p1 === null || match.p2 === null) {
      result = moveWinner(result, match, (match.p1 ?? match.p2)!);
    }
  }

  return result;
}

// RG-10
export function advance(bracket: BracketSlot[], id: Id, winner: Id): BracketSlot[] {
  const match = bracket.find((m) => m.id === id);
  if (!match) {
    throw new Error(`Unknown match ${id}.`);
  }
  if (match.p1 === null || match.p2 === null) {
    throw new Error(`Match ${id} is not ready: a player is not known yet.`);
  }
  if (winner !== match.p1 && winner !== match.p2) {
    throw new Error(`${winner} does not play ${id}.`);
  }

  // F-35: a winner can be corrected as long as the next match is not decided
  const next = nextMatch(bracket, match);
  if (next?.winner) {
    throw new Error(`Cannot change the winner of ${id}: the next match is already decided.`);
  }

  return moveWinner(bracket, match, winner);
}

// Records the winner of `match` and puts him in the next round (pure)
function moveWinner(bracket: BracketSlot[], match: BracketSlot, winner: Id): BracketSlot[] {
  const next = nextMatch(bracket, match);
  const side = match.slot % 2 === 0 ? 'p1' : 'p2';

  return bracket.map((m) => {
    if (m.id === match.id) {
      return { ...m, winner };
    }
    if (m.id === next?.id) {
      return { ...m, [side]: winner };
    }
    return m;
  });
}

function nextMatch(bracket: BracketSlot[], match: BracketSlot): BracketSlot | undefined {
  return bracket.find((m) => m.id === matchId(match.round + 1, Math.floor(match.slot / 2)));
}

function matchId(round: number, slot: number): Id {
  return `r${round}m${slot}`;
}

// RG-09: the best-ranked players are the seeds, ordered by pool (A first).
// The other players are placed in the half opposite to the seed of their pool.
function assignSeeds(qualified: Qualified[], positions: number[]): Map<number, Id> {
  const sorted = [...qualified].sort((a, b) => a.rank - b.rank || a.pool.localeCompare(b.pool));
  const topRank = sorted[0]!.rank;
  const half = (seed: number) => (positions.indexOf(seed) < positions.length / 2 ? 0 : 1);

  const free = Array.from({ length: qualified.length }, (_, i) => i + 1);
  const seedOfPool = new Map<string, number>();
  const seeds = new Map<number, Id>();

  for (const player of sorted) {
    let seed = free[0]!;
    if (player.rank !== topRank) {
      const leader = seedOfPool.get(player.pool);
      const opposite = free.find((s) => leader !== undefined && half(s) !== half(leader));
      seed = opposite ?? seed;
    } else {
      seedOfPool.set(player.pool, seed);
    }

    free.splice(free.indexOf(seed), 1);
    seeds.set(seed, player.playerId);
  }

  return seeds;
}

// Standard seeding: seed of each line of the bracket, from top to bottom.
// Seed 1 on top, seed 2 at the bottom, then 3 and 4 in the remaining quarters, etc.
// Example for 8: [1, 8, 5, 4, 3, 6, 7, 2]
function seedPositions(size: number): number[] {
  let positions = [1];
  while (positions.length < size) {
    const length = positions.length * 2;
    positions = positions.flatMap((seed, i) =>
      i % 2 === 0 ? [seed, length + 1 - seed] : [length + 1 - seed, seed],
    );
  }
  return positions;
}

function nextPowerOfTwo(n: number): number {
  let size = 1;
  while (size < n) {
    size *= 2;
  }
  return size;
}
