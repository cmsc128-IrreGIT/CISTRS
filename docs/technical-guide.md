# CISTRS Technical Guide

This guide supplements the [project README](../README.md) with local setup instructions, operational workflows and verification details. The API and Prisma schema remain the references for exact resource contracts and database models.

## Local Development

### Environment Configuration

Install the repository dependencies as described in the [README](../README.md#installation-and-setup). Create a dedicated local PostgreSQL database, then create `backend/.env` with the following development configuration:

```env
DATABASE_URL="postgresql://USER:PASSWORD@localhost:5432/DATABASE_NAME"
JWT_SECRET="REPLACE_WITH_A_RANDOM_SECRET_OF_AT_LEAST_32_CHARACTERS"
SEED_DEFAULT_PASSWORD="REPLACE_WITH_A_DEVELOPMENT_PASSWORD"
PORT=5000
NOTIFICATION_JOBS=off
```

| Variable                | Purpose                                                                                                                |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`          | PostgreSQL connection used by Prisma.                                                                                  |
| `JWT_SECRET`            | Secret used for JWT signing and verification; at least 32 characters. Replace the example with a secure random secret. |
| `SEED_DEFAULT_PASSWORD` | Password used for seeded development accounts. Required when running the seeder.                                       |
| `PORT`                  | Backend port; defaults to `5000`.                                                                                      |
| `JWT_EXPIRES_IN`        | Optional token lifetime; defaults to `8h`.                                                                             |
| `NOTIFICATION_JOBS`     | Set to `off` when local testing should not run the scheduled notification jobs.                                        |

The frontend defaults to `http://localhost:5000/api`. For a different backend address, set the following in `frontend/.env`:

```env
VITE_API_BASE_URL=http://localhost:5000/api
```

Do not commit actual `.env` files, credentials or secrets. Use isolated development data rather than live operational records. Optional external notification credentials belong on the backend only.

### Database Preparation

From the project root, enter the backend directory and apply the committed migrations:

```bash
cd backend
npx prisma migrate status
npx prisma migrate deploy
npx prisma generate
npx prisma db seed
cd ..
```

Run the seed command against a dedicated development database. Prisma 7 requires explicit client generation and seeding. Use the approved seed accounts and the locally configured seed password for sign-in. See [Backend Database Setup](../backend/README.md) for PostgreSQL installation and seed account information.

Do not reset a shared database, modify committed migrations that have already been applied, or use schema introspection to overwrite the team's Prisma schema.

### Start and Verify

Run in separate terminals from the project root:

```bash
npm --prefix backend run dev
```

```bash
npm --prefix frontend run dev
```

Check `http://localhost:5000/api/health` to confirm the backend is reachable. Open the Vite URL, sign in, and verify that the assigned workspace and records load. The health endpoint does not establish that all database-dependent workflows succeed.

## Operational Workflows

The following workflows describe the supported application paths. Access and available actions depend on backend feature grants and record scope.

### Aircraft and Maintenance

Aircraft records hold fleet information, status history, technical work, documents and registration or airworthiness compliance records. The Maintenance workspace provides fleet-wide and aircraft-specific AD and CPCP registers. Authorized users can create requirements, monitor calendar and flight-hour deadlines, and record accomplishment information. Maintenance users may consult available stock without gaining inventory write permissions.

```mermaid
flowchart TD
    A[Aircraft record] --> B[Review technical and compliance records]
    B --> C[Open AD or CPCP register]
    C --> D[Review date and flight-hour deadlines]
    D --> E{Authorized maintenance update needed?}
    E -->|No| F[Continue monitoring]
    E -->|Yes| G[Open requirement details]
    G --> H[Consult stock availability if needed]
    H --> I[Enter accomplishment or schedule details]
    I --> J[Validate and save]
    J --> K[Refresh maintenance record and dashboard data]
```

Stock lookup is optional. It does not automatically issue parts, adjust inventory or complete a maintenance record.

### Inventory and Stock Availability

Authorized inventory users maintain parts, quantities, categories, units and storage locations. Opening stock and subsequent receipts, issues, returns and corrections follow the applicable validation and review steps. The system retains stock movement and change history. Restock requests have their own status tracking; a request is not itself a stock receipt.

| Operation                    | Behavior                                                                                                                                             |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Receive stock                | Record incoming stock with quantity and applicable transaction details.                                                                              |
| Issue stock                  | Record outgoing stock with aircraft, recipient, date, purpose and work reference where applicable.                                                   |
| Return or correct stock      | Record the supported return or adjustment and preserve the corresponding history.                                                                    |
| Restock request              | Submit and monitor requests using the supported status and date rules.                                                                               |
| Decommission item            | Record a reason and remove the item from active use while retaining history.                                                                         |
| Read-only stock availability | Show active items with positive available stock; search by item or part number, filter by category, location and stock status, and paginate results. |

### Technical Logbook

The guided flight-record form groups aircraft and crew information, route and timing fields, and other flight details before review and submission. Fuel records are accessible through supported flight workflows. Authorized users can review saved sectors and export records to CSV using aircraft and date-range criteria. Pilot dashboards show the latest assigned flight and applicable personal reminders.

### Personnel, Accounts and Availability

Personnel records cover employment information, contact details, qualifications, documents, licenses, training and photographs. Basic directory visibility differs from private personnel record access. Account administration links users to employees and assigned positions; personal profile correction requests provide a separate route for requesting changes.

Eligible users can record or change their own availability. Personal date ranges include both endpoints and cannot overlap an existing record. Authorized staff-wide management is separate from personal availability. Notes remain associated with their corresponding record.

### Reference Data and Workspace Preferences

Reference data provides approved values for operational forms. Supported catalogs can be searched, extended, disabled and restored. Disabled values remain in the catalog for historical consistency. Supported uniqueness rules prevent duplicate values and inventory unit aliases.

Catalogs include aircraft and flight types and statuses, delay categories, inventory categories, units, suppliers, manufacturers, locations and storage areas, personnel categories, employment statuses, bases, positions, licenses, renewals, training, departments, work types, document types and AD categories. Available actions vary by catalog.

Personal preferences include sidebar position and collapsed state, Back button position, and Standard or High contrast display. They do not alter operational records or grant new access.

## Data and Access Rules

| Domain                     | Logical record groups                                                                                |
| -------------------------- | ---------------------------------------------------------------------------------------------------- |
| Identity and authorization | Accounts, employees, positions, granted features.                                                    |
| Aircraft and maintenance   | Aircraft, status history, technical work, documents, compliance records, AD and CPCP tasks.          |
| Inventory                  | Parts, storage locations, stock quantities, stock movements, restock requests and lifecycle records. |
| Flight operations          | Flight sectors, crew, timing details, fuel records and reference values.                             |
| Personnel                  | Employment details, availability, qualifications, training and documents.                            |
| System records             | Reference catalogs, notifications and audit events.                                                  |

Use the [ERD](../backend/ERD.md) for the entity-relationship reference and the [Prisma schema](../backend/prisma/schema.prisma) for exact current definitions. [Migrations](../backend/prisma/migrations/) track schema and data changes.

The shared frontend API client sends bearer tokens from session storage. Protected Express routes verify authentication and check the applicable feature grants. Private personnel records and supported personal workflows use additional scope checks. Frontend route guards and hidden action controls are not substitutes for backend enforcement.

Backend passwords are hashed using bcrypt. Login attempts are rate-limited, inactive accounts are rejected, and expired or invalid session tokens require sign-in again. The database remains the persistent source of operational data. Supported lifecycle operations preserve historical records; optimistic locking helps detect conflicting updates on applicable records.

See the [API reference](../backend/API_DOCUMENTATION.md) and [permission definitions](../backend/src/config/permissions.ts) for implementation details. Where a guide differs from the checked-out implementation, confirm the current route, service and schema before changing a contract.

## Development and Verification

### Automated Checks

| Command (from project root)                                                          | Purpose                                                                     |
| ------------------------------------------------------------------------------------ | --------------------------------------------------------------------------- |
| `npm run check`                                                                      | Run both lint checks, type checks, production builds and formatting checks. |
| `npm --prefix frontend run test`                                                     | Run the frontend regression suite.                                          |
| `npm --prefix frontend run test -- --maxWorkers=1 --testTimeout=60000`               | Run the complete frontend suite serially with an extended timeout.          |
| `npm --prefix frontend run test -- tests/screens/maintenance_dialog_layout.test.tsx` | Run a focused maintenance dialog test file.                                 |
| `npm run format:check`                                                               | Check formatting without editing files.                                     |

Backend database-dependent verification scripts are exposed through the backend package scripts, including `test:rbac`, `test:personnel`, `test:inventory`, `test:maintenance`, `test:logbook` and `test:notification`. Review their data requirements and target database before running them. Do not run destructive fixture operations against shared or production data.

The root `npm test` is not the frontend regression command. GitHub Actions runs the repository quality checker for pushes and pull requests targeting `dev` and `main` in the inspected workflow. Run regression tests separately before integration.

### Manual Verification

Automated frontend tests cover user interaction and simulated API responses; they do not establish full live-backend behavior. On a configured development database, verify representative workflows:

- Sign in with each supported workspace role; check route access and direct API authorization.
- Add and update aircraft, maintenance, inventory, logbook and personnel records. Refresh the page and confirm saved data remains available.
- Verify maintenance due dates and hours, stock quantities, compliance and qualification alerts against the source records.
- Check draft recovery, inline validation, retry behavior, search, filtering, and pagination.
- Verify supported document and photo uploads and CSV export using representative files.
- Test desktop and mobile layouts, keyboard navigation and both contrast preferences.
- Confirm that read-only stock lookup and personal record views cannot perform unauthorized mutations.

### Collaboration

Keep feature changes focused. Coordinate work on shared components, schema migrations, permissions and reference catalogs with the affected modules. Run relevant tests and `npm run check` before integrating changes.

The recorded `feat/system-refinements` checkpoint (`4a5d759`) passed all quality checks and 545 frontend tests across 66 test files on December 9, 2026. The result applies to that tested state only. It does not establish production deployment status or guarantee that later branch integrations are conflict-free.
