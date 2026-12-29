Follow [`AGENTS.md`](../AGENTS.md) and [`.agents/skills/pharmacypulse-engineering/SKILL.md`](../.agents/skills/pharmacypulse-engineering/SKILL.md) for all changes in this repository.

Key rules:
- Scope every database query and cross-entity reference by `req.user.pharmacyId`.
- Exclude expired batches during FEFO/FIFO sales; run billing, conversions, voids, returns, and Udharo updates inside MongoDB transactions.
- Default `vatEnabled` is `false` (non-IRD estimate billing with small disclaimer note below slips). Use integer paisa math.
- Add meaningful invariant-based tests — never trivial assertions just to pass.
- Do all active work on `develop`; merge to `master` via PR only.
