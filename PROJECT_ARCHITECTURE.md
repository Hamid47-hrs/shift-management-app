# Project architecture

## Scope and technology

The application provides a Persian, right-to-left schedule dashboard for Head Nurses and Admins and a personal read-only shift dashboard for NURSE accounts. Schedule operations remain restricted to `HEAD_NURSE` and `ADMIN`; the personal dashboard resolves the signed-in Nurse’s profile server-side and only reads that Nurse’s assignments. Leave and shift-change requests use the separate request workflow.

The scaffold uses Next.js 16 with App Router, React 19, strict TypeScript 6, Tailwind CSS 4 through PostCSS, and ESLint 10 with JavaScript, TypeScript, React Hooks, and Next.js Core Web Vitals rules. npm records the dependency tree in `package-lock.json`. Prisma 7 uses its PostgreSQL driver adapter for database access. Zod validates database and seed configuration.

## Repository layout

```text
src/
  app/                     Pages, layouts, and Server Actions
  components/ui/           Shared form, dialog, and feedback components
  features/schedule/       Schedule grid, month controls, search, and forms
  features/nurse-dashboard/ Personal read-only Jalali shift calendar
  server/auth/             Sign-in, sessions, and authorization
  server/db/               Prisma client construction
  server/schedule/         Schedule rules and Prisma queries
  server/nurse-dashboard/  Session-scoped personal shift reads
  lib/calendar/            Jalali conversion, month arithmetic, and formatting
  lib/config/              Validated environment and application settings
prisma/                    Database schema, migrations, and seed script
tests/                     Unit and PostgreSQL integration tests
.github/workflows/         Continuous integration
```

The `@/` import alias resolves within `src`. Prisma generates client code under `src/generated/prisma`. Migration SQL is tracked in `prisma/migrations`, and the client is generated from the schema during checks and builds.

The schedule page validates the Jalali `year` and `month` query parameters with Zod. The page and schedule service check the current session and role before loading the roster. A server-side Prisma query selects nurse identities and assignments for the displayed month. The client filters the loaded rows by name as the user types. Month totals are computed from the complete roster. Assignment forms submit to a Server Action that checks the current database role, validates the command with Zod, and revalidates the dashboard after a write or conflict.

At `/`, a `NURSE` session receives a separate read-only weekly calendar. The personal schedule service accepts only a Jalali month, obtains the user from the live session, and queries assignments through that user’s Nurse profile. The rendered calendar aligns dates Saturday through Friday and uses the shared shift color definitions. Monthly workload units are calculated centrally: DAY and EVENING count once, NIGHT and LONG twice, and LEAVE zero.

## Data model

| Model | Fields and constraints |
| --- | --- |
| `User` | `id`, `fullName`, unique `username`, `passwordHash`, `role`, `createdAt`, `updatedAt`. A user can have one nurse profile. |
| `Session` | SHA-256 `tokenHash` primary key, foreign key `userId`, and indexed `expiresAt`. Deleting a user cascades to their sessions. |
| `Nurse` | `id`, unique foreign key `userId`, unique `employeeNumber`, `isActive`, `createdAt`, `updatedAt`. A nurse can have many assignments. |
| `ShiftSchedule` | `id`, Jalali `year`, Jalali `month`, `createdAt`, `updatedAt`. The pair `(year, month)` is unique. |
| `ShiftAssignment` | `id`, foreign keys `scheduleId` and `nurseId`, `date`, `shiftType`, `revision`, `createdAt`, `updatedAt`. Each `(nurseId, date)` is unique. Index `(scheduleId, date)` supports monthly retrieval. |
| `Request` | `id`, requester, optional reviewer, category, body, status, and timestamps. Request status and reviewer continue to be changed only by the existing review action. |
| `RequestMessage` | `id`, required foreign keys to one `Request` and its sender, body, and `createdAt`. Request deletion cascades to its messages. |
| `RequestMessageRead` | Composite key `(messageId, recipientId)` and nullable `readAt`. Each recipient has independent read state for a message. |
| `Notification` | Existing recipient and optional request relations, with optional `requestMessageId` linking message notifications to their conversation. |

Prisma enums define the roles `ADMIN`, `HEAD_NURSE`, and `NURSE`, and the shift types `DAY`, `EVENING`, `NIGHT`, `LONG`, and `LEAVE`. Assignment dates use PostgreSQL `DATE` with Gregorian calendar values. Audit timestamps use `timestamptz` and represent UTC instants. The initial SQL migration restricts schedule months to `1`–`12`, enforces nonnegative assignment revisions, and prevents deletion of records referenced by assignments. Future leave and shift-change request models can reference users, nurses, and assignments through foreign keys.

Username-based sign-in validates credentials on the server and verifies the seeded scrypt hash. PostgreSQL stores a SHA-256 hash of the normalized username and a capped attempt counter to allow ten sign-in attempts per 15-minute database-time window across app instances; a successful sign-in clears the counter. The browser receives a random 256-bit token in an HttpOnly, SameSite=Lax cookie with Secure enabled in production. PostgreSQL stores its digest and a 12-hour expiry. Protected reads check expiry and the user’s current database role. Signing out deletes the session. The development seed uses a transaction and skips conflicting inserts to preserve existing accounts and assignments.

## Request conversations

The existing `/requests` page renders each request’s conversation directly inside its card. Only the request creator and current `HEAD_NURSE` users can load or send messages; server actions resolve identity from the live session and never accept a sender ID. All current Head Nurses are notified of a requester’s message, with an independent read receipt per recipient, matching the existing unassigned-reviewer workflow. Reading the request list does not mark messages read; opening an authorized conversation marks only that user’s received messages and related notifications read.

Messages can be sent while a request is pending. Approval and rejection preserve the history and close the conversation. Message notifications link to the request card and expand its conversation. The client refreshes an open conversation periodically; request deletion cascades to messages and read receipts, and message notifications are removed with their messages.

## Calendar and schedule behavior

- The URL identifies the displayed Jalali year and month. The default month is based on `Asia/Tehran`. One calendar module handles Jalali month lengths of 29, 30, or 31 days, date conversion across Gregorian month boundaries, and month navigation across Jalali year boundaries.
- The grid shows every day of the selected month, with Persian weekday and date headers. The nurse column stays visible during horizontal scrolling. Live search matches names case-insensitively where applicable and normalizes common Persian and Arabic character variants.
- All nurses appear in the grid, including inactive nurses whose schedules may need to be reviewed. New assignments and moves to another nurse require an active destination nurse. Existing assignments remain editable.
- The first assignment creates its monthly schedule in the same transaction. The service derives the schedule month from the assignment date. A reassignment across months updates the date and schedule together. Duplicate destinations produce a conflict, and revision checks detect stale edits and deletions.
- Assignment writes lock affected nurse rows in a consistent order, serializing dependent writes and monthly-limit checks. Each update checks the submitted revision in its write predicate and increments it atomically. Deletion also checks the revision.
- A `NIGHT` assignment requires the following calendar date to remain empty. No assignment is stored for that rest day, and server-side checks apply to every write path. Editing, moving, or deleting a NIGHT naturally releases its former following date. NIGHT assignments require two complete days between them.
- Deletion requires explicit confirmation. Validation and conflict messages appear in Persian. The grid has loading, empty, and error states.

| Shift | Symbol | Background |
| --- | --- | --- |
| `DAY` | D | Green |
| `EVENING` | E | Yellow |
| `NIGHT` | N | Red |
| `LONG` | L | Violet |
| `LEAVE` | X | Gray |

A free day is represented only by a missing assignment and appears as an empty cell. The monthly workload maximum remains configured centrally and is enforced using the same weighted units shown in monthly totals.

## Runtime and verification

Docker Compose publishes Next.js on `127.0.0.1:3001` and PostgreSQL on `127.0.0.1:5433`, with PostgreSQL using port `5432` inside the Compose network. A project-scoped named volume stores PostgreSQL data. Connection settings and credentials come from the environment.

The Dockerfile shares an npm dependency stage between the Next.js build and the database tooling image. The app image serves Next.js standalone output as a non-root user. Compose runs migrations through a one-shot service after PostgreSQL passes its TCP health check. The app starts after the migration service exits successfully and exposes an HTTP health check.

Unit tests cover calendar arithmetic, search, password verification, and input validation. Integration tests call the protected roster service and the assignment Server Action with PostgreSQL-backed sessions. The test runner supplies Next.js cookie and cache adapters through its own TypeScript configuration. The suite checks all three roles, session expiry and revocation, concurrent writes, conflict handling, and transaction rollback.

On pushes and pull requests, GitHub Actions starts a PostgreSQL 17 service for the verification job. The Linux runner installs the locked dependencies on Node.js 24, validates the Prisma schema, runs lint, generates the client and route types for strict type checking, and runs the unit tests. It then applies committed migrations to the empty test database, runs the PostgreSQL integration suite, and builds Next.js for production. [CI workflow](.github/workflows/ci.yml)
