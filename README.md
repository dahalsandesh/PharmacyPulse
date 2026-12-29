# PharmacyPulse (स्वास्थ्यSync)

A complete, multi-tenant **Pharmacy Management, FEFO/FIFO Expiry Safety, Estimate Billing, Customer *Udharo* (Khata), and Barcode POS** platform for pharmacies in Nepal.

Includes:
- **`backend/`** — Node.js + Express 5 + MongoDB (Mongoose) REST API with atomic transactions, strict tenant isolation, non-IRD estimate lifecycle, *Udharo* ledger, and automated expiry/low-stock alerts.
- **`frontend/`** — React + Vite + Tailwind CSS PWA with modular POS (`PosProductGrid`, `PosCartPanel`, `ThermalSlipModal` 58mm/80mm, `DynamicQrModal`, `EstimatesModal`, `WebCameraScannerModal`), Customers (*Udharo*), Reports, and Billing Settings.
- **`mobile/`** — Lightweight, independent **Android Kotlin + Jetpack Compose** app with CameraX + ML Kit barcode scanning, offline EMVCo dynamic payment QR, Android `PrintManager` + WhatsApp estimate sharing, Stock-In, Damage write-off, *Udharo* collection, and Dashboard KPIs.

---

## Key Capabilities

1. **FEFO/FIFO & Expiry Safety:** Sells earliest *non-expired* batch first, blocks selling expired stock atomically, snapshots `purchasePriceSnapshot` on every line item for accurate COGS/profit, and tracks `returnedQty` to prevent double returns.
2. **Estimate Billing (Non-IRD Default):**
   - By default, pharmacies operate with `vatEnabled: false` (not IRD-registered for VAT).
   - Save draft estimates (`EST-0001`) with **zero stock/revenue impact**, print 58mm/80mm slips or share via WhatsApp with the small disclaimer note below (*"Estimate bill only — not an IRD-registered VAT/tax invoice."*), and convert atomically into finalized sales (`INV-0001`).
   - Switch on `IRD VAT Registered (13% VAT)` anytime in **Branding & Billing Settings** (essential/life-saving medicines stay 0% exempt).
3. **Customer *Udharo* (Khata) & Split Tenders:** Support Cash, Fonepay/NepalQR (dynamic EMVCo QR), eSewa, Khalti, Card, *Udharo* credit, and Split payments with atomic customer ledger balances and WhatsApp reminders.
4. **Standalone Android Mobile App:** Works completely independently on mobile (POS, camera barcode scan, estimates, dynamic QR, thermal print/share, stock-in, damage write-off, *Udharo* collection, dashboard) and shares the same API with Web POS.
5. **Automated CI & APK Publishing:**
   - Pull requests into `develop` / `master` run **Backend Tests** (`MongoMemoryReplSet`), **Frontend Tests & Build**, and **Android Mobile Tests & Build**.
   - Every push/merge to **`master`** builds, signs, and publishes the latest Android APK to **GitHub Releases** (`mobile-latest`).

---

## Repository Structure

```text
pharmacyPulse/
├── .agents/skills/pharmacypulse-engineering/   # Project domain & testing skill
├── .github/                                     # PR template, CODEOWNERS, CI & APK release workflows
├── docs/                                        # ARCHITECTURE, ENGINEERING_STANDARDS, BRANCH_PROTECTION
├── backend/                                     # Express 5 + Mongoose API + Vitest integration tests
├── frontend/                                    # React + Vite PWA + Vitest unit tests
├── mobile/                                      # Standalone Android Kotlin + Compose app + JUnit tests
├── AGENTS.md                                    # Agent & engineering charter
└── CONTRIBUTING.md                              # Branch workflow & verification guide
```

---

## Running Locally

```bash
npm run setup
cp backend/.env.example backend/.env   # set MONGODB_URI & JWT_SECRET
cp frontend/.env.example frontend/.env
npm run seed --prefix backend          # optional demo data
npm run dev                            # API (:5000) + Web (:5173)
```

### Verification Commands

```bash
npm test --prefix backend
npm test --prefix frontend && npm run build --prefix frontend
cd mobile && ./gradlew testDebugUnitTest assembleDebug
```

---

## Branching & Governance

- All active development happens on **`develop`** (or `feat/*` -> `develop`).
- Merges to **`master`** go via Pull Request with CI status checks green (1 reviewer recommended, not mandatory).
- See [`AGENTS.md`](AGENTS.md), [`CONTRIBUTING.md`](CONTRIBUTING.md), and [`docs/BRANCH_PROTECTION.md`](docs/BRANCH_PROTECTION.md).
