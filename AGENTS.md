# Shift Management App

This repository contains the Persian, right-to-left Head Nurse dashboard for hospital scheduling. Head Nurses and Admins can manage the roster. Nurse self-service, dedicated Admin and Nurse dashboards, and leave or shift-change requests are future modules.

## Where to make changes

| Area | Location and responsibility |
| --- | --- |
| App Router | `src/app/page.tsx` assembles the protected dashboard at `/`. Sign-in lives in `src/app/sign-in/`. The root layout, global styles, loading view, and error boundary live in `src/app/`. |
| Schedule UI | `src/features/schedule/` contains the roster table, search, month navigation, assignment dialog, Jalali date fields, and shift legend. Reuse `shift-types.tsx` for shift labels and badges. Shared UI lives in `src/components/ui/`. |
| Schedule reads and writes | `src/server/schedule/month.ts` loads the roster for a Jalali month. `src/app/assignment-actions.ts` checks the current user and validates input with `src/features/schedule/assignment-schema.ts`. `src/server/schedule/write-assignment.ts` applies the change in a PostgreSQL transaction. |
| Authentication and database access | `src/server/auth/` owns password verification, sessions, and role checks. `src/server/db/` owns Prisma client construction and reuse. Keep database queries and credentials on the server. |
| Calendar and configuration | `src/lib/calendar/` owns Jalali conversion, month validation, and URL navigation. `src/lib/config/` owns application settings and environment validation. The `@/` alias resolves to `src/`. |
| Schema and migrations | Edit `prisma/schema.prisma` and commit migration SQL in `prisma/migrations/`. `prisma/seed.ts` loads development data. Regenerate `src/generated/prisma/` with `npm run db:generate` after schema changes. |
| Tests | `tests/` contains unit tests. `tests/integration/` exercises real PostgreSQL reads and writes, including direct Server Action calls. Its request adapter supplies the Next.js cookie and cache APIs. |

## Scheduling rules

- Check the live session and current database role on protected reads and on every mutation. Only `HEAD_NURSE` and `ADMIN` have dashboard access. Validate incoming commands on the server with Zod.
- A `User` can have multiple sessions and one optional `Nurse` profile. A `ShiftAssignment` belongs to one nurse and one monthly `ShiftSchedule`. Preserve the unique keys on schedule `(year, month)` and assignment `(nurseId, date)`.
- Display Jalali dates and use `Asia/Tehran` to determine the current day. Store assignment dates as Gregorian PostgreSQL `DATE` values and audit timestamps as `timestamptz`. A month link such as `/?year=1403&month=12` uses Jalali values.
- Reading an empty month leaves the database untouched. Create the monthly schedule with its first assignment in one transaction. Move the date, nurse, and schedule together. Match the submitted revision on updates and deletions, and increment it on update.
- Include inactive nurses when reading the roster. Creating an assignment or moving it to another nurse requires an active destination nurse. Keep existing assignments editable and confirm moves and deletions.
- Use the five shift statuses consistently. Render `DAY` (green `D`), `EVENING` (yellow `E`), `NIGHT` (red `N`), `OFF` (white `-`), and `LEAVE` (gray `×`). A missing row renders as an empty cell. An explicit `OFF` is a stored assignment.
- Keep the nurse column visible during horizontal scrolling. Name search filters the loaded rows locally and accounts for Persian and Arabic spelling variants. Summary counts cover the entire selected month.

## Development and verification

Use Node.js 24 and npm with the committed lockfile. The app uses Next.js App Router, strict TypeScript, Tailwind CSS, Prisma, and PostgreSQL.

- Install with `npm ci` and run locally with `npm run dev`. Use `npm run lint`, `npm test`, `npm run typecheck`, and `npm run build` to check changes.
- For database changes, run `npm run db:validate`. Run `npm run test:integration` against a dedicated PostgreSQL test database using `TEST_DATABASE_URL`. Apply committed migrations to that database first with `DATABASE_URL` pointing to it and `npm run db:migrate:deploy`.
- Use `.env.example` for configuration and keep credentials in an ignored `.env` or the environment. Compose publishes the app on host port `3001` and PostgreSQL on `5433`. Containers reach PostgreSQL at `db:5432`. Port `3000` is reserved for another application.
- Start with `docker compose up --build --wait`. Compose waits for database health and successful migrations before starting the app. Use `docker compose down` for a shutdown that preserves the named database volume.

See the [README](README.md) for setup and seeding, [project architecture](PROJECT_ARCHITECTURE.md) for design details, and [development plan](DEVELOPMENT_PLAN.md) for phase status and verification history.
