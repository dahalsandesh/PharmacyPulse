# GitHub Branch Strategy & Protection Rules

PharmacyPulse uses a two-branch workflow:
- **`develop`**: Active integration branch where all day-to-day features, fixes, and experiments land.
- **`master`**: Default production & release branch. Every merge/push to `master` triggers the Android APK build and GitHub Release publication.

## Configure Ruleset on GitHub (`Settings -> Rules -> Rulesets -> New branch ruleset`)

1. **Ruleset Name:** `Protect master`
2. **Enforcement Status:** `Active`
3. **Target Branches:** `master`
4. **Enable Rules:**
   - [x] **Restrict deletions**
   - [x] **Block force pushes**
   - [x] **Require a pull request before merging**
     - Required approvals: **`0`** *(1 reviewer is recommended in `CODEOWNERS` / team convention, but not compulsory so solo releases are not blocked)*
     - Dismiss stale pull request approvals when new commits are pushed: `ON`
   - [x] **Require status checks to pass before merging**
     - Add these required checks:
       - `Backend Tests`
       - `Frontend Tests & Build`
       - `Android Mobile Tests & Build`

## Notes on Applying via API / CLI
If a GitHub Personal Access Token (`repo` / `administration:write` scope) is available locally, you can also configure the ruleset automatically via `gh api`:

```bash
gh api --method POST repos/dahalsandesh/PharmacyPulse/rulesets \
  --input .github/master-ruleset.json
```
*(No PAT was present in the environment during automated setup, so apply the ruleset once in GitHub Settings or run the command above after `gh auth login`.)*
