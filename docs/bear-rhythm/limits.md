# Bear Rhythm: suggestion limits

Proposed starting defaults, not empirically validated. All live in code as named constants, so changing one is a one-line
edit: `RHYTHM_LIMITS` in `lib/bear/rhythm/state.ts` and `RHYTHM` in `lib/bear/rhythm/history.ts`.

| Setting | Default | Where |
|---|---|---|
| Rhythm suggestions per drop | 1 | `RHYTHM_LIMITS.perDrop` (enforced by `askAfterDrop` returning one) |
| Rhythm suggestions per day | 2 (Drop Bear and Bear Brain together) | `RHYTHM_LIMITS.perDay` |
| Rest after "Not now" / "Just once" | 30 days | `RHYTHM_LIMITS.restDays` |
| New evidence needed to ask again | 2 more occurrences | `RHYTHM_LIMITS.newEvidence` |
| "Don't ask again" | forever | `turned[key].forever` |
| Wiped / chaos day | nothing | `mayAsk` |
| Switched off | nothing; routines stay | `rhythm.off` |
| Occurrences for a recurrence | 3 distinct days | `RHYTHM.minOccurrences` |
| Steady gap | MAD ≤ max(1 day, 25% of median) | `RHYTHM.steadyShare` |
| Weekday / time reported | 70% agree | `RHYTHM.dayAgree` |
| Days for a routine | 3 distinct days together | `RHYTHM.routineMinDays` |
| Core / usual member | together both ways 80% / 50% | `RHYTHM.coreShare`, `RHYTHM.usualShare` |
| "Sometimes" member | 2 of the anchor's days, mostly only then | `RHYTHM.conditionalMinDays` |
| Everyday (never a member) | on 40% of calendar days, 5+ times, or daily by nature | `RHYTHM.everydayShare` |
| Resting routine | not done for 8 weeks | `brainView` |
