# Contributing to PharmacyPulse

Thank you for contributing to **PharmacyPulse (स्वास्थ्यSync)**!

## Branch Workflow

1. Create a branch from `develop`:
   ```bash
   git checkout develop && git pull
   git checkout -b feat/your-feature-name
   ```
2. Keep commits focused using Conventional Commits:
   - `feat(pos): ...`
   - `fix(fifo): ...`
   - `test(estimates): ...`
   - `mobile(scanner): ...`
   - `docs: ...` / `chore: ...` / `ci: ...`
3. Open a PR into `develop` first. When ready to release, open a PR from **`develop` -> `master`**.
4. Merging into `master` requires:
   - All automated CI checks passing (`Backend Tests`, `Frontend Tests & Build`, `Android Mobile Tests & Build`).
   - PR description template completed.
   - 1 reviewer recommended (not compulsory for solo releases).
5. On merge/push to `master`, GitHub Actions automatically builds, signs, and publishes the latest Android APK release.

## Local Setup & Verification

```bash
npm run setup
# Copy env templates:
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
# Run backend + frontend together:
npm run dev
```

Before opening a PR, run all relevant checks:

```bash
npm test --prefix backend
npm test --prefix frontend && npm run build --prefix frontend
cd mobile && ./gradlew testDebugUnitTest assembleDebug
```

See [`AGENTS.md`](AGENTS.md) and [`docs/ENGINEERING_STANDARDS.md`](docs/ENGINEERING_STANDARDS.md) for architecture and safety rules.
