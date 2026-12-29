# Engineering & Code Standards

## 1. File Modularity & Layering
- Keep files focused and readable (target `<= 250–300` lines; split growing pages into feature components).
- **Backend:** `routes/` validate HTTP input & auth; `services/` hold business rules & transactions; `models/` define schemas & indexes; `utils/` hold pure stateless helpers.
- **Frontend:** Thin page containers compose modular UI components (`components/pos/*`, `components/ui/*`). Pure math & formatting live in `utils/` so they stay unit-testable.
- **Mobile:** Pure Kotlin helpers (`util/`, `scanner/`) stay Android-free where possible so JVM unit tests run fast without an emulator.

## 2. Monetary & Date Precision
- Always convert NPR amounts through integer paisa helpers (`toPaisa`, `fromPaisa`) before summing, discounting, taxing, or comparing split tenders.
- Use `Asia/Kathmandu` timezone for business-day report boundaries and batch expiry cutoffs.
- Default `vatEnabled` is `false`. Render the small non-IRD estimate disclaimer below estimate slips and receipts whenever not VAT-registered.

## 3. Security Rules
- Never trust client-sent `pharmacyId`, `unitPrice` (unless explicitly enabled override by pharmacy admin), or pre-computed `totalAmount`.
- Escape all dynamic fields (`esc()`) before generating HTML print slips (prevents stored XSS via medicine/customer names).
- Require `JWT_SECRET` from environment in production; never commit real secrets.

## 4. Testing Policy
- Tests must assert real business invariants, boundary conditions, failure rollbacks, and tenant isolation — never mirror implementation lines just to hit green.
- Every bug fix touching billing, FEFO/FIFO, returns, *Udharo*, or tenant scoping should include a regression test.
