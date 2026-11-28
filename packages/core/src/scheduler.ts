import { type Id, type MatchState, MatchStatus, Phase } from './types';

// RG-11: pool matches first; main and consolation brackets share the same priority
const PHASE_PRIORITY: Record<Phase, number> = {
  [Phase.Pool]: 0,
  [Phase.Main]: 1,
  [Phase.Consolation]: 1,
};

// RG-11: matches that can be launched now, best candidate first.
// `busy` holds players unavailable for another reason (e.g. gone for a break).
export function readyMatches(matches: MatchState[], busy: Set<Id>): MatchState[] {
  // A player who plays or umpires a match in progress is not available
  const engaged = new Set(busy);
  for (const m of matches.filter((m) => m.status === MatchStatus.Playing)) {
    for (const id of [m.p1, m.p2, m.umpire]) {
      if (id !== null) {
        engaged.add(id);
      }
    }
  }

  return matches
    .filter(
      (m) =>
        (m.status === MatchStatus.Pending || m.status === MatchStatus.Ready) &&
        m.p1 !== null &&
        m.p2 !== null &&
        !engaged.has(m.p1) &&
        !engaged.has(m.p2),
    )
    .sort(
      (a, b) =>
        PHASE_PRIORITY[a.phase] - PHASE_PRIORITY[b.phase] ||
        a.order - b.order ||
        a.waitingSince - b.waitingSince,
    );
}
