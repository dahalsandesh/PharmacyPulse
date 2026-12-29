---
name: pharmacypulse-engineering
description: Rules, invariants, domain workflows, and high-signal testing guidelines for developing PharmacyPulse (backend, frontend web POS, and Android mobile app).
---

# PharmacyPulse Engineering & Domain Skill

Use this skill whenever editing `backend/`, `frontend/`, or `mobile/` in PharmacyPulse.

## 1. Domain & Regulatory Context (Nepal)

- **Default tax posture:** Most small pharmacies in Nepal using this system are **not IRD-registered for VAT** (`billingSettings.vatEnabled = false`).
  - Always label non-VAT bills as **Estimate** / **Estimate Slip** (`EST-xxxx` for saved drafts, `INV-xxxx` for finalized sales when not VAT-registered).
  - Always show a small-text disclaimer underneath the slip: *"Estimate bill only — not an IRD-registered VAT/tax invoice."*
  - Only show `Tax Invoice` and `13% VAT` rows when `vatEnabled === true`.
- **Dual Calendar:** Display Bikram Sambat (**BS**) alongside **AD** dates on slips/receipts (`Asia/Kathmandu` timezone for day boundaries in reports and expiry checks).
- **FEFO/FIFO Safety:** Never allow selling expired batches. Always deduct from earliest non-expired `expiryDate`.
- **Loose / Pack Dispensing:** Nepal pharmacies commonly sell strips/tablets from boxes; keep quantity validation positive fractional (`min: 0.01`) and display `packSize` helpers where present.

## 2. High-Signal Testing Rules (Zero Tautology Policy)

Do **NOT** write filler tests that merely mock the unit under test, assert hardcoded constants, or duplicate implementation formulas. Every test MUST guard a real failure mode that would hurt a pharmacy during future large refactors:

- **Backend (`backend/tests/`):**
  - Test against real MongoDB (replica set via `mongodb-memory-server`) so Mongoose transactions, indexes, unique counters, and schema validators execute for real.
  - Cover: FEFO ordering, expired-batch rejection, multi-batch COGS snapshot, insufficient-stock rollback, server-authoritative pricing (reject tampered `unitPrice`), discount bounds, split payment sum validation, Estimate lifecycle (zero stock mutation until conversion, single conversion), partial returns `returnedQty` cap, double-void guard, *Udharo* credit balance & settlement, cross-tenant `404`/`403` isolation, and auth/RBAC gates.
- **Frontend (`frontend/src/__tests__/`):**
  - Test pure domain utilities: integer paisa cart math, VAT on/off & non-IRD disclaimer text, EMVCo NepalQR TLV + CRC-16/CCITT checksum, receipt HTML XSS escaping, BS/AD conversion, and stock health thresholds.
- **Mobile (`mobile/app/src/test/`):**
  - Test pure Kotlin logic: EMVCo dynamic QR CRC-16 + tag preservation, cart/estimate/split math, PharmacyPulse API JSON envelope deserialization (including nullable/missing fields), barcode consensus gate, and scan deduplicator.

## 3. Architecture Checklist Before Editing

1. Check `pharmacyId` scoping on every query and mutation.
2. Check integer paisa math (`toPaisa` / `fromPaisa`) on every monetary calculation.
3. Keep files small and focused (`routes -> service -> model`, `page -> components/pos/* -> utils/*`, `screen -> viewmodel -> data/model/util`).
4. Update matching docs or tests when adding new API fields or screens.
5. Work on `develop` (never commit directly to `master`).
