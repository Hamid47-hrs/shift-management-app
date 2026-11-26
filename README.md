# Shift Management App

Shift Management App is a hospital scheduling application for nursing staff. The first release covers the Head Nurse’s monthly schedule. Nurses appear in rows and Jalali calendar days appear in columns. The interface is in Persian and reads right to left.

## Project status

The Next.js scaffold serves a Persian RTL landing page. Prisma defines the schedule database and includes an initial PostgreSQL migration and development seed. Docker Compose startup is scheduled for Phase 4.

## Local environment

Use Node.js 24 and npm. The scaffold was set up with Node.js `24.18.1` and npm `11.16.0`.

```sh
npm ci
npm run dev
```

Open http://localhost:3001. Stop the development server with `Ctrl+C`.

## Checks and production build

```sh
npm run lint
npm run typecheck
npm run build
npm run start
```

`npm run typecheck` generates Next.js route types before running TypeScript. `npm run start` serves the production build on port `3001`. Stop the development server before starting the production server.

## PostgreSQL setup

Use a development PostgreSQL 17 database. Copy `.env.example` to `.env` and set `DATABASE_URL` to the database connection URL. The example uses host port `5433`. URL-encode special characters in the username or password. Set `SEED_HEAD_NURSE_PASSWORD` to a local development password of at least 12 characters when seeding.

```sh
npm run db:validate
npm run db:migrate:deploy
npm run db:seed
```

The seed creates the `demo-head-nurse` account, three demo nurses, and assignments for the current Jalali month in `Asia/Tehran`. Running it again inserts missing demo rows and preserves existing passwords, profiles, and assignments. The sample nurse accounts receive random passwords. Keep `.env` outside version control.

Use `npm run db:migrate -- --name <change_name>` to create a migration after editing `prisma/schema.prisma`. Use `npm run db:migrate:deploy` to apply committed migrations to an existing database. `npm run db:generate` regenerates the Prisma client. Build, type-check, and seed commands generate the client automatically.

## Planned Docker ports

| Service | Host port | Container port |
| --- | --- | --- |
| Next.js | `3001` | `3001` |
| PostgreSQL | `5433` | `5432` |

Port `3000` is reserved for the user’s other application. Compose will use a project-specific network and PostgreSQL volume. Startup, shutdown, and test commands will be documented as those phases are verified.

## Project documents

- [Project architecture](PROJECT_ARCHITECTURE.md)
- [Development plan](DEVELOPMENT_PLAN.md)
