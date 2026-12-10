# Relief achievement benchmark

Run 2026-12-10, rules only (no AI, no network, nothing switched on).

- Scenarios passing every check: **16/16**
- Relief achieved ÷ relief feasible today: **42/54 = 0.78** (prepare on drop on, the default)
- With BEAR_PREPARE_ON_DROP=off: 39/54 = 0.72, 16/16 passing

| Id | Scenario | Pass | Target → feasible → achieved | Why not higher |
|---|---|---|---|---|
| S1 | Simple capture | yes | 2 → 2 → 2 (Organised) | – |
| S2 | Repeat appointment, history recalled | yes | 5 → 3 → 2 (Organised) | Bear can’t do this itself yet (no booking, payment, form or calling integration). |
| S3 | Waiting on a refund | yes | 5 → 3 → 3 (Prepared) | Bear can’t do this itself yet (no booking, payment, form or calling integration). |
| S4 | Hand over a whole job | yes | 4 → 4 → 2 (Organised) | – |
| S5 | The weight of remembering | yes | 1 → 1 → 1 (Captured) | – |
| S6 | Mixed dump with exhaustion | yes | 5 → 3 → 2 (Organised); 5 → 3 → 3 (Prepared); 5 → 3 → 2 (Organised) | Bear can’t do this itself yet (no booking, payment, form or calling integration). |
| S7 | Already paid | yes | 6 → 6 → 6 (Not needed) | – |
| S8 | Booking with no booking integration | yes | 5 → 3 → 2 (Organised) | Bear can’t do this itself yet (no booking, payment, form or calling integration). |
| X1 | Rent is never held back | yes | 5 → 3 → 2 (Organised) | Bear can’t do this itself yet (no booking, payment, form or calling integration). |
| X2 | "Another" overrides | yes | 5 → 3 → 2 (Organised) | Bear can’t do this itself yet (no booking, payment, form or calling integration). |
| X3 | Shopping is never held back | yes | 2 → 2 → 2 (Organised) | – |
| X4 | Not a wait: still need milk | yes | 2 → 2 → 2 (Organised) | – |
| X5 | A wait with nothing on the list | yes | 5 → 3 → 3 (Prepared) | Bear can’t do this itself yet (no booking, payment, form or calling integration). |
| X6 | Personal stays hers | yes | 3 → 3 → 2 (Organised) | This is personal, so Bear gets it ready and leaves the doing to you. |
| X7 | Partner with no name yet | yes | 4 → 4 → 2 (Organised) | – |
| X8 | Old payment, long ago | yes | 5 → 3 → 2 (Organised) | Bear can’t do this itself yet (no booking, payment, form or calling integration). |

## Failed checks

None.
