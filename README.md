# Shift Management App

Shift Management App is a hospital scheduling application for nursing staff. The first release covers the Head Nurse’s monthly schedule. Nurses appear in rows and Jalali calendar days appear in columns. The interface is in Persian and reads right to left.

## Project status

The Next.js scaffold serves a Persian RTL landing page. PostgreSQL and seed data follow in Phase 3, and Docker Compose startup is scheduled for Phase 4.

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

## Planned Docker ports

| Service | Host port | Container port |
| --- | --- | --- |
| Next.js | `3001` | `3001` |
| PostgreSQL | `5433` | `5432` |

Port `3000` is reserved for the user’s other application. Compose will use a project-specific network and PostgreSQL volume. The startup, shutdown, environment, migration, seeding, and testing instructions will be added here as the corresponding commands are verified.

## Project documents

- [Project architecture](PROJECT_ARCHITECTURE.md)
- [Development plan](DEVELOPMENT_PLAN.md)
