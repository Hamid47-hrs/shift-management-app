# Development plan

## Phase 1 inspection

The workspace contained only `.git`. The repository was initialized on `master` with no commits, staged changes, or GitHub remote. Git author identity was configured. Docker’s active `desktop-linux` context had no containers or named volumes, and ports `3000`, `3001`, and `5433` had no detected TCP listeners or Windows exclusions. Port `3000` remains reserved by the user. The read-only inspection used the reviewed fallback after the managed shell failed to start.

The user approved the architecture on November 26, 2026. [Project architecture](PROJECT_ARCHITECTURE.md)

## Phase 2 setup

The scaffold includes the App Router, shared application settings, Persian RTL document attributes, a Tailwind stylesheet, strict TypeScript, ESLint, and the npm lockfile. Next.js development and production scripts use port `3001`. The local startup and check commands are documented in the README. [README](README.md)

Verification passed for `npm ci`, lint, type checking, and the production build. The production page returned HTTP 200 on port `3001` with Persian RTL markup and generated Tailwind CSS.

## Phase 3 database

Added Prisma 7, the PostgreSQL schema and initial migration, generated client configuration, and a repeatable development seed. An isolated PostgreSQL 17.12 container verified migration deployment, schema parity, duplicate prevention, date and timestamp types, foreign keys, and month and revision checks. Running the seed twice preserved a modified shift and the existing Head Nurse password hash. The temporary test container was removed.

Prisma schema validation, lint, type checking, and the production build passed. A scoped Effect 3.22.5 override patched a transitive Prisma CLI dependency, and the npm audit passed. Docker Hub returned HTTP 403, so verification used the Docker Official Images copy at `public.ecr.aws/docker/library/postgres:17-alpine`.

## Phase 4 Docker Compose

Built the standalone Next.js app and the database tooling images. An isolated Compose project verified that a failed migration blocks startup and that valid credentials result in a successful migration followed by healthy PostgreSQL and app services. The Persian RTL page and its stylesheet loaded on `127.0.0.1:3001`, and host Prisma connected to PostgreSQL on `127.0.0.1:5433`.

The documented Compose seed command ran successfully. A full shutdown preserved the named volume, and the next startup recovered all nine seeded assignments and a saved change. Compose validation, Prisma validation, lint, type checking, and the local production build passed. The isolated test stack was removed after verification.

## Phase 5 Head Nurse dashboard

The dashboard renders the current Tehran month from PostgreSQL with Persian weekdays, a sticky nurse column, keyboard scrolling, and all five shift symbols. The sign-in flow issues 12-hour database-backed sessions and checks the account’s current role on protected reads. The session table is introduced in a separate migration for existing installations.

Browser checks passed against the local production build and Docker Compose with seeded PostgreSQL. They covered all three roles, sign-out and expiry, loading, empty states, database error recovery, and RTL scrolling at desktop and mobile widths. Three regression tests cover calendar boundaries and password verification. Prisma schema drift checks, lint, type checking, and the production build passed. Compose verification used the optional Debian package mirror build argument because the default mirror timed out.

## Phase 6 search and month navigation

Added previous and next month links, server-validated Jalali month URLs, and live nurse name search. A bookmarked month survives sign-in. The search field accepts Persian and Arabic spelling variants and keeps its value during month navigation. Each page still shows totals for the entire selected month.

All nine unit tests, lint, type checking, and the production build passed. Chrome checks against isolated PostgreSQL data covered year boundaries, browser history, invalid links, keyboard navigation, mobile layout, search, and empty states. Browsing an unrecorded month and filtering the roster preserved all stored schedules and assignments.

## Phase 7 assignment management

Head Nurses and Admins can create an assignment from the toolbar or an empty cell, edit its type, move it to another nurse or date, and confirm deletion. The Jalali date picker adjusts the available days to the month and year. The Server Action rechecks access for each write, and a database transaction keeps the schedule and assignment consistent across moves.

All eleven unit tests, the PostgreSQL integration test, lint, type checking, and the production build passed. Chrome checks against an isolated database covered duplicate feedback, persistence after reload, stale deletion, a move across Nowruz, cancellation, deletion, and permission changes while editing. Lint excludes a nested tool-managed worktree from the project checks.

## Phase 8 tests and reliability

Added regression tests for protected monthly retrieval, direct assignment Server Action calls, and rollback when PostgreSQL rejects a cross-month write. The tests cover inactive and unassigned nurses, explicit days off, month isolation, all three roles, and missing, expired, and revoked sessions.

All eleven unit tests and four PostgreSQL integration tests passed. Two consecutive integration runs left zero fixture rows. Chrome verified that the production dashboard recovered from sign-in, roster-read, and assignment-write failures and denied a write after the editor’s role changed. Prisma validation, lint, strict type checking, and the production build passed.

## Phase 9 GitHub Actions and release checks

Added the **CI** workflow for pushes and pull requests. Its **Verify** job installs dependencies from the npm lockfile on Node.js 24 and applies the committed migrations to a fresh PostgreSQL 17 service before running the integration suite. The README covers first sign-in, migrations, seeding, and reproducing the CI checks with a dedicated test database. [CI workflow](.github/workflows/ci.yml) · [README](README.md)

The workflow passed actionlint. All CI commands passed locally, including Prisma validation, lint, strict type checking, all eleven unit tests, both migrations, all four integration tests, and the production build.

An isolated Compose build served the app on port `3001` and used a free host port for PostgreSQL because the development database occupied `5433`. The migration service exited successfully, both long-running services became healthy, and the seeded Head Nurse could view all three demo nurses. After `docker compose down` and `docker compose up --wait`, all nine assignments persisted and sign-in succeeded again. The first hosted CI run is pending configuration of a GitHub remote and a push.

## Phase 10 Nurse dashboard

Implemented the regular personnel dashboard at `/`. NURSE sessions see their own read-only weekly Jalali shift calendar, Tehran-local current date, and selected-month working-shift count. The dashboard reuses the existing month navigation and shift colors, and its leave button opens the existing leave-request workflow. Authorization and assignment filtering are enforced on the server using the live session identity.

## Delivery phases

| Phase | Deliverable | Exit checks |
| --- | --- | --- |
| 1. Inspection and design | Inspect Git, the workspace, toolchain, Docker, and ports. Record the approved architecture and roadmap. | Review documented findings, check whitespace and staged files, and commit the three documentation files. |
| 2. Application setup | Scaffold Next.js App Router, strict TypeScript, Tailwind, ESLint, and the module layout. Add the lockfile and `.gitignore`. | Run lint, type checking, and a production build. |
| 3. PostgreSQL and Prisma | Implement the schema, initial migration, repeatable development seed, and `.env.example`. | Validate the schema, run migrations and seed against PostgreSQL, and verify date and uniqueness constraints. |
| 4. Docker Compose | Add a Dockerfile, app and database services, health checks, migration startup, and a dedicated named volume. Document startup and shutdown. | Start the stack on ports `3001` and `5433`, check service health, and verify persistence across restarts. |
| 5. Head Nurse dashboard | Add sign-in and server-side access checks. Render the Persian RTL monthly grid with a sticky nurse column and shift legend. | Check role gating, keyboard access, horizontal scrolling, and loading, empty, and error views. |
| 6. Search and navigation | Add live nurse name filtering and previous/next Jalali month controls backed by the URL. | Test name matching, 29–31 day Jalali months, year boundaries, and conversions across Gregorian February in common and leap years. |
| 7. Assignment management | Add the `تعریف شیفت جدید` button, Persian assignment forms, editing, deletion confirmation, and reassignment. | Verify durable create, update, delete, and move operations, duplicate rejection, and stale edit handling. |
| 8. Tests and reliability | Complete service tests and verify database error handling and access boundaries, including direct Server Action access. | Run the unit and PostgreSQL integration suites, including monthly retrieval and role checks. |
| 9. GitHub Actions and release checks | Add push and pull-request CI. Complete setup, migration, seeding, testing, and CI documentation. | Run the CI commands locally and verify the finished Compose workflow. Check hosted CI when a GitHub remote is configured. |
| 10. Nurse dashboard | Add the authenticated NURSE-only personal shift calendar, month navigation, current-month count, and leave-request entry point. | Verify role gates, personal assignment isolation, monthly counts, Jalali week alignment, shift labels/colors, and read-only UI. |

For each phase, run its checks, fix failures, review the changes, update the project documents, and make a focused local Git commit. Progress reports record completed work, verification results, and the remaining phases. Deployment requires configured infrastructure and credentials.
