# PharmacyPulse Architecture

PharmacyPulse is a monorepo with three cleanly decoupled runtime targets sharing a single MongoDB-backed REST API:

```text
pharmacyPulse/
├── .agents/skills/pharmacypulse-engineering/   # Domain & testing skill for AI agents
├── .github/                                     # PR template, CODEOWNERS, CI & APK release workflows
├── docs/                                        # Architecture, standards, branch rules, product scope
├── backend/                                     # Node.js + Express 5 + Mongoose REST API
│   ├── src/
│   │   ├── config/env.js                        # Validated runtime config
│   │   ├── jobs/                                # Scheduled expiry, low-stock, daily report jobs
│   │   ├── middleware/                          # Auth, RBAC, tenant, activity log, validation, errors
│   │   ├── models/                              # Mongoose schemas (Pharmacy, User, Medicine, Batch, Sale, Estimate, Customer, ...)
│   │   ├── routes/                              # Express HTTP route handlers
│   │   ├── services/                            # FEFO/FIFO, billing, money math, alerts, reports
│   │   ├── utils/                               # Pure helpers (money, dates, validation)
│   │   └── app.js                               # createApp() + DB connect / server bootstrap
│   └── tests/                                   # Vitest + Supertest + MongoMemoryReplSet integration tests
├── frontend/                                    # React + Vite + Tailwind + Zustand + TanStack Query PWA
│   ├── public/                                  # Icons, manifest, service worker
│   └── src/
│       ├── components/                          # Layout, UI primitives, modals, and modular POS components
│       │   └── pos/                             # ProductGrid, CartPanel, ThermalSlip, DynamicQr, Estimates, WebScanner
│       ├── hooks/                               # Keyboard shortcuts & reusable hooks
│       ├── pages/                               # Route views (Dashboard, NewSale, Medicines, Customers, Reports, ...)
│       ├── services/api.js                      # Axios client with JWT header & 401 handling
│       ├── stores/                              # Zustand stores (auth, sales cart, settings)
│       ├── utils/                               # billing, qrPayment, bsDate, printBill, formatters, i18n, branding
│       └── __tests__/                           # Vitest unit tests for pure domain helpers
└── mobile/                                      # Standalone Android Kotlin + Jetpack Compose app
    └── app/src/main/kotlin/com/pharmacypulse/app/
        ├── data/                                # AuthStore (DataStore) & PharmacyPulseApiClient (OkHttp)
        ├── model/                               # API DTOs & domain UI models
        ├── scanner/                             # BarcodeConsensusGate, ScanDeduplicator, CameraX + ML Kit analyzer
        ├── ui/                                  # Material 3 theme, screens (Login, POS, Stock, Khata, Home), sheets
        ├── util/                                # EmvQrBuilder, BillingMath, ThermalPrintHelper, BsDateHelper
        └── viewmodel/                           # PharmacyViewModel (single state holder)
```

## Key Flows

### 1. Estimate vs Finalized Sale
- **Estimate (`POST /api/estimates`):** Saves an `EST-xxxx` quote with authoritative prices and non-IRD estimate disclaimer. Does **not** deduct batch stock or affect `DailyReport`. Can be printed (58mm/80mm), shared on WhatsApp, cancelled, or converted atomically (`POST /api/estimates/:id/convert`) into a finalized sale (`INV-xxxx`).
- **Finalized Sale (`POST /api/sales`):** Runs inside a MongoDB transaction. Locks/increments `Pharmacy.nextInvoiceSeq`, selects non-expired active batches ordered by `expiryDate ASC` (FEFO), snapshots `purchasePriceSnapshot`, computes integer paisa totals, handles Cash / eSewa / Khalti / Fonepay QR / Card / Credit (*Udharo*) / Split tenders, updates Customer balance if credit > 0, updates `DailyReport`, and triggers stock/expiry alerts.

### 2. Multi-Tenant Isolation
- Every query filters by `req.user.pharmacyId`.
- `pharmacyId` in client bodies is stripped/ignored on creation and updates.
- Cross-pharmacy IDs return `404` or `403`.

### 3. Standalone Mobile Operation
- The Android app connects directly to the same REST API (`/api/*`) using Bearer JWT.
- Every essential pharmacy workflow (login, barcode scan, cart, estimate, checkout, QR payment, thermal/PDF print, WhatsApp share, stock-in batch, quick-add medicine, damage write-off, customer *Udharo* settlement, dashboard) works independently on mobile with zero browser dependency.
