# Shift Management App

Shift Management App is a hospital scheduling application for nursing staff. Head Nurses and Admins manage the monthly roster, while regular personnel can view their own shifts in a read-only calendar. The interface is in Persian and reads right to left.

## Project status

The Persian RTL dashboard at `/` opens on the current Jalali month in Tehran. Head Nurses and Admins see the staff roster; NURSE accounts see only their own weekly calendar and monthly workload count. Each roster row shows the nurse’s employee number and daily assignments. An empty cell is a free day; shift codes appear only for assigned shifts.

Nurses can navigate Jalali months and use the leave-request button to open the existing request workflow at `/requests?category=LEAVE`. Other users cannot view a Nurse’s personal dashboard.

Each request card contains its own conversation, visible only to the requester and HEAD_NURSE accounts. Messages remain available after a request is approved or rejected, but closed conversations do not accept new messages. Message notifications open the related conversation on the existing requests page.

Use the arrows beside the month heading to move between schedules. A URL such as `/?year=1403&month=12` opens Esfand 1403, including after sign-in. Invalid or incomplete month links return to the current month.

Type part of a nurse’s name to filter the table immediately. Search recognizes common Persian and Arabic letter variants, diacritics, and spacing. The summary counts describe the full selected month. Clearing the field restores the full roster.

Click an active nurse’s empty cell to assign `DAY`. Each click on an assigned cell advances through `DAY → EVENING → NIGHT → LONG → LEAVE → DAY`. A `NIGHT` shift reserves the following date as an empty free day; changing, moving, or deleting that `NIGHT` releases the date without creating an assignment. At least two complete days must separate NIGHT shifts. Monthly workload totals count DAY and EVENING as one unit and NIGHT and LONG as two units; LEAVE and free days count as zero. The badge updates after the server accepts the change. If a scheduling rule blocks it, the roster shows the reason in Persian.

Use **تعریف شیفت جدید** to choose the initial shift type, nurse, and date. The pencil button in an assigned cell opens the full editor. Moves show the source and destination for confirmation. Deletions also require confirmation and leave the cell unassigned.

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

For the first sign-in, set `SEED_HEAD_NURSE_PASSWORD` in `.env` to a development password of 12–128 characters and run the seed from the migration image.

```sh
docker compose run --rm -e SEED_HEAD_NURSE_PASSWORD migrate npm run db:seed
```

Sign in at http://127.0.0.1:3001/sign-in as `demo-head-nurse` with the password supplied on the first seed.

Inspect startup logs with `docker compose logs db migrate app`. Stop the stack with `docker compose down`. The named PostgreSQL volume retains the data for the next startup. Keep `.env` outside version control.

If the default Debian package mirror is unreachable while installing OpenSSL, build with `docker compose build --build-arg DEBIAN_MIRROR=<mirror-base-url>`, then run `docker compose up --wait`. The mirror must serve both the Debian and Debian security repositories.

## Local development

Use Node.js 24, npm, and PostgreSQL 17. To run only PostgreSQL in Compose, configure `.env` as described above and run `docker compose up -d --wait db`. If the Compose app is already running, use `docker compose stop app` to free port `3001` for the host server. For an existing PostgreSQL installation, create a development database, copy `.env.example` to `.env`, and set `DATABASE_URL` to the host connection URL.

Set `SEED_HEAD_NURSE_PASSWORD` in `.env` to a development password of 12–128 characters for the first sign-in. From the repository root, install dependencies, apply the committed migrations, seed the database, and start Next.js.

```sh
npm ci
npm run db:migrate:deploy
npm run db:seed
npm run dev
```

Open http://localhost:3001 and sign in as `demo-head-nurse` with the password supplied on the first seed.

### Migrations, seeding, and sign-in

After editing `prisma/schema.prisma`, run `npm run db:migrate -- --name <change_name>` against the development database and commit the generated SQL in `prisma/migrations/`. Run `npm run db:generate` to refresh the Prisma client. To apply committed migrations to another database, point `DATABASE_URL` at it and run `npm run db:migrate:deploy`. Compose runs this command in the `migrate` service during startup.

The development seed creates the `demo-head-nurse` account, three nurses, and assignments for the current Jalali month in `Asia/Tehran`. Running it again inserts missing demo rows and preserves existing passwords, profiles, and assignments. The sample nurse accounts receive random passwords.

The dashboard reads the live PostgreSQL roster. Sign-in attempts are limited to ten per normalized username in a 15-minute window using PostgreSQL, so the limit is shared across app instances. A successful sign-in clears that username's counter; throttled attempts use the same response as invalid credentials. The sign-out control is in the top bar. Sessions expire after 12 hours, and signing out revokes the session immediately. Production uses a Secure cookie. Access the local Compose stack through its loopback address and use HTTPS on deployed hosts.

## Continuous integration

GitHub Actions runs the **CI** workflow on pushes and pull requests. The **Verify** job uses a Linux runner, Node.js 24, the committed npm lockfile, and a fresh PostgreSQL 17 service. Its database credentials belong to that job only. The workflow runs with read-only repository access and requires no repository secrets. Under **Actions → CI**, open a run and select **Verify** to see the output for each command. [Workflow file](.github/workflows/ci.yml)

### Run the CI checks locally

Create a dedicated PostgreSQL 17 test database. With the default Compose database user, run `docker compose exec db createdb -U shift_management shift_management_test` once. The integration suite creates and removes its own fixtures.

In a fresh terminal, set both URLs to that test database. Replace `PASSWORD` below with the URL-encoded password for your test connection.

**PowerShell**

```powershell
$env:TEST_DATABASE_URL = 'postgresql://shift_management:PASSWORD@127.0.0.1:5433/shift_management_test'
$env:DATABASE_URL = $env:TEST_DATABASE_URL
```

**Bash**

```sh
export TEST_DATABASE_URL='postgresql://shift_management:PASSWORD@127.0.0.1:5433/shift_management_test'
export DATABASE_URL="$TEST_DATABASE_URL"
```

Run the following commands in that terminal, in workflow order.

```sh
npm ci
npm run db:validate
npm run lint
npm run typecheck
npm test
npm run db:migrate:deploy
npm run test:integration
npm run build
```

`npm run typecheck` generates the Prisma client and Next.js route types before running TypeScript. When running tests on their own in a fresh checkout, generate the client first with `npm run db:generate`. The integration suite exercises monthly roster reads, concurrent assignment writes, rollback, and the assignment Server Action with PostgreSQL-backed roles and sessions.

To serve the production build locally, stop the development server and run `npm run start` from a terminal configured for the development database. Open http://localhost:3001.

## Project documents

- [Project architecture](PROJECT_ARCHITECTURE.md)
- [Development plan](DEVELOPMENT_PLAN.md)
