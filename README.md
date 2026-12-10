# CISTRS — Shuttle Air

CISTRS is a web-based inventory and technical records management system developed for **CMSC 128 — Software Engineering** at the University of the Philippines Visayas. It supports Shuttle Air in managing aircraft records, maintenance requirements, parts and supplies, flight operations, and personnel within a single workspace.

Role-specific dashboards connect operational information with the records that authorized personnel need to monitor and manage. The application uses React and TypeScript for the frontend, Express for the backend, and Prisma with PostgreSQL for data persistence.

## Features

| Module                          | Implemented capabilities                                                                                                                                                                                                                  |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Dashboard**                   | Role-specific overviews, aircraft status, maintenance deadlines and accomplishments, stock and restock monitoring, compliance and qualification alerts, pilot availability and latest assigned flight, authorized activity history.       |
| **Aircraft**                    | Fleet records, aircraft photos, status and status history, maintenance work records, document upload and replacement, registration and airworthiness compliance.                                                                          |
| **Maintenance**                 | Fleet-wide and aircraft-specific AD and CPCP registers; creation, viewing and editing of requirements; date- and flight-hour-based deadlines; accomplishment details; read-only stock availability.                                       |
| **Inventory**                   | Parts and supplies, item photos, opening stock, storage locations, stock receipt, issuance, return and correction; restock requests, stock and change history, low-stock monitoring and decommissioning.                                  |
| **Technical Logbook**           | Flight sector records, permanent flight references where supported, crew and aircraft assignments, route and event timing, fuel information, guided entry and review, filtered CSV export.                                                |
| **Personnel**                   | Staff directory, employee profiles and photos, employment details, licenses, qualifications, training, documents, availability calendars and notes, personal record correction requests.                                                  |
| **Account Management**          | Assigned-account sign-in, session restoration, sign-out confirmation, profile access, account creation and deactivation, position-based feature permissions, sign-in assistance.                                                          |
| **Settings and Reference Data** | Personal sidebar and Back button preferences; persistent Light, Dark and System themes where available; Standard and High contrast modes; catalog search, creation, disabling and restoration; duplicate-value and unit-alias validation. |
| **Notifications and Audit**     | Personal notification inbox, unread counts, individual and bulk read actions, operational reminders, authorized audit and change history.                                                                                                 |
| **Shared Workspace**            | Responsive navigation, search, filters, pagination, reusable date and time controls, form validation, supported draft recovery, confirmation dialogs and contextual help.                                                                 |

AD refers to **Airworthiness Directive**; CPCP refers to **Corrosion Prevention and Control Program**. Management actions and record visibility depend on the assigned feature permissions.

## Tech Stack

<p align="center">
    <img src="https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB" alt="React">
    <img src="https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript">
    <img src="https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white" alt="Vite">
    <img src="https://img.shields.io/badge/Tailwind_CSS-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white" alt="Tailwind CSS">
    <img src="https://img.shields.io/badge/React_Router-CA4245?style=for-the-badge&logo=reactrouter&logoColor=white" alt="React Router">
</p>

<p align="center">
    <img src="https://img.shields.io/badge/Node.js-339933?style=for-the-badge&logo=nodedotjs&logoColor=white" alt="Node.js">
    <img src="https://img.shields.io/badge/Express.js-000000?style=for-the-badge&logo=express&logoColor=white" alt="Express.js">
    <img src="https://img.shields.io/badge/Prisma-2D3748?style=for-the-badge&logo=prisma&logoColor=white" alt="Prisma">
    <img src="https://img.shields.io/badge/PostgreSQL-4169E1?style=for-the-badge&logo=postgresql&logoColor=white" alt="PostgreSQL">
</p>

<p align="center">
    <img src="https://img.shields.io/badge/Vitest-6E9F18?style=for-the-badge&logo=vitest&logoColor=white" alt="Vitest">
    <img src="https://img.shields.io/badge/Testing_Library-E33332?style=for-the-badge&logo=testinglibrary&logoColor=white" alt="React Testing Library">
    <img src="https://img.shields.io/badge/ESLint-4B32C3?style=for-the-badge&logo=eslint&logoColor=white" alt="ESLint">
    <img src="https://img.shields.io/badge/Prettier-F7B93E?style=for-the-badge&logo=prettier&logoColor=black" alt="Prettier">
</p>

<p align="center">
    <img src="https://img.shields.io/badge/Figma-F24E1E?style=for-the-badge&logo=figma&logoColor=white" alt="Figma">
    <img src="https://img.shields.io/badge/Git-F05032?style=for-the-badge&logo=git&logoColor=white" alt="Git">
    <img src="https://img.shields.io/badge/GitHub_Actions-2088FF?style=for-the-badge&logo=githubactions&logoColor=white" alt="GitHub Actions">
</p>

### Technologies

| Layer                        | Technology                            | Purpose                                                              |
| ---------------------------- | ------------------------------------- | -------------------------------------------------------------------- |
| **Frontend**                 | React                                 | Builds reusable workspace components and interactive views.          |
|                              | TypeScript                            | Defines typed components, data models, and API contracts.            |
|                              | Vite                                  | Provides the development server and production builds.               |
|                              | Tailwind CSS and CSS                  | Styles layouts, responsive forms, and display preferences.           |
|                              | React Router                          | Handles client-side navigation and protected routes.                 |
|                              | Fetch API                             | Sends requests to the backend REST API.                              |
| **Interface**                | Lucide React                          | Provides interface icons.                                            |
|                              | Recharts                              | Presents dashboard charts and summaries.                             |
|                              | Motion                                | Supports interface transitions and animations.                       |
|                              | Sonner                                | Displays toast notifications and feedback.                           |
| **Backend**                  | Node.js and TypeScript                | Run the typed server-side application.                               |
|                              | Express.js                            | Handles HTTP requests, routes, and middleware.                       |
|                              | Zod                                   | Validates input data.                                                |
|                              | JWT and bcryptjs                      | Support authenticated sessions and password hashing.                 |
|                              | Multer                                | Handles file uploads.                                                |
| **Data access and storage**  | Prisma ORM and Prisma Migrate         | Provide typed database access, schema definitions, and migrations.   |
|                              | PostgreSQL                            | Stores persistent operational and administrative records.            |
| **Testing and code quality** | Vitest, React Testing Library, jsdom  | Support automated frontend tests and simulated browser interactions. |
|                              | ESLint, TypeScript compiler, Prettier | Check code quality, types, and formatting.                           |
| **Design and collaboration** | Figma                                 | Provides interface designs and prototype references.                 |
|                              | Git and GitHub                        | Track changes and support branch-based collaboration.                |
| **Continuous integration**   | GitHub Actions                        | Runs repository quality checks.                                      |

## Authentication and Access Control

CISTRS uses role-based access control (RBAC). An employee's assigned position determines the granted features. The frontend presents the appropriate workspace, while the backend independently enforces permissions and applicable record-level restrictions.

| Workspace role                      | Typical responsibilities                                                                                 |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Administrator                       | User accounts, permissions, personnel oversight, reference data, and operational monitoring.             |
| Inventory Manager                   | Inventory records, stock transactions, stock history, and restock requests.                              |
| Maintenance Personnel               | Aircraft technical records, AD and CPCP requirements, accomplishments, and read-only stock availability. |
| Pilot (Captain or First Officer)    | Permitted flight and aircraft records, personal availability, and reminders.                             |
| Inventory and Maintenance Personnel | Combined inventory and maintenance workflows within granted permissions.                                 |

The role labels describe workspace views, not an exhaustive permission matrix. The backend uses JWT authentication, bcrypt password hashing, login rate limiting, feature checks and validation. Users sign in with assigned accounts rather than public self-registration.

## Project Architecture

The application follows a client-server architecture. Feature modules use shared frontend components and a common API client. Express routes and services enforce access rules and handle business operations through Prisma.

```mermaid
flowchart TD
    U[Shuttle Air Personnel] --> UI[React and TypeScript Frontend]
    UI --> AUTH[Authentication and Workspace]
    UI --> DASH[Role-specific Dashboard]
    UI --> OPS[Aircraft, Maintenance, Inventory, Logbook, Personnel]
    UI --> ADMIN[Accounts, Settings and Notifications]
    AUTH --> API[Shared API Client]
    DASH --> API
    OPS --> API
    ADMIN --> API
    API --> EX[Express REST API]
    EX --> LOGIN[Authentication Routes]
    EX --> ACCESS[Authentication and Feature Checks]
    ACCESS --> ROUTES[Protected Resource Routes]
    LOGIN --> SVC[Backend Services and Validation]
    ROUTES --> SVC
    SVC --> ORM[Prisma Data Access]
    ORM --> DB[(PostgreSQL)]
```

### Operational Process

The following diagram summarizes an authorized record workflow, from sign-in to viewing or saving records. It applies across the operational modules; specific validations and permissions vary by operation.

```mermaid
flowchart TD
    A[Sign in with assigned account] --> B{Authentication successful?}
    B -->|No| C[Show sign-in feedback]
    C --> A
    B -->|Yes| D[Load position and feature permissions]
    D --> E[Open role-specific workspace]
    E --> F[Select operational module]
    F --> G{Requested action authorized?}
    G -->|No| H[Deny access]
    H --> E
    G -->|Yes| I[Retrieve accessible records]
    I --> J{View or manage?}
    J -->|View| K[Search, filter or review records]
    J -->|Manage| L[Enter or update record details]
    L --> M{Validation passed?}
    M -->|No| N[Show errors and retain supported inputs]
    N --> L
    M -->|Yes| O[Save through the protected API]
    O --> P{Save successful?}
    P -->|No| N
    P -->|Yes| Q[Refresh affected views]
    Q --> R[Display relevant status, history or alerts]
    K --> E
    R --> E
```

## Project Structure

```text
CISTRS/
├── backend/
│   ├── prisma/               # Database schema and migrations
│   ├── scripts/              # Backend verification scripts
│   ├── src/
│   │   ├── config/           # Configuration and permissions
│   │   ├── middleware/       # Authentication and access checks
│   │   ├── routes/           # Express API endpoints
│   │   ├── services/         # Business operations
│   │   └── seeder/           # Development seed data
│   ├── API_DOCUMENTATION.md
│   ├── ERD.md
│   └── README.md
├── frontend/
│   ├── src/
│   │   ├── app/              # Application routing
│   │   ├── features/         # Operational and administrative modules
│   │   └── shared/           # Common components, services and hooks
│   └── tests/                # Frontend regression tests
├── checker/                  # Repository-wide quality checker
├── docs/
│   └── technical-guide.md
├── .github/workflows/        # Continuous integration
├── CHECKER.md
└── README.md
```

## Installation and Setup

Prerequisites: Git, Node.js 22 compatible with the installed dependencies, npm, and a local PostgreSQL development database.

```bash
git clone https://github.com/cmsc128-IrreGIT/CISTRS.git
cd CISTRS
npm ci
npm --prefix frontend ci
npm --prefix backend ci
```

Configure `backend/.env`, create the development database, apply existing Prisma migrations, generate the client and seed development accounts. See the [Technical Guide](docs/technical-guide.md#local-development) for the required variables and commands.

For an existing development database, verify the database target, apply pending migrations with `npx prisma migrate deploy` and regenerate Prisma Client with `npx prisma generate` from the `backend` directory. Back up data you need to retain. Routine upgrades do not require resetting or reseeding the database.

Start the backend and frontend in separate terminals from the project root:

```bash
npm --prefix backend run dev
```

```bash
npm --prefix frontend run dev
```

The backend defaults to `http://localhost:5000/api`. Open the URL printed by Vite (normally `http://localhost:5173`) and sign in with an authorized development account.

## Testing and Quality Checks

```bash
npm run check
npm --prefix frontend run test -- --maxWorkers=1 --testTimeout=60000
```

The quality checker runs frontend and backend lint, type checks, production builds and formatting checks. Vitest covers the frontend modules, authentication, permissions, validation and shared interface behavior. Backend verification scripts are maintained separately.

At the tested documentation-branch checkpoint `4419fec` (December 10, 2026), all quality checks passed and **546 of 546 frontend tests across 66 test files passed**. This is a recorded checkpoint, not a guarantee for later commits or a complete backend integration test result.

At the separately tested system refinements checkpoint `92b43ae` (December 10, 2026), all quality checks passed, **606 of 606 frontend tests across 77 test files passed**, and **319 Logbook backend checks passed**. This result applies to the system refinements branch before integration.

## Design Considerations

| Principle                     | Application                                                                             |
| ----------------------------- | --------------------------------------------------------------------------------------- |
| Consistency                   | Shared navigation, tables, forms and status indicators.                                 |
| Visibility of system status   | Dashboard summaries, maintenance deadlines, stock levels and feedback.                  |
| Error prevention and recovery | Field validation, review steps, confirmation dialogs and supported draft recovery.      |
| Efficient navigation          | Search, filters, pagination, breadcrumbs and quick access links.                        |
| Accessibility                 | Responsive layouts, keyboard focus, visible labels and persistent contrast preferences. |
| Traceability                  | Stock history, audit records, compliance information and retained inactive records.     |

## Documentation

| Document                                          | Contents                                                                         |
| ------------------------------------------------- | -------------------------------------------------------------------------------- |
| [Technical Guide](docs/technical-guide.md)        | Local setup, module workflows, data and access rules, and verification commands. |
| [Backend Database Setup](backend/README.md)       | PostgreSQL setup, migrations and development seed data.                          |
| [API Documentation](backend/API_DOCUMENTATION.md) | Resource endpoints, request and response contracts, and validation.              |
| [Database ERD](backend/ERD.md)                    | Entity-relationship reference.                                                   |
| [Prisma Schema](backend/prisma/schema.prisma)     | Actual database models, relations and constraints.                               |
| [Quality Checker](CHECKER.md)                     | Repository validation and formatting commands.                                   |

Develop features in focused branches and coordinate changes to shared controls, permissions and database models. Run the relevant tests and quality checks before integration. See the [Technical Guide](docs/technical-guide.md#development-and-verification) for details.

## Contributors

Developed by **IrreGIT** for Shuttle Air.

- **Junel O. Arellano** — [@Junel-A](https://github.com/Junel-A)
- **Leona Mae Q. Blancaflor** — [@leoleom](https://github.com/leoleom)
- **Kenneth G. Mondejar** — [@JuGO-CS](https://github.com/JuGO-CS)
- **Chrystie Rae A. Sajorne** — [@casjrn](https://github.com/casjrn)
- **Gabrielle M. Sumergido** — [@freshlybakedsnep](https://github.com/freshlybakedsnep)
- **Ma. Christie Jude L. Tarre** — [@cjtarre](https://github.com/cjtarre)

See the [GitHub contributors](https://github.com/cmsc128-IrreGIT/CISTRS/graphs/contributors) for recorded repository contributions.

## Course Information

**CMSC 128 — Software Engineering**  
University of the Philippines Visayas  
1st Semester, AY 2026–2027

## License

See [LICENSE](LICENSE) for the repository's license terms.
