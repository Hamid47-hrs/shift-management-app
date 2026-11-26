# Shift Management App

Shift Management App is a hospital scheduling application for nursing staff. The first release covers the Head Nurse’s monthly schedule. Nurses appear in rows and Jalali calendar days appear in columns. The interface is in Persian and reads right to left.

## Project status

Phase 1 records the approved design and delivery plan. The workspace starts with an initialized Git repository. Next.js setup begins in Phase 2, PostgreSQL and seed data follow in Phase 3, and Docker Compose startup is verified in Phase 4.

## Local environment

The Phase 1 inspection found Node.js `24.18.1`, npm `11.16.0`, Git `2.45.2.windows.1`, Docker `29.6.2`, and Docker Compose `5.3.1`. The Windows host showed no listeners or port exclusions for the ports below.

| Service | Host port | Container port |
| --- | --- | --- |
| Next.js | `3001` | `3001` |
| PostgreSQL | `5433` | `5432` |

Port `3000` is reserved for the user’s other application. Compose will use a project-specific network and PostgreSQL volume. The startup, shutdown, environment, migration, seeding, and testing instructions will be added here as the corresponding commands are verified.

## Project documents

- [Project architecture](PROJECT_ARCHITECTURE.md)
- [Development plan](DEVELOPMENT_PLAN.md)
