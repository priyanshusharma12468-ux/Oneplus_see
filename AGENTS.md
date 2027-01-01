# Luminous 2.5 development and release rules

## Before editing

- Verify the repository, origin, current branch and working tree with `git rev-parse --show-toplevel`, `git branch -vv`, `git status -sb` and a credential-safe remote check. Compare both branch tips with GitHub using `git ls-remote --symref origin HEAD refs/heads/main refs/heads/development/luminous-2.5`.
- Keep `main` stable for Luminous 2.0 production. Work on Luminous 2.5 only on `development/luminous-2.5`. Never delete either branch.
- Preserve all staged, unstaged and untracked work. Switch only when safe. If work could be lost or mixed, stop and report the issue before switching. Never discard work, force-push or run destructive Git commands without explicit user approval.
- Protect the existing UI, functionality, accounts, integrations and data. Review database changes for compatibility with production. Use isolated fixtures for tests and never apply development migrations to production as part of a preview.

## After every development task

1. Review all changes, including untracked files, the staged diff and lockfiles. Check for accidental edits, credentials, private images, local environment files, signing material and build outputs. Never print secret values.
2. Run relevant tests, `node --test *.test.js server/tests/*.test.js`, `npm run lint` and `npm run build` from the root. Use npm.cmd on Windows. For Android changes also follow [the Android guide](docs/android-stage1.md). Fix regressions before pushing. Report any blocked checks or failures accurately.
3. Confirm Vercel's linked repository and production branch are correct. Production must track `main`. If misconfigured, stop before pushing and report the risk. Use Vercel previews for development testing when available. Never promote a preview or deploy to production as part of normal development.
4. Stage only reviewed task files. Run `git diff --cached --check` and review `git diff --cached`. Verify the current branch again. Create a meaningful commit describing the completed change.
5. Automatically push completed commits with `git push origin HEAD:refs/heads/development/luminous-2.5` only from `development/luminous-2.5`. Never push directly to `main`. If the remote diverged, preserve all work and report it. Do not merge automatically.
6. Verify the remote development SHA against local HEAD, check the working tree and confirm production still tracks main. Report the commit ID, work completed, checks, preview status and unresolved issues. Distinguish mocked tests from live results.

## Release gates

- Every development push goes to the Control Centre Rollout queue via GitHub Actions. Verify the run for the pushed SHA, report failed or pending builds, and never distribute an update yourself. Only the owner may start, expand, resume or complete distribution in the dashboard after testing and fresh verification. Never treat a push as authorization to publish, change remote switches, or merge.

- Only when the user explicitly confirms development is complete, review the full diff against main. Run security, performance and functionality tests. Verify mobile responsiveness, API integrations and Supabase compatibility. List regressions and unresolved issues. Prepare release notes and a changelog.
- At that point, if authenticated GitHub access is available, create a pull request from `development/luminous-2.5` into `main`. Wait for separate explicit approval to merge. A request to commit, push or test is never release approval.
- Only after explicit final approval, merge the approved pull request through GitHub, tag the verified merged commit `v2.5.0`, publish that tag, verify the production deployment and report a release summary with rollback instructions. Never overwrite an existing tag or perform a rollback without authorization.
