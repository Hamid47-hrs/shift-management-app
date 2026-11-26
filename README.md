# Shift Management App

Shift Management App is a hospital scheduling application for nursing staff. The first release covers the Head Nurse’s monthly schedule. Nurses appear in rows and Jalali calendar days appear in columns. The interface is in Persian and reads right to left.

## Project status

The Persian RTL dashboard at `/` opens on the current Jalali month in Tehran. Head Nurses and Admins sign in at `/sign-in`. Each row shows the nurse’s employee number and daily assignments. Empty cells indicate an unassigned date, and a white dash indicates an explicitly assigned day off.

Use the arrows beside the month heading to move between schedules. A URL such as `/?year=1403&month=12` opens Esfand 1403, including after sign-in. Invalid or incomplete month links return to the current month.

Type part of a nurse’s name to filter the table immediately. Search recognizes common Persian and Arabic letter variants, diacritics, and spacing. The summary counts describe the full selected month. Clearing the field restores the full roster.

Use **تعریف شیفت جدید** or select an active nurse’s empty cell to create an assignment. Select an existing shift to edit its type, nurse, or Jalali date. Moving a shift shows the source and destination for confirmation. Deleting a shift also requires confirmation and leaves the cell unassigned. If another editor has changed the assignment, close the form and reopen the updated cell.

## Docker Compose

1. Copy `.env.example` to `.env`. Set `POSTGRES_PASSWORD` and use the same PostgreSQL credentials in `DATABASE_URL` and `DOCKER_DATABASE_URL`. URL-encode special characters in the URLs. The host URL connects to `127.0.0.1:5433`. The container URL connects to `db:5432`.
2. Build and start the stack, then check its status.

   ```sh
   docker compose up --build --wait
   docker compose ps --all
   ```

3. Open http://127.0.0.1:3001. PostgreSQL and the app should be healthy, and the `migrate` service should have exited with code `0`.

| Service | Host address | Container port |
| --- | --- | --- |
| Next.js | `127.0.0.1:3001` | `3001` |
| PostgreSQL | `127.0.0.1:5433` | `5432` |

The `shift-management-app` Compose project owns its network and PostgreSQL volume. Port `3000` is reserved for the other application. The default Node.js and PostgreSQL images come from Docker Official Images on public ECR. To use a different image source, set `NODE_IMAGE` or `POSTGRES_IMAGE` in `.env`.

To load sample data, set `SEED_HEAD_NURSE_PASSWORD` in `.env` and run the seed from the migration image.

```sh
docker compose run --rm -e SEED_HEAD_NURSE_PASSWORD migrate npm run db:seed
```

Inspect startup logs with `docker compose logs db migrate app`. Stop the stack with `docker compose down`. The named PostgreSQL volume retains the data for the next startup. Keep `.env` outside version control.

If the default Debian package mirror is unreachable while installing OpenSSL, build with `docker compose build --build-arg DEBIAN_MIRROR=<mirror-base-url>`, then run `docker compose up --wait`. The mirror must serve both the Debian and Debian security repositories.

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
npm test
npm run typecheck
npm run build
npm run start
```

`npm run typecheck` generates Next.js route types before running TypeScript. `npm run start` serves the production build on port `3001`. Stop the development server before starting the production server.

Run `npm run test:integration` with `TEST_DATABASE_URL` set to a dedicated PostgreSQL test database. First apply the project migrations to that database with `DATABASE_URL` set to the same test connection and `npm run db:migrate:deploy`. Generate the client with `npm run db:generate`. The suite creates and cleans up its own users, sessions, nurses, schedules, and assignments.

The integration tests cover monthly roster retrieval, concurrent assignment creation, edits and moves, rollback after a failed write, and direct calls to the assignment Server Action. A test cookie jar and cache invalidation recorder supply the Next.js request context. Sessions, roles, and schedule data are read from PostgreSQL.

## PostgreSQL setup

Use a development PostgreSQL 17 database. Copy `.env.example` to `.env` and set `DATABASE_URL` to the database connection URL. The example uses host port `5433`. URL-encode special characters in the username or password. Set `SEED_HEAD_NURSE_PASSWORD` to a local development password of at least 12 characters when seeding.

```sh
npm run db:validate
npm run db:migrate:deploy
npm run db:seed
```

The seed creates the `demo-head-nurse` account, three demo nurses, and assignments for the current Jalali month in `Asia/Tehran`. Running it again inserts missing demo rows and preserves existing passwords, profiles, and assignments. The sample nurse accounts receive random passwords. Keep `.env` outside version control.

For a first sign-in, run the development seed and enter `demo-head-nurse` with the password supplied on the first seed. The dashboard reads the live PostgreSQL roster. The sign-out control is in the top bar. Sessions expire after 12 hours, and signing out revokes the session immediately. Production uses a Secure cookie. Access the local Compose stack through the loopback address in the Docker instructions and use HTTPS on deployed hosts.

Use `npm run db:migrate -- --name <change_name>` to create a migration after editing `prisma/schema.prisma`. Use `npm run db:migrate:deploy` to apply committed migrations to an existing database. `npm run db:generate` regenerates the Prisma client. Build, type-check, and seed commands generate the client automatically.

## Project documents

- [Project architecture](PROJECT_ARCHITECTURE.md)
- [Development plan](DEVELOPMENT_PLAN.md)
