# PharmacyPulse (स्वास्थ्यSync) — Agent & Engineering Charter

This repository hosts **PharmacyPulse**, a multi-tenant **Pharmacy Inventory, FEFO/FIFO Batch Expiry, Khata (*Udharo*), Estimate Billing, and Barcode POS** platform designed for pharmacies in Nepal (`backend/`, `frontend/`, `mobile/`, `docs/`).

## Non-Negotiable Architectural & Safety Rules

1. **Single Source of Truth (`backend/`):**
   - Product stock, expiry batches, finalized sales, saved estimates, customer *Udharo* balances, staff roles, and pharmacy branding/billing settings are owned by `backend/` (Node.js + Express 5 + MongoDB/Mongoose).
   - Both `frontend/` (React + Vite PWA) and `mobile/` (Android Kotlin + Jetpack Compose) authenticate directly via JWT (`POST /api/auth/login`). No unauthenticated backdoors or client-only stock mutations.

2. **Strict Multi-Tenant Isolation & RBAC:**
   - Every tenant-scoped DB read, update, delete, and aggregation MUST filter explicitly by `req.user.pharmacyId` (never trust `pharmacyId` from `req.body` or `req.params`).
   - Validate cross-entity references (`medicineId`, `batchId`, `saleId`, `estimateId`, `customerId`, `supplierId`) belong to the same `pharmacyId`.
   - Enforce roles explicitly: `superadmin` (platform tenants), `admin` (pharmacy settings, branding, staff, void/overrides), `staff` (POS billing, estimates, stock lookups, permitted workflows).

3. **Pharmacy Patient Safety — FEFO & Zero Expired Sales:**
   - Batch deductions MUST sort oldest `expiryDate` first (FEFO/FIFO) and **MUST exclude expired batches** (`expiryDate < startOfToday` in `Asia/Kathmandu`).
   - Reject checkout atomically if only expired or insufficient stock exists. Never create negative batch quantities.
   - Snapshot `purchasePriceSnapshot`, `medicineName`, `batchNumber`, and `expiryDate` on every `SaleItem` so supplier price changes never distort historical COGS or profit margins.

4. **Non-IRD Estimate Billing & Monetary Precision:**
   - By default (`billingSettings.vatEnabled === false`), pharmacies are **not IRD-registered for VAT**. Bills MUST be labeled as **Estimate / Internal Slip** (never "Tax Invoice") with the small disclaimer note rendered underneath (configurable in Branding/Billing Settings).
   - Do NOT use India GST terminology for Nepal pharmacies. Standard Nepal VAT is `13%` only when `vatEnabled === true` and only on non-exempt items.
   - Use **exact integer paisa math** (`Math.round(amount * 100)`) in backend and frontend billing helpers to prevent floating-point drift.
   - Perform server-authoritative pricing during checkout (`batch.sellingPrice || medicine.sellingPrice`), validating `quantity > 0`, `0 <= discount <= subtotal`, and split payment sums (`cash + digital + credit === total`).
   - **Estimates do NOT deduct stock and do NOT touch `DailyReport` revenue** until explicitly converted to a finalized sale. Conversion MUST run inside a MongoDB transaction and may succeed at most once.

5. **Atomic Transactions & Idempotent Reversals:**
   - Finalize sales, convert estimates, void sales, process sales/purchase returns, and settle *Udharo* inside MongoDB transactions (`session`).
   - Use per-pharmacy atomic counters (`nextInvoiceSeq` → `INV-0001`, `nextEstimateSeq` → `EST-0001`) instead of `Date.now()` timestamps.
   - Track `returnedQty` on `SaleItem` to prevent double-returns across partial return requests. Prevent double-voiding (`isVoided`).

6. **Independent Mobile App Discipline (`mobile/`):**
   - `mobile/` MUST operate standalone for counter billing, barcode scanning, estimate printing/WhatsApp sharing, stock-in, damage write-off, and *Udharo* collection — with zero hard dependency on the desktop browser.
   - Unbind CameraX immediately on `onStop` and pause frame analysis when idle (battery-smart lifecycle).
   - Clear persisted JWT session ONLY on HTTP `401`/`403` auth errors — never on transient `502`/`503`/network timeouts.

7. **Modularity, Cleanliness & Testing Standards:**
   - Keep source files focused and readable (`<= 300` lines soft target for new/refactored files; split routes/services/components cleanly).
   - Write **high-signal, invariant-driven tests** — never tautological assertions written solely to pass CI. See `.agents/skills/pharmacypulse-engineering/SKILL.md` for required test invariants.
   - Never leak secrets, tokens, or `.env` files into git. Never skip or weaken validation/tests to force a green build.

8. **Git & Branch Governance:**
   - All active work happens on **`develop`** (or `feature/*` / `fix/*` branched from `develop`).
   - Merging into **`master`** requires a **Pull Request** with all CI checks green (`Backend Tests`, `Frontend Tests & Build`, `Android Mobile Tests & Build`). One human reviewer is recommended (not blocking for solo workflow).
   - Pushing/merging to `master` automatically builds and publishes the signed Android release APK.
