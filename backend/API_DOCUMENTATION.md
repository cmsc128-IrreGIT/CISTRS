# CISTRS API Reference and Services Documentation

endpoints, request bodies, response shapes, validation rules and error behaviour.

- **Base URL (local):** `http://localhost:5000/api`
- **Format:** JSON in, JSON out (one endpoint returns CSV, see [Logbook export](#post-apilogbookexport))
- **Stack:** Express 5, Prisma 7, PostgreSQL, Zod validation

### Quick endpoint index

| Module                       | Endpoints                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Auth                         | `POST /auth/login` <br> `GET /auth/me` <br> `POST /auth/logout`                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Users                        | `GET /users` <br> `GET /users/eligible-employees` <br> `POST /users`                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Aircraft                     | `GET /aircraft/statuses` <br> `GET /aircraft` <br> `GET·POST·PATCH /aircraft/:id/status`                                                                                                                                                                                                                                                                                                                                                                                                      |
| Personnel                    | `GET·POST /personnel/employees` <br> `GET·PATCH /personnel/employees/:id` <br> `GET /personnel/licenses/expiring` <br> `GET /personnel/directory`                                                                                                                                                                                                                                                                                                                                             |
| Inventory                    | `GET /inventory/locations` <br> `GET·POST /inventory/parts` <br> `GET·PATCH /inventory/parts/:id` <br> `GET /inventory/parts/:id/stock` <br> `PUT /inventory/parts/:id/stock/:locationId` <br> `GET·POST /inventory/parts/:id/aircraft` <br> `POST /inventory/parts/:id/aircraft/:aircraftId/return` <br> `GET /inventory/aircraft/:id/parts` <br> `GET /inventory/transactions` <br> `GET /inventory/transactions/:id` <br> `GET /inventory/parts/:id/history` <br> `GET /inventory/changes` |
| Maintenance                  | `GET·POST /maintenance/ad-records` <br> `GET·PATCH /maintenance/ad-records/:id` <br> `GET·POST /maintenance/cpcp-tasks` <br> `GET·PATCH /maintenance/cpcp-tasks/:id` <br> `GET /maintenance/aircraft/:id`                                                                                                                                                                                                                                                                                     |
| Logbook                      | `GET·POST /logbook/sectors` <br> `GET·PATCH /logbook/sectors/:id` <br> `POST /logbook/sectors/:id/fuel-transactions` <br> `GET·PATCH /logbook/fuel-transactions/:id` <br> `POST /logbook/export`                                                                                                                                                                                                                                                                                              |
| Lookups                      | `GET /lookups` <br> `GET /lookups/aircraft`                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Admin (add dropdown entries) | `POST /admin/aircraft` <br> `POST /admin/flight-statuses` <br> `POST /admin/flight-types` <br> `POST /admin/delay-categories` <br> `POST /admin/personnel-categories` <br> `POST /admin/locations` <br> `POST /admin/manufacturers` <br> `POST /admin/suppliers`                                                                                                                                                                                                                              |

## Contents

1. [Conventions](#1-conventions)
2. [Access control](#2-access-control)
3. [Auth](#3-auth)
4. [Users](#4-users)
5. [Aircraft](#5-aircraft)
6. [Personnel](#6-personnel)
7. [Inventory](#7-inventory)
8. [Maintenance](#8-maintenance)
9. [Logbook](#9-logbook)
10. [Reference data and known gaps](#10-reference-data-and-known-gaps)
11. [Admin: add dropdown entries](#11-admin-add-dropdown-entries)
12. [Frontend snippets](#12-frontend-snippets)

---

## 1. Conventions

### Requests

| Topic               | Rule                                                                                                                               |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Auth header         | `Authorization: Bearer <token>` on every endpoint except `GET /api/health` and `POST /api/auth/login`.                             |
| Body                | Always send `Content-Type: application/json` on POST / PUT / PATCH.                                                                |
| IDs                 | All IDs are UUID strings. A malformed ID in the URL returns `400` (for example `Invalid part ID`), not `500`.                      |
| Dates               | `"YYYY-MM-DD"` (impossible dates like `2026-02-30` are rejected).                                                                  |
| Timestamps (input)  | ISO 8601 **with a time zone**: `2026-10-15T01:00:00Z` or `2026-10-15T09:00:00+08:00`. A timestamp without a zone is rejected.      |
| Timestamps (output) | ISO strings in UTC (`...Z`).                                                                                                       |
| Decimals            | Sent and received as plain JSON numbers, at most 2 decimal places, never negative.                                                 |
| Strict bodies       | Most create/update bodies reject unknown fields with `400`. Send only the documented fields.                                       |
| Text fields         | Trimmed, then must be non-empty. **Do not send `""` for an optional text field.** Omit it, or send `null` where `null` is allowed. |

### PATCH semantics

- Send **only the fields you want to change**. Unsent fields are never touched.
- Sending `null` **clears** a field, but only where the docs say the field is nullable. Required fields cannot be cleared.
- An empty body (`{}`) returns `400` (`Provide at least one field to update`).
- You cannot change the parent of a record (for example the aircraft of an AD record). Sending it returns `400`.
- There are **no DELETE endpoints** anywhere in the API.

### Pagination and `X-Total-Count`

**All list endpoints now support a unified query layer** with filter, search, sort, and paging. The behavior is **backward compatible**:

- **No paging params** (`limit`, `offset`, `sort_by`, `search` absent) → returns a plain **array** (legacy format)
- **Any paging param present** → returns a **paged envelope** `{ total, records, page, pageSize, totalPages }` with `X-Total-Count` header

| Endpoint family                                           | Default `limit` | Max `limit` | Paging params accepted                               | Response formats                                               |
| --------------------------------------------------------- | --------------- | ----------- | ---------------------------------------------------- | -------------------------------------------------------------- |
| `GET /inventory/parts`                                    | 50              | 200         | `limit`, `offset`, `sort_by`, `sort_order`, `search` | Array (legacy) or envelope + `X-Total-Count`                   |
| `GET /api/aircraft`                                       | 50              | 200         | `limit`, `offset`, `sort_by`, `sort_order`, `search` | Array (legacy) or envelope + `X-Total-Count`                   |
| `GET /api/lookups/aircraft`                               | 50              | 200         | `limit`, `offset`, `sort_by`, `sort_order`, `search` | Array (legacy) or envelope + `X-Total-Count`                   |
| `GET /api/personnel/employees`                            | 50              | 200         | `limit`, `offset`, `sort_by`, `sort_order`, `search` | Array + `X-Total-Count` (legacy) or envelope + `X-Total-Count` |
| `GET /api/maintenance/ad-records`                         | 50              | 200         | `limit`, `offset`, `sort_by`, `sort_order`, `search` | Array + `X-Total-Count` (legacy) or envelope + `X-Total-Count` |
| `GET /api/maintenance/cpcp-tasks`                         | 50              | 200         | `limit`, `offset`, `sort_by`, `sort_order`, `search` | Array + `X-Total-Count` (legacy) or envelope + `X-Total-Count` |
| `GET /api/logbook/sectors`                                | 50              | 200         | `limit`, `offset`, `sort_by`, `sort_order`, `search` | Array + `X-Total-Count` (legacy) or envelope + `X-Total-Count` |
| Inventory history (`/transactions`, `/parts/:id/history`) | 50              | 200         | `limit`, `offset`                                    | Array + `X-Total-Count`                                        |
| Other lists (`/users`, `/aircraft/statuses`, `/lookups`)  | not paged       | n/a         | none                                                 | Array only, no `X-Total-Count`                                 |

**Paged response envelope** (when paging params are used):

```json
{
    "total": 142,
    "records": [/* ... */],
    "page": 1,
    "pageSize": 50,
    "totalPages": 3
}
```

The `X-Total-Count` header is always set when paging params are used and is exposed to browser code through CORS.

### Errors

Every error is JSON:

```json
{
    "message": "Validation failed",
    "details": [
        {
            "field": "date_hired",
            "message": "Date hired cannot be before the date of birth"
        }
    ]
}
```

`details` is present only for validation errors (array of `{ field, message }`) and a few special cases noted per endpoint. `field` uses dot paths (`initial_stock.quantity`).

| Status | Meaning                                                                                                                                                         |
| ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `400`  | Validation failed, invalid UUID in the URL, or a business rule was broken.                                                                                      |
| `401`  | Missing, invalid, expired or revoked token; account inactive. Send the user to the login screen.                                                                |
| `403`  | Authenticated but not allowed: missing feature, inactive employee/position, or no features assigned.                                                            |
| `404`  | Record not found (including a referenced record, like an unknown `aircraft_UUID` in a body). Unknown `/api/*` paths return `{ "message": "Route not found" }`.  |
| `405`  | Inventory history is read-only (only GET / HEAD).                                                                                                               |
| `409`  | Duplicate (employee number, username, part number, name + birth date) or a stock conflict.                                                                      |
| `500`  | Unexpected server error: `{ "message": "Internal server error" }`. Also returned for **malformed JSON bodies** (see [gaps](#10-reference-data-and-known-gaps)). |

Known `401` / `403` messages (useful for logout vs. show-message logic):

| Status | `message`                                                        |
| ------ | ---------------------------------------------------------------- |
| 401    | `Authentication required` (no Bearer header)                     |
| 401    | `Invalid or expired token`                                       |
| 401    | `Session ended. Please log in again.` (token was logged out)     |
| 401    | `Account is not active`                                          |
| 403    | `Employee record is inactive`                                    |
| 403    | `Assigned position is inactive`                                  |
| 403    | `No system features are assigned to this position`               |
| 403    | `You do not have permission to do this` (module feature missing) |

### CORS

Open to all origins. `X-Total-Count` and `Content-Disposition` are exposed to JavaScript.

### Health check

`GET /api/health` (public) returns `{ "status": "ok", "message": "CISTRS backend is running!" }`. It proves the server is up, not that the database connects.

---

## 2. Access control

Access is **position-based**. Every employee has one position; a position grants a set of **features**. Each module is mounted behind one feature, and the user's `features` array comes back from login and `GET /api/auth/me`.

| Module (URL prefix)                                | Required feature                             |
| -------------------------------------------------- | -------------------------------------------- |
| `/api/users`                                       | `User Accounts`                              |
| `/api/admin`                                       | `User Accounts` (the administration feature) |
| `/api/inventory`                                   | `Inventory`                                  |
| `/api/aircraft`                                    | `Aircraft`                                   |
| `/api/logbook`                                     | `Logbook`                                    |
| `/api/maintenance`                                 | `Maintenance`                                |
| `/api/personnel`                                   | `Personnel`                                  |
| `/api/personnel/directory`                         | any valid token (no feature)                 |
| `/api/auth/*`                                      | any valid token (no feature)                 |
| `/api/lookups` (including `/api/lookups/aircraft`) | any valid token (no feature)                 |

Feature names (exact strings): `Dashboard`, `Inventory`, `Aircraft`, `Maintenance`, `Logbook`, `Personnel`, `Availability`, `Notifications`, `User Accounts`.

`Dashboard`, `Availability` and `Notifications` exist as features but **have no backend endpoints yet**.

Use `features` to show or hide navigation. The server re-checks the account, position and features on **every request**, so a deactivated user or changed position takes effect immediately (the next call returns 401/403).

**Seeded positions to features (dev database only, may change):**

| Position                 | Features                                         |
| ------------------------ | ------------------------------------------------ |
| President / CEO          | all nine                                         |
| Accountable Manager      | Aircraft, Availability, Dashboard, Notifications |
| Chief Aircraft Mechanic  | Dashboard, Inventory, Maintenance, Notifications |
| First Officer            | Availability, Dashboard, Logbook, Notifications  |
| Captain                  | Availability, Dashboard, Logbook, Notifications  |
| Quality Manager          | Dashboard, Notifications, Personnel              |
| Inventory Officer        | Dashboard, Inventory, Notifications              |
| Assistant Safety Manager | Dashboard, Notifications                         |

Seeded usernames: `adrian.reyes`, `marissa.santos`, `ramon.villanueva`, `angela.cruz`, `patricia.flores`, `joshua.garcia`, `nicole.bautista`, and `daniel.mendoza` (**Inactive**, use it to test the rejected-login path). All share the password from `SEED_DEFAULT_PASSWORD` in the backend `.env`.

---

## 3. Auth

### POST `/api/auth/login`

Public.

```json
{ "username": "adrian.reyes", "password": "••••••••" }
```

`200`:

```json
{
    "token": "<jwt>",
    "user": {
        "account_UUID": "…",
        "emp_UUID": "…",
        "username": "adrian.reyes",
        "full_name": "Adrian Miguel Reyes",
        "position": {
            "position_UUID": "…",
            "position_name": "President / CEO"
        },
        "features": ["Dashboard", "Inventory", "Aircraft"]
    }
}
```

- The username is trimmed and lower-cased by the server. The password is sent as typed.
- The token lasts **8 hours** by default (server setting). There is **no refresh endpoint**; on expiry the API returns 401 and the user must log in again.

| Status | `message`                                                                         |
| ------ | --------------------------------------------------------------------------------- |
| 400    | `Validation failed` (empty username/password)                                     |
| 401    | `Invalid username or password` (same message for unknown user and wrong password) |
| 403    | `This account is not active. Contact an administrator.`                           |
| 403    | `Your assigned position is inactive. Contact an administrator.`                   |
| 403    | `No system features are assigned to your position. Contact an administrator.`     |

### GET `/api/auth/me`

Returns the same `user` object as login (`account_UUID`, `emp_UUID`, `username`, `full_name`, `position`, `features`). `full_name` uses the first, optional middle, last, and optional suffix fields of the account's linked employee. Any authenticated user can read their own name without Personnel or User Accounts access. Call this endpoint on app start to restore a session from a stored token.

### POST `/api/auth/logout`

No body. `200 { "message": "Logged out successfully" }`. The token is revoked server-side. Revocation is held in memory, so it resets if the server restarts. Always also delete the token on the client.

---

## 4. Users

Requires feature `User Accounts`.

### GET `/api/users`

All accounts ordered by username. Passwords are never returned.

```json
[
    {
        "account_UUID": "…",
        "username": "adrian.reyes",
        "account_status": "Active",
        "last_login_at": "2026-11-11T02:15:00.000Z",
        "employee": {
            "emp_UUID": "…",
            "emp_number": "SA-0001",
            "f_name": "Adrian",
            "m_name": "Miguel",
            "l_name": "Reyes",
            "suffix": null,
            "position": {
                "position_UUID": "…",
                "position_name": "President / CEO"
            }
        }
    }
]
```

`account_status` is `"Active" | "Inactive" | "Locked"`. `last_login_at` is `null` if the user never logged in.

### GET `/api/users/eligible-employees`

Employees an account can be created for right now: **active** employees whose position is **active** and who have **no account yet**. These are the same checks `POST /api/users` makes, so every row returned can be sent as `emp_UUID` without a `400` or `409` for the employee. Use it to fill the employee picker on the create-account form; it replaces joining `GET /api/personnel/employees` with `GET /api/users` in the client, which needed both the `Personnel` and `User Accounts` features. Needs only `User Accounts`. Ordered by last name then first name, not paged, no query parameters.

Each row has the same fields as the [staff directory](#get-apipersonneldirectory-staff-directory):

```json
[
    {
        "emp_UUID": "…",
        "emp_number": "SA-0009",
        "f_name": "Juan",
        "m_name": null,
        "l_name": "Dela Cruz",
        "suffix": null,
        "position": { "position_name": "Captain" },
        "personnel_category": "Pilot",
        "department": "Pilot",
        "base": { "base_name": "Cebu" }
    }
]
```

`personnel_category` is the category name (string). The list is empty when every eligible employee already has an account. It is a snapshot: another admin can create an account first, so `POST /api/users` can still return `409 This employee already has a user account`.

Errors: `401` without a valid token; `403` without `User Accounts`.

### POST `/api/users`

Creates a login for an **existing** employee. The employee's position decides their access.

```json
{ "emp_UUID": "…", "username": "juan.delacruz", "password": "Passw0rd123" }
```

| Field      | Rule                                                                            |
| ---------- | ------------------------------------------------------------------------------- |
| `emp_UUID` | valid UUID of an existing employee                                              |
| `username` | 3 to 50 chars, letters / numbers / `.` `_` `-` only (lower-cased by the server) |
| `password` | 8 to 72 chars, at least one letter and one number                               |

`201`:

```json
{
    "account_UUID": "…",
    "emp_UUID": "…",
    "username": "juan.delacruz",
    "account_status": "Active",
    "created_at": "2026-11-11T05:00:00.000Z",
    "employee": {
        "emp_number": "SA-0009",
        "position": { "position_UUID": "…", "position_name": "Captain" }
    }
}
```

Errors: `404 Employee not found`; `400 Cannot create an account for an inactive employee` / `…with an inactive position`; `409 This employee already has a user account`; `409 Username is already taken`.

> There are no endpoints yet to deactivate an account, reset a password, or list positions.

---

## 5. Aircraft

Requires feature `Aircraft`. "Status information" is the aircraft's status plus its current flight hours.

**Aircraft status object** (returned by all endpoints below):

```json
{
    "aircraft_UUID": "…",
    "registration": "RP-C1234",
    "aircraft_type": {
        "aircraft_type_UUID": "…",
        "type_name": "Cessna 208B Grand Caravan"
    },
    "status": {
        "aircraft_status_UUID": "…",
        "status_name": "Airworthy",
        "description": "…"
    },
    "current_hours": 1234.5,
    "hours_updated_at": "2026-11-10T08:00:00.000Z"
}
```

| Method and path                             | Purpose                                                                                                                                                                                                                      | Success |
| ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| `GET /api/aircraft/statuses`                | Allowed statuses for a dropdown: `[{ aircraft_status_UUID, status_name, description }]` (seeded: Airworthy, In Maintenance, AOG)                                                                                             | 200     |
| `GET /api/aircraft`                         | Every aircraft with status and hours. **Two response formats:**<br>• **Legacy** (no paging params): array ordered by registration<br>• **Paged** (any of `limit`, `offset`, `sort_by`, `search`): envelope + `X-Total-Count` | 200     |
| `GET /api/aircraft/:aircraft_UUID/status`   | One aircraft                                                                                                                                                                                                                 | 200     |
| `POST /api/aircraft/:aircraft_UUID/status`  | Record status (and optionally hours)                                                                                                                                                                                         | **201** |
| `PATCH /api/aircraft/:aircraft_UUID/status` | Change status and/or hours                                                                                                                                                                                                   | 200     |

**POST body** (`aircraft_status_UUID` required):

```json
{ "aircraft_status_UUID": "…", "current_hours": 1250.75 }
```

**PATCH body:** any subset of the same two fields, at least one.

- `current_hours`: number from 0 to 99,999,999.99, at most 2 decimals.
- `hours_updated_at` refreshes only when `current_hours` is sent.
- Both POST and PATCH return the full aircraft status object.
- Errors: `404 Aircraft not found`, `404 Aircraft status not found`, `400` validation.

> An administrator (feature `User Accounts`) adds aircraft with `POST /api/admin/aircraft` (see section 11). There is no endpoint to create an aircraft type; aircraft types are listed in `GET /api/lookups` as `aircraft_types`.
>
> Users without the `Aircraft` feature (Captain, First Officer, Chief Aircraft Mechanic, Inventory Officer) can read the same list from `GET /api/lookups/aircraft` (see section 10). The gated `GET /api/aircraft` is unchanged.

### Query parameters for `GET /api/aircraft` (paged format)

| Parameter    | Type   | Description                                                                                                                                              |
| ------------ | ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `search`     | string | Case-insensitive search on registration, aircraft type name, status name (max 100 chars). Multiple words must each match something (`cessna airworthy`). |
| `limit`      | number | 1 to 200. **When provided (or `offset`/`sort_by` provided), enables paged response format.** Default: 50.                                                |
| `offset`     | number | Default 0. Used with `limit` for paging.                                                                                                                 |
| `sort_by`    | string | Field to sort by. Allowed: `registration`, `current_hours`, `hours_updated_at`.                                                                          |
| `sort_order` | string | `"asc"` or `"desc"`. Default: `"asc"`.                                                                                                                   |

**Response formats:**

- **Legacy (array)**: When no paging params are provided, returns an array of aircraft status objects ordered by `registration`.
- **Paged (envelope)**: When any paging param is provided, returns `{ total, records, page, pageSize, totalPages }` with `X-Total-Count` header.

---

## 6. Personnel

Requires feature `Personnel`, except the [staff directory](#get-apipersonneldirectory-staff-directory) at the end of this section, which any authenticated account can read. **Pilots are employees** whose `personnel_category` is `"Pilot"`; there is no separate pilot endpoint. Use `personnel_category_UUID` (or the category name in the response) to tell them apart.

### Employee object

Returned by list, single, create and update:

```json
{
    "emp_UUID": "…",
    "emp_number": "SA-0001",
    "f_name": "Adrian",
    "m_name": null,
    "l_name": "Reyes",
    "suffix": null,
    "date_of_birth": "1980-05-14",
    "sex": "Male",
    "blood_type": "O+",
    "photo": null,
    "date_hired": "2015-03-01",
    "department": "Executive",
    "record_status": "Active",
    "supervisor_emp_UUID": null,
    "base_UUID": "…",
    "emp_status_UUID": "…",
    "position_UUID": "…",
    "personnel_category_UUID": "…",
    "created_at": "…",
    "updated_at": "…",
    "created_by": "…",
    "updated_by": "…",

    "personnel_category": "Pilot",
    "base": {
        "base_UUID": "…",
        "base_name": "Cebu",
        "base_location": "…",
        "base_status": "Active"
    },
    "employment_status": {
        "emp_status_UUID": "…",
        "status_name": "Regular",
        "description": "…"
    },
    "position": { "position_UUID": "…", "position_name": "Captain" },
    "supervisor": {
        "emp_UUID": "…",
        "emp_number": "SA-0002",
        "f_name": "…",
        "l_name": "…"
    },
    "contacts": [
        {
            "employee_UUID": "…",
            "contact_UUID": "…",
            "contact": {
                "contact_UUID": "…",
                "contact_type": "Email",
                "contact_value": "a@b.com"
            }
        }
    ],
    "licenses": [
        {
            "emp_license_UUID": "…",
            "emp_UUID": "…",
            "license_type_UUID": "…",
            "renewal_status_UUID": "…",
            "license_number": "…",
            "issuing_authority": "…",
            "date_issued": "2020-01-01T00:00:00.000Z",
            "expiry_date": "2027-01-01T00:00:00.000Z",
            "remarks": null,
            "created_at": "…",
            "updated_at": "…",
            "license_type": {
                "license_type_UUID": "…",
                "license_type_name": "Commercial Pilot License",
                "description": "…"
            }
        }
    ]
}
```

Things to watch:

- `personnel_category` is the **category name (string)**; the ID is `personnel_category_UUID`.
- `date_of_birth` and `date_hired` are `"YYYY-MM-DD"`. The dates **inside `licenses`** are full ISO timestamps (`…T00:00:00.000Z`); take the first 10 characters if you want a plain date.
- `supervisor` is `null` when there is none. `contact_type` is `"Email" | "Phone"`.
- Contacts and licenses are **read-only here**; there are no endpoints to add or edit them.
- A license's renewal status (`renewal_status_UUID`) is an ID only; its name is not included.

### POST `/api/personnel/employees` (create)

`201` with the employee object.

| Field                     | Required | Rule                                                                                                  |
| ------------------------- | -------- | ----------------------------------------------------------------------------------------------------- |
| `emp_number`              | yes      | Matches `SA-` plus 4 or more digits (`SA-0042`), max 20. Stored upper-case. Unique, case-insensitive. |
| `f_name`, `l_name`        | yes      | Text, max 100                                                                                         |
| `m_name`                  | no       | Text max 100, or `null`                                                                               |
| `suffix`                  | no       | Text max 20, or `null`                                                                                |
| `date_of_birth`           | yes      | `YYYY-MM-DD`, not in the future                                                                       |
| `sex`                     | yes      | `"Male"` or `"Female"`                                                                                |
| `blood_type`              | no       | One of `A+ A- B+ B- AB+ AB- O+ O-`, or `null`                                                         |
| `photo`                   | no       | Text max 500 (a URL or path; there is **no upload endpoint**), or `null`                              |
| `date_hired`              | yes      | `YYYY-MM-DD`, not before `date_of_birth`                                                              |
| `department`              | yes      | Text max 100                                                                                          |
| `record_status`           | no       | `"Active"` (default) or `"Inactive"`                                                                  |
| `supervisor_emp_UUID`     | no       | UUID of an **active** employee, or `null`                                                             |
| `base_UUID`               | yes      | Must exist and be **Active**                                                                          |
| `emp_status_UUID`         | yes      | Must exist                                                                                            |
| `position_UUID`           | yes      | Must exist and be **active**                                                                          |
| `personnel_category_UUID` | yes      | Must exist                                                                                            |

Errors: `400` validation; `404 Base not found` / `Employment status not found` / `Position not found` / `Personnel category not found` / `Supervisor not found`; `400 Base is not active` / `Position is not active` / `Supervisor is not an active employee`; `409 Employee number already exists`; `409 An employee with the same name and date of birth already exists` (this one carries `details: { emp_UUID, emp_number }` of the existing record).

### GET `/api/personnel/employees` (list)

Ordered by `emp_number`. Query parameters, all optional:

| Param                     | Meaning                                                                                                                                                          |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `record_status`           | `Active` or `Inactive`                                                                                                                                           |
| `personnel_category_UUID` | filter by category (use it for a "Pilots" view)                                                                                                                  |
| `base_UUID`               | filter by base                                                                                                                                                   |
| `search`                  | Case-insensitive search on employee number and first / middle / last name, max 100 chars. Several words must each match something (`adrian reyes`).              |
| `limit`                   | 1 to 200. **When provided (or `offset`/`sort_by` provided), enables paged response envelope.** Default: 50. **Omitted = legacy array + `X-Total-Count` header.** |
| `offset`                  | Default 0. Used with `limit` for paging.                                                                                                                         |
| `sort_by`                 | Field to sort by. Allowed: `emp_number`, `f_name`, `l_name`, `created_at`, `updated_at`.                                                                         |
| `sort_order`              | `"asc"` or `"desc"`. Default: `"asc"`.                                                                                                                           |

**Response formats:**

- **Legacy (array)**: When no paging params (`limit`, `offset`, `sort_by`, `search`) are provided, returns an array of employee objects and the `X-Total-Count` header.
- **Paged (envelope)**: When any paging param is provided, returns `{ total, records, page, pageSize, totalPages }` with `X-Total-Count` header.

The legacy parameter `q` is still accepted as an alias for `search`.

### GET `/api/personnel/employees/:emp_UUID`

One employee, or `404 Employee not found`.

### PATCH `/api/personnel/employees/:emp_UUID` (update)

Any subset of the create fields. `null` clears `m_name`, `suffix`, `blood_type`, `photo` and `supervisor_emp_UUID`. Returns the full employee object.

- If nothing actually differs from the stored values, the record (and its audit columns) is left untouched and the current record is returned with `200`.
- Extra rules: you **cannot set `record_status` to `Inactive` on your own record** (`400 You cannot deactivate your own record`); an employee cannot be their own supervisor, and a supervisor choice that creates a reporting loop is rejected (`400`). Reference checks (base, position, ...) run only for fields you change.

### GET `/api/personnel/licenses/expiring?days=60`

Licenses expiring within `days` days from now (default 60; invalid or below 1 falls back to 60). Sorted by `expiry_date` ascending. **Already-expired licenses are included** (there is no lower bound). Not paged.

```json
[
    {
        "emp_license_UUID": "…",
        "emp_UUID": "…",
        "license_type_UUID": "…",
        "renewal_status_UUID": "…",
        "license_number": "…",
        "issuing_authority": "…",
        "date_issued": "2020-01-01T00:00:00.000Z",
        "expiry_date": "2026-12-01T00:00:00.000Z",
        "remarks": null,
        "license_type": {
            "license_type_UUID": "…",
            "license_type_name": "…",
            "description": "…"
        },
        "employee": {
            "emp_number": "SA-0004",
            "f_name": "Angela",
            "l_name": "Cruz"
        }
    }
]
```

### GET `/api/personnel/directory` (staff directory)

Needs a valid token but **no feature**, so users without `Personnel` (for example Captain, First Officer, Chief Aircraft Mechanic) can still fill pilot / mechanic dropdowns, the fuel `issued_to` picker and the supervisor field. It is mounted ahead of the gated `/api/personnel`, so `/api/personnel/directory` never reaches the `Personnel` check. Read-only; returns **active employees only**, ordered by last name then first name, not paged.

Query parameters, both optional:

| Param      | Meaning                                                                                                                                                                                                 |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `category` | Personnel category **name**, case-insensitive exact match (`Pilot`, `Aircraft Maintenance Technician`). Take the names from `personnel_categories` in `GET /api/lookups`. An unknown name returns `[]`. |
| `q`        | Case-insensitive search on employee number and first / middle / last name, max 100 chars. Several words must each match something (`adrian reyes`).                                                     |

An empty value (`?category=`) is the same as leaving the parameter out. With no parameters, every active employee is returned.

```json
[
    {
        "emp_UUID": "…",
        "emp_number": "SA-0004",
        "f_name": "Angela",
        "m_name": null,
        "l_name": "Cruz",
        "suffix": null,
        "position": { "position_name": "Captain" },
        "personnel_category": "Pilot",
        "department": "Pilot",
        "base": { "base_name": "Cebu" }
    }
]
```

Things to watch:

- `personnel_category` is the **category name (string)**, the same as in the employee object above. It has no UUID here; use `GET /api/lookups` if you need one.
- Only basic work details are returned. Dates of birth, blood type, contacts, licenses and the supervisor are **not** included; those stay behind `Personnel`.
- Use `emp_UUID` as the value to send (`issued_to`, `supervisor_emp_UUID`, crew fields).

Errors: `400` if `category` or `q` is longer than 100 characters; `401` without a valid token.

---

## 7. Inventory

Requires feature `Inventory`.

How it works: quantity lives per **part + location**. Every change is written to an append-only ledger (the "history"). Availability is **derived** from quantity, so it can never disagree with it.

| Level                   | Values                                                                                     |
| ----------------------- | ------------------------------------------------------------------------------------------ |
| Part `availability`     | `"In Stock"`, `"Low Stock"` (total below `min_stock_level`), `"Out of Stock"` (total is 0) |
| Location `availability` | `"Available"`, `"Out of Stock"`                                                            |

### Part object

```json
{
    "part_UUID": "…",
    "part_number": "PN-1001",
    "part_name": "Oil Filter",
    "unit_of_measure": "pcs",
    "min_stock_level": 5,
    "description": null,
    "category": "Filters",
    "expiry_date": "2028-06-30",
    "serial_number": "SN-001",
    "total_quantity": 12,
    "is_low_stock": false,
    "availability": "In Stock",
    "locations": [
        {
            "status_UUID": "…",
            "location_UUID": "…",
            "location_name": "Cebu Main Store",
            "storage_area": "Shelf A1",
            "current_quantity": 12,
            "availability": "Available"
        }
    ],
    "suppliers": ["Acme Aero Supply"],
    "supplier_UUIDs": ["…"],
    "manufacturers": ["Lycoming"],
    "manufacturer_UUIDs": ["…"]
}
```

`category`, `expiry_date`, and `serial_number` are nullable. `expiry_date` is returned as `YYYY-MM-DD`. `suppliers` and `manufacturers` remain arrays of organisation names; the corresponding `supplier_UUIDs` and `manufacturer_UUIDs` arrays identify linked records for edit forms. The IDs are `organization_UUID` values from `suppliers` and `manufacturers` in `GET /api/lookups`. `is_low_stock` is `total_quantity < min_stock_level`.

### Locations endpoint

| Method and path                | Purpose                                                                                                                     | Success |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------- | ------- |
| `GET /api/inventory/locations` | Every inventory location, including ones that hold no stock yet. Not paged, ordered by `location_name` then `storage_area`. | 200     |

Response:

```json
[
    {
        "location_UUID": "…",
        "location_name": "Cebu Main Store",
        "storage_area": "Shelf A1"
    }
]
```

Use it to fill the `location_UUID` pickers for `initial_stock` (part create), set stock and assign / return. Requires feature `Inventory` (same gate as the rest of `/api/inventory`). It is a fixed path, so it does not conflict with `/parts/:part_UUID`.

### Parts endpoints

| Method and path                                                        | Purpose                                                                                                                                                                                                                                                                                              | Success |
| ---------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| `POST /api/inventory/parts`                                            | Create a part, optionally with starting stock                                                                                                                                                                                                                                                        | 201     |
| `GET /api/inventory/parts?search=&limit=&offset=&sort_by=&sort_order=` | **Two response formats:**<br>• **Backward compatible**: `?search=` only (no `limit`, `offset`, `sort_by`) → returns array of parts (not paged)<br>• **Paged**: `?limit=&offset=` or `?sort_by=` or `?search=` → returns `{ total, records, page, pageSize, totalPages }` with `X-Total-Count` header | 200     |
| `GET /api/inventory/parts/:part_UUID`                                  | One part                                                                                                                                                                                                                                                                                             | 200     |
| `PATCH /api/inventory/parts/:part_UUID`                                | Update part details                                                                                                                                                                                                                                                                                  | 200     |
| `GET /api/inventory/parts/:part_UUID/stock`                            | Stock view (total and per location)                                                                                                                                                                                                                                                                  | 200     |
| `PUT /api/inventory/parts/:part_UUID/stock/:location_UUID`             | Set quantity at a location                                                                                                                                                                                                                                                                           | 200     |
| `POST /api/inventory/parts/:part_UUID/stock/:location_UUID/receive`    | Receive stock at a location                                                                                                                                                                                                                                                                          | 201     |

**Query parameters for `GET /api/inventory/parts`:**

| Parameter    | Type   | Description                                                                                                                                                            |
| ------------ | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `search`     | string | Case-insensitive search on part number and name (max 100 chars). Multiple words must each match something (`oil filter`).                                              |
| `limit`      | number | 1 to 200. **When provided (or `offset`/`sort_by` provided), enables paged response format.** Default: 50.                                                              |
| `offset`     | number | Default 0. Used with `limit` for paging.                                                                                                                               |
| `sort_by`    | string | Field to sort by. Allowed: `part_number`, `part_name`, `unit_of_measure`, `min_stock_level`, `category`, `total_quantity`, `availability`, `created_at`, `updated_at`. |
| `sort_order` | string | `"asc"` or `"desc"`. Default: `"asc"`.                                                                                                                                 |

**Response formats:**

- **Legacy (array)**: When no paging params (`limit`, `offset`, `sort_by`, `search`) are provided, returns an array of part objects directly. This maintains compatibility with existing clients.
- **Paged (envelope)**: When any paging param is provided, returns `{ total, records, page, pageSize, totalPages }` with `X-Total-Count` header.

**Header:** `X-Total-Count` — total number of matches (returned in paged format).

**Create body:**

```json
{
    "part_number": "PN-1001",
    "part_name": "Oil Filter",
    "unit_of_measure": "pcs",
    "min_stock_level": 5,
    "description": "optional",
    "category": "Filters",
    "expiry_date": "2028-06-30",
    "serial_number": "SN-001",
    "supplier_UUIDs": ["…"],
    "manufacturer_UUIDs": ["…"],
    "initial_stock": { "location_UUID": "…", "quantity": 10 }
}
```

| Field                | Rule                                                                                                                                                  |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `part_number`        | required, max 50, unique (`409 Part number already exists`)                                                                                           |
| `part_name`          | required, max 150                                                                                                                                     |
| `unit_of_measure`    | required, max 20                                                                                                                                      |
| `min_stock_level`    | optional whole number ≥ 0, default 0                                                                                                                  |
| `description`        | optional, max 500                                                                                                                                     |
| `category`           | optional free text, max 100; `null` or an empty form value stores no category                                                                         |
| `expiry_date`        | optional date in `YYYY-MM-DD` format; `null` or an empty form value stores no date                                                                    |
| `serial_number`      | optional text, max 100; `null` or an empty form value stores no serial number                                                                         |
| `supplier_UUIDs`     | optional array of supplier `organization_UUID` values from `GET /api/lookups`; each value must identify an existing supplier                          |
| `manufacturer_UUIDs` | optional array of manufacturer `organization_UUID` values from `GET /api/lookups`; each value must identify an existing manufacturer                  |
| `initial_stock`      | optional; `quantity` is a whole number ≥ 1; the location must exist (`404 Location not found`). Creates the stock row plus a `RECEIPT` history entry. |

**PATCH body:** any subset of the fields above. Omitted fields are unchanged; `null` clears `description`, `category`, `expiry_date`, or `serial_number`. For `supplier_UUIDs` and `manufacturer_UUIDs`, omitting the field leaves links unchanged, while `[]` clears all links of that type. A non-empty array replaces the links. Related UUIDs must have the corresponding supplier or manufacturer role (`404` if not). Unknown fields return `400`. Updates to the part and its links are atomic. Returns the full part object. Stock is **not** changed here, use the stock endpoint.

When sending a photo as `multipart/form-data`, send each relationship array as JSON text (for example, `supplier_UUIDs: ["…"]`). JSON request bodies can use arrays directly.

**Stock view** (`GET .../stock` and the response of `PUT`):

```json
{
    "part_UUID": "…",
    "part_number": "…",
    "part_name": "…",
    "unit_of_measure": "pcs",
    "min_stock_level": 5,
    "total_quantity": 12,
    "availability": "In Stock",
    "is_low_stock": false,
    "locations": [
        {
            "status_UUID": "…",
            "location_UUID": "…",
            "location_name": "…",
            "storage_area": "…",
            "current_quantity": 12,
            "availability": "Available"
        }
    ]
}
```

**PUT stock body:** `{ "quantity": 8, "remarks": "Cycle count", "reference": "COUNT-SHEET-42" }`

- `quantity` is the **new absolute quantity** (whole number ≥ 0), not a delta. A stock row is created if the part was never stored at that location.
- `remarks` is optional, max 500, and **cannot start with `[aircraft:`** (reserved).
- `reference` is optional, trimmed, and max 120 characters. It is saved with the resulting `ADJUSTMENT` history record and returned in that record; blank values are stored as `null`.
- A change is recorded as an `ADJUSTMENT` history entry. If the quantity is unchanged, nothing is recorded.
- `409 Stock was changed by someone else. Please retry.` if another request changed that row at the same moment. Refetch and retry.

**Receive stock body:** `{ "quantity": 5, "received_at": "2026-12-05", "supplier_UUID": "…", "reference": "DELIVERY-42", "remarks": "optional" }`

- `quantity` is the positive whole number of units received; the backend adds it to the current location quantity.
- `received_at` is required and must be a real `YYYY-MM-DD` date.
- `supplier_UUID` is optional and, when provided, must identify an existing supplier from `GET /api/lookups`.
- `reference` is the optional delivery reference (trimmed, max 120 characters); `remarks` is optional (max 500).
- A successful request returns `201` with the updated stock view, creates a `RECEIPT` stock-history record, and atomically updates the location balance. The history response includes the received date, supplier UUID/name snapshot, and delivery reference.

### Restock requests

| Method and path                                       | Purpose                                                                     |
| ----------------------------------------------------- | --------------------------------------------------------------------------- |
| `POST /api/inventory/requests`                        | Create a persistent restock request                                         |
| `GET /api/inventory/requests?status=&limit=&offset=`  | List requests; requesters see their own, reviewers see all                  |
| `GET /api/inventory/requests/:request_UUID`           | Retrieve complete details for an owned request or any request as a reviewer |
| `POST /api/inventory/requests/:request_UUID/decision` | Approve or reject a pending request                                         |

Create body: `{ "part_UUID": "…", "location_UUID": "…", "quantity": 5, "needed_by": "2026-12-10", "reason": "Restock for scheduled maintenance" }`. A location is required at request creation so an approval has an explicit stock destination. Quantity must be a positive whole number; the part and location must exist, the part must be active, and `needed_by` must be a real `YYYY-MM-DD` date.

`POST /requests` submits and saves the request; clients should call it only after the user explicitly confirms submission, not when adding a local preview. A successful response is `201` and includes the generated `request_UUID` and `PENDING` status, distinguishing a persisted request from an unsaved preview. Requesters can list and retrieve only their own requests; authorized reviewers can retrieve submitted requests and see complete request details. Only an administrator, CEO/president, accountable manager, or Inventory Officer can decide a request. Decision body is `{ "status": "APPROVED" }` or `{ "status": "REJECTED", "review_note": "Reason for rejection" }`; a rejection note is required. The decision response contains the updated request and, for approval, the updated stock view.

Approval atomically changes the status to `APPROVED`, records the reviewer and timestamp, increments the selected location by the requested quantity, and creates a `RECEIPT` stock-history transaction referenced as `RESTOCK-<request_UUID>`. Rejection changes status to `REJECTED` and records its note without changing stock. A second decision on an already processed request returns `409`, and failed approvals roll back both the status change and stock transaction.

Errors: `400` for invalid request, filter, or decision data; `403` when a non-reviewer attempts to decide a request; `404` when a referenced part, location, or request does not exist; `409` when the part is decommissioned, stock cannot be received, or the request has already been processed.

### Aircraft and parts

A part is "on" an aircraft after an issue and stops being on it after a return.

| Method and path                                                       | Purpose                       | Success |
| --------------------------------------------------------------------- | ----------------------------- | ------- |
| `POST /api/inventory/parts/:part_UUID/aircraft`                       | Assign stock to an aircraft   | 201     |
| `POST /api/inventory/parts/:part_UUID/aircraft/:aircraft_UUID/return` | Return stock from an aircraft | 200     |
| `GET /api/inventory/parts/:part_UUID/aircraft`                        | Aircraft this part is on      | 200     |
| `GET /api/inventory/aircraft/:aircraft_UUID/parts`                    | Parts on an aircraft          | 200     |

**Assign / issue body:** `{ "aircraft_UUID": "…", "location_UUID": "…", "quantity": 2, "issued_at": "2026-12-05", "recipient": "Alex Smith", "reference": "WO-42", "remarks": "optional" }` (`quantity` whole number ≥ 1). The issue date, recipient (max 150 characters), and work order/reference (max 120 characters) are optional for compatibility with existing clients. When provided, they are saved in the `ISSUE` history record and returned as `issued_at`, `movement_date`, `recipient`, and `reference`.
Takes stock out of that location (history type `ISSUE`).
Errors: `404` part / aircraft not found; `404 This part has no stock at that location`; `400 Insufficient stock at that location`.

**Return body:** `{ "location_UUID": "…", "quantity": 1, "remarks": "optional" }`. Puts stock back (history type `RETURN`); the stock row is created if needed.
Errors: `404 Location not found`; `400 Only N of this part is/are assigned to this aircraft`.

Both return:

```json
{
    "part_UUID": "…",
    "aircraft_UUID": "…",
    "registration": "RP-C1234",
    "quantity_on_aircraft": 2
}
```

**`GET /parts/:part_UUID/aircraft`:**

```json
{
    "part_UUID": "…",
    "part_number": "…",
    "part_name": "…",
    "aircraft": [
        {
            "aircraft_UUID": "…",
            "registration": "RP-C1234",
            "quantity_on_aircraft": 2
        }
    ]
}
```

**`GET /aircraft/:aircraft_UUID/parts`:**

```json
{
    "aircraft_UUID": "…",
    "registration": "RP-C1234",
    "parts": [
        {
            "part_UUID": "…",
            "part_number": "…",
            "part_name": "…",
            "unit_of_measure": "pcs",
            "quantity_on_aircraft": 2
        }
    ]
}
```

Only entries with a quantity above 0 are listed. Parts never assigned to an aircraft simply do not appear.

### History (read-only)

| Method and path                                     | Purpose                                  |
| --------------------------------------------------- | ---------------------------------------- |
| `GET /api/inventory/transactions`                   | Filterable, paged history (newest first) |
| `GET /api/inventory/transactions/:transaction_UUID` | One record                               |
| `GET /api/inventory/parts/:part_UUID/history`       | One part's history (same query options)  |

Any non-GET/HEAD method on these paths returns `405` (`History records are read-only and cannot be modified`).

Query parameters (all optional): `part_UUID`, `status_UUID`, `location_UUID`, `aircraft_UUID`, `transaction_type` (`RECEIPT | ISSUE | ADJUSTMENT | RETURN | TRANSFER`), `from`, `to`, `limit` (default 50, max 200), `offset`. The total is in `X-Total-Count`.

`from` / `to` accept a date or a timestamp. A bare date means **00:00 UTC of that day**, so to include all of an end day send a timestamp such as `2026-11-10T23:59:59Z` for `to`.

Record:

```json
{
    "transaction_UUID": "…",
    "status_UUID": "…",
    "transaction_type": "ISSUE",
    "quantity_change": -2,
    "created_at": "2026-11-10T08:00:00.000Z",
    "remarks": "Installed on left engine",
    "reference": "WORK-ORDER-42",
    "received_at": null,
    "issued_at": "2026-11-10T00:00:00.000Z",
    "movement_date": "2026-11-10",
    "supplier_UUID": null,
    "supplier_name": null,
    "recipient": "Alex Smith",
    "previous_values": { "current_quantity": 5 },
    "updated_values": { "current_quantity": 3 },
    "aircraft": { "aircraft_UUID": "…", "registration": "RP-C1234" },
    "status": {
        "status_UUID": "…",
        "part": {
            "part_UUID": "…",
            "part_number": "…",
            "part_name": "…",
            "unit_of_measure": "pcs"
        },
        "location": {
            "location_UUID": "…",
            "location_name": "…",
            "storage_area": "…"
        }
    },
    "updater": {
        "emp_UUID": "…",
        "emp_number": "SA-0006",
        "f_name": "Joshua",
        "l_name": "Garcia"
    }
}
```

`quantity_change` is signed (negative for issues). `reference` is `null` when no reference was supplied. `previous_values` and `updated_values` capture the location quantity before and after the movement; older transactions may have `null` snapshots. `aircraft` is `null` unless the entry came from an assign / return. `remarks` is already cleaned of the internal aircraft tag.
`received_at` / `movement_date` contain the date for `RECEIPT` records; `issued_at` / `movement_date` contain the date for `ISSUE` records. These date fields are otherwise `null`. `supplier_UUID` and `supplier_name` identify the selected supplier; the name is retained as a snapshot even if the supplier record is later removed. `recipient` is returned for issue records when supplied.

### Inventory record change history

`GET /api/inventory/changes?part_UUID=&q=&action=&from=&to=&limit=&offset=` returns `{ "total", "records" }`, newest first. It combines inventory-part audit events and stock-ledger movements. Use `part_UUID` to show the change history for one item. Requires authentication, the `Inventory` feature, and the existing inventory-manager authorization gate.

Each record includes `change_UUID`, `created_at`, `source` (`part` or `stock`), `action`, `part_UUID`, item name/number, `reference`, `actor_emp_UUID`, `actor_name`, and previous/updated values where available. Part events include snapshots of the relevant item fields; stock events include the location quantity before and after the movement. `previous_values` is `null` for creation events; older records created before snapshots were added may have null snapshots.

For new update and stock-movement events, `summary` also describes the changed part values or the location quantity transition so existing history views can display the change without interpreting the snapshots.

```json
{
    "total": 1,
    "records": [
        {
            "change_UUID": "part:…",
            "created_at": "2026-12-05T10:00:00.000Z",
            "source": "part",
            "action": "UPDATE",
            "part_UUID": "…",
            "part_name": "Oil Filter",
            "part_number": "PN-1001",
            "previous_values": { "part_name": "Oil Filter" },
            "updated_values": { "part_name": "Oil Filter A" },
            "actor_emp_UUID": "…",
            "actor_name": "Joshua Garcia",
            "actor_username": "joshua.garcia"
        }
    ]
}
```

Change history is append-only. `GET` and `HEAD` are the only supported methods; attempts to create, update, or delete history records return `405`.

---

## 8. Maintenance

Requires feature `Maintenance`. Two record types, each tied to **one aircraft** and **one employee**:

- **AD records**: Airworthiness Directive compliance, signed off by a mechanic.
- **CPCP tasks**: Corrosion Prevention and Control Program tasks, assigned to an employee.

Maintenance responses report whether a record is **overdue**; they never change the aircraft's status.

**Aircraft summary** used in these responses (note `status` is a **string** here, unlike the aircraft module where it is an object):

```json
{
    "aircraft_UUID": "…",
    "registration": "RP-C1234",
    "status": "Airworthy",
    "current_hours": 1234.5
}
```

**Employee summary** used across maintenance and logbook: `{ "emp_UUID": "…", "emp_number": "SA-0003", "f_name": "Ramon", "l_name": "Villanueva" }`.

**Due information** added to every AD record and CPCP task:

| Field             | Meaning                                                                                                                                                    |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `due_status`      | `"Overdue"`, `"Current"` or `"Not Scheduled"` (no due date and no due hours)                                                                               |
| `overdue`         | `true` if the due date has passed **or** the aircraft's current hours exceed the due hours (due exactly today / at exactly the due hours is _not_ overdue) |
| `days_until_due`  | whole days; negative when past; `null` if no due date                                                                                                      |
| `hours_until_due` | hours; negative when past; `null` if no due hours                                                                                                          |

### AD records

| Method and path                                                                              | Purpose                                                                                                                                                                                | Success |
| -------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| `POST /api/maintenance/ad-records`                                                           | Create                                                                                                                                                                                 | 201     |
| `GET /api/maintenance/ad-records?aircraft_UUID=&limit=&offset=&search=&sort_by=&sort_order=` | **Two response formats:**<br>• **Legacy**: `?aircraft_UUID=` only → array + `X-Total-Count`<br>• **Paged**: any of `limit`, `offset`, `sort_by`, `search` → envelope + `X-Total-Count` | 200     |
| `GET /api/maintenance/ad-records/:ad_UUID`                                                   | One record                                                                                                                                                                             | 200     |
| `PATCH /api/maintenance/ad-records/:ad_UUID`                                                 | Update                                                                                                                                                                                 | 200     |

**AD record object:**

```json
{
    "ad_UUID": "…",
    "aircraft": {
        "aircraft_UUID": "…",
        "registration": "RP-C1234",
        "status": "Airworthy",
        "current_hours": 1234.5
    },
    "mechanic": {
        "emp_UUID": "…",
        "emp_number": "SA-0003",
        "f_name": "Ramon",
        "l_name": "Villanueva"
    },
    "faa_ad_number": "2024-05-12",
    "amendment_number": null,
    "subject": "Propeller blade inspection",
    "ad_category": "Recurring",
    "effective_date": "2024-03-01",
    "compliance_method": "Visual inspection per AD",
    "frequency": "Every 100 hours",
    "date_of_compliance": "2026-09-01",
    "next_due_date": "2026-12-01",
    "next_due_hours": 1300,
    "mechanic_license_number": "AMT-12345",
    "remarks": null,
    "pdf_link": "https://example.com/ad.pdf",
    "due_status": "Current",
    "overdue": false,
    "days_until_due": 20,
    "hours_until_due": 65.5
}
```

**Create body.** Required: `aircraft_UUID`, `mechanic_emp_UUID`, `faa_ad_number` (≤50), `subject` (≤300), `ad_category` (≤100), `effective_date`, `compliance_method` (≤1000), `mechanic_license_number` (≤50). Optional (can also be `null`): `amendment_number` (≤50), `frequency` (≤100), `date_of_compliance`, `next_due_date`, `next_due_hours` (0 to 99,999,999.99), `remarks` (≤1000), `pdf_link` (http/https URL, ≤500).

Rules (the server returns `400 Validation failed` with `details`):

- `date_of_compliance` cannot be in the future or before `effective_date`.
- If both are given, `next_due_date` must be **after** `date_of_compliance`.
- The mechanic must be an existing **active** employee (`404 Mechanic not found`, `400 Mechanic is not an active employee`). Unknown aircraft: `404 Aircraft not found`.

**PATCH body:** any subset of the fields above **except `aircraft_UUID`** (cannot be changed). `null` clears the optional fields. The cross-field date rules are checked against the final combined values.

### Query parameters for `GET /api/maintenance/ad-records` (paged format)

| Parameter       | Type   | Description                                                                                                               |
| --------------- | ------ | ------------------------------------------------------------------------------------------------------------------------- |
| `aircraft_UUID` | string | Filter by aircraft UUID (optional)                                                                                        |
| `search`        | string | Case-insensitive search on FAA AD number, subject, AD category (max 100 chars). Multiple words must each match something. |
| `limit`         | number | 1 to 200. **When provided (or `offset`/`sort_by` provided), enables paged response format.** Default: 50.                 |
| `offset`        | number | Default 0. Used with `limit` for paging.                                                                                  |
| `sort_by`       | string | Field to sort by. Allowed: `effective_date`, `faa_ad_number`, `ad_category`, `created_at`.                                |
| `sort_order`    | string | `"asc"` or `"desc"`. Default: `"desc"` (newest effective date first).                                                     |

**Response formats:**

- **Legacy (array)**: When no paging params (`limit`, `offset`, `sort_by`, `search`) are provided, returns an array of AD records ordered by `effective_date` desc and `X-Total-Count` header.
- **Paged (envelope)**: When any paging param is provided, returns `{ total, records, page, pageSize, totalPages }` with `X-Total-Count` header.

### CPCP tasks

| Method and path                                                                              | Purpose                                                                                                                                                                                | Success |
| -------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| `POST /api/maintenance/cpcp-tasks`                                                           | Create                                                                                                                                                                                 | 201     |
| `GET /api/maintenance/cpcp-tasks?aircraft_UUID=&limit=&offset=&search=&sort_by=&sort_order=` | **Two response formats:**<br>• **Legacy**: `?aircraft_UUID=` only → array + `X-Total-Count`<br>• **Paged**: any of `limit`, `offset`, `sort_by`, `search` → envelope + `X-Total-Count` | 200     |
| `GET /api/maintenance/cpcp-tasks/:cpcp_UUID`                                                 | One task                                                                                                                                                                               | 200     |
| `PATCH /api/maintenance/cpcp-tasks/:cpcp_UUID`                                               | Update                                                                                                                                                                                 | 200     |

**CPCP task object:**

```json
{
    "cpcp_UUID": "…",
    "aircraft": {
        "aircraft_UUID": "…",
        "registration": "RP-C1234",
        "status": "Airworthy",
        "current_hours": 1234.5
    },
    "assignee": {
        "emp_UUID": "…",
        "emp_number": "SA-0003",
        "f_name": "Ramon",
        "l_name": "Villanueva"
    },
    "task_reference": "CPCP-57-10",
    "description": null,
    "due_hours": 1400,
    "due_date": "2027-01-15",
    "last_accomplished_date": "2026-07-01",
    "last_updated": "2026-11-01T03:00:00.000Z",
    "remarks": null,
    "due_status": "Current",
    "overdue": false,
    "days_until_due": 65,
    "hours_until_due": 165.5
}
```

**Create body.** Required: `aircraft_UUID`, `assigned_to` (employee UUID), `task_reference` (≤100). Optional (or `null`): `description` (≤1000), `due_hours`, `due_date`, `last_accomplished_date`, `remarks` (≤1000).

Rules: `last_accomplished_date` cannot be in the future; if both are given, `due_date` must be **after** `last_accomplished_date`; the assignee must be an active employee (`404 Assignee not found`, `400 Assignee is not an active employee`).

**PATCH body:** any subset except `aircraft_UUID`; `null` clears optional fields.

> **Request vs response names:** requests use `mechanic_emp_UUID` / `assigned_to` (a UUID); responses return `mechanic` / `assignee` (an employee summary object).

### Query parameters for `GET /api/maintenance/cpcp-tasks` (paged format)

| Parameter       | Type   | Description                                                                                                                |
| --------------- | ------ | -------------------------------------------------------------------------------------------------------------------------- |
| `aircraft_UUID` | string | Filter by aircraft UUID (optional)                                                                                         |
| `search`        | string | Case-insensitive search on task reference, description, remarks (max 100 chars). Multiple words must each match something. |
| `limit`         | number | 1 to 200. **When provided (or `offset`/`sort_by` provided), enables paged response format.** Default: 50.                  |
| `offset`        | number | Default 0. Used with `limit` for paging.                                                                                   |
| `sort_by`       | string | Field to sort by. Allowed: `due_date`, `task_reference`, `created_at`, `last_updated`.                                     |
| `sort_order`    | string | `"asc"` or `"desc"`. Default: `"asc"` (earliest due date first).                                                           |

**Response formats:**

- **Legacy (array)**: When no paging params (`limit`, `offset`, `sort_by`, `search`) are provided, returns an array of CPCP tasks ordered by `due_date` asc (nulls last) and `X-Total-Count` header.
- **Paged (envelope)**: When any paging param is provided, returns `{ total, records, page, pageSize, totalPages }` with `X-Total-Count` header.

### GET `/api/maintenance/aircraft/:aircraft_UUID`

One call that answers "can this aircraft be used?". **Not paged**: returns every record.

```json
{
    "aircraft": {
        "aircraft_UUID": "…",
        "registration": "…",
        "status": "…",
        "current_hours": 1234.5
    },
    "overdue_count": 1,
    "ad_records": [/* AD record objects */],
    "cpcp_tasks": [/* CPCP task objects */]
}
```

---

## 9. Logbook

Requires feature `Logbook`. A **logbook entry is a flight sector plus the fuel transactions linked to it**. The server fills `entered_by` (the logged-in employee) and, for fuel rows, the aircraft and `recorded_by`; the client never sends them. Entries stay editable.

### Sector object

Returned by create, list, single and update:

```json
{
    "sector_UUID": "…",
    "aircraft": {
        "aircraft_UUID": "…",
        "registration": "RP-C1234",
        "status": "Airworthy",
        "current_hours": 1234.5
    },
    "flight_date": "2026-11-10",
    "route": "CEB-MNL",
    "flight_status": { "flight_status_UUID": "…", "status_name": "Completed" },
    "flight_type": { "flight_type_UUID": "…", "type_name": "Charter" },
    "day_night": "Day",
    "pic": {
        "emp_UUID": "…",
        "emp_number": "SA-0007",
        "f_name": "Nicole",
        "l_name": "Bautista"
    },
    "sic": null,
    "observer": null,
    "std": "2026-11-10T00:00:00.000Z",
    "sta": "2026-11-10T01:30:00.000Z",
    "off_block": null,
    "airborne": null,
    "touchdown": null,
    "on_block": null,
    "flight_time": 1.5,
    "pax_count": 8,
    "fuel_departure": 120,
    "fuel_arrival": 80,
    "fuel_used": 40,
    "fuel_unit": "gal",
    "delay_category": {
        "delay_category_UUID": "…",
        "category_name": "Weather"
    },
    "delay_cause": "Thunderstorm at origin",
    "qa_check_status": null,
    "entered_by": {
        "emp_UUID": "…",
        "emp_number": "SA-0004",
        "f_name": "Angela",
        "l_name": "Cruz"
    },
    "fuel_transactions": [
        {
            "fuel_transaction_UUID": "…",
            "sector_UUID": "…",
            "aircraft_UUID": "…",
            "transaction_date": "2026-11-10",
            "transaction_type": "Refuel",
            "quantity_gal": 40,
            "issued_to": {
                "emp_UUID": "…",
                "emp_number": "…",
                "f_name": "…",
                "l_name": "…"
            },
            "recorded_by": {
                "emp_UUID": "…",
                "emp_number": "…",
                "f_name": "…",
                "l_name": "…"
            },
            "remarks": null
        }
    ]
}
```

`sic`, `observer`, `delay_category`, times, fuel and text fields are `null` when not recorded. `fuel_transactions` is ordered by date.

> **Request vs response names:** requests send `pic_emp_UUID`, `sic_emp_UUID`, `observer_emp_UUID`, `flight_status_UUID`, `flight_type_UUID`, `delay_category_UUID` and `issued_to` as **UUID strings**; responses return `pic`, `sic`, `observer`, `flight_status`, `flight_type`, `delay_category` and `issued_to` as **objects**.

### Endpoints

| Method and path                                            | Purpose                                     | Success |
| ---------------------------------------------------------- | ------------------------------------------- | ------- |
| `POST /api/logbook/sectors`                                | Create an entry (optionally with fuel rows) | 201     |
| `GET /api/logbook/sectors`                                 | List entries                                | 200     |
| `GET /api/logbook/sectors/:sector_UUID`                    | One entry                                   | 200     |
| `PATCH /api/logbook/sectors/:sector_UUID`                  | Update an entry                             | 200     |
| `POST /api/logbook/sectors/:sector_UUID/fuel-transactions` | Add a fuel row to an entry                  | 201     |
| `GET /api/logbook/fuel-transactions/:fuel_UUID`            | One fuel row                                | 200     |
| `PATCH /api/logbook/fuel-transactions/:fuel_UUID`          | Update a fuel row                           | 200     |
| `POST /api/logbook/export`                                 | Download a CSV                              | 200     |

### POST `/api/logbook/sectors`

**Required:** `aircraft_UUID`, `flight_status_UUID`, `flight_type_UUID`, `pic_emp_UUID`, `flight_date` (`YYYY-MM-DD`), `route` (≤100).

**Optional** (can be `null` unless noted): `sic_emp_UUID`, `observer_emp_UUID`, `delay_category_UUID`, `delay_cause` (≤500), `std`, `sta`, `off_block`, `airborne`, `touchdown`, `on_block` (timestamps **with time zone**), `flight_time` (0 to 9999.99), `day_night` (`"Day"` or `"Night"`), `pax_count` (whole number 0 to 999, **cannot be null**, defaults to 0), `fuel_departure`, `fuel_arrival`, `fuel_used`, `fuel_unit` (≤20), `qa_check_status` (≤50), and `fuel_transactions` (array of up to 20 fuel inputs, see below).

Everything is validated before anything is saved, so a bad nested fuel row means nothing is created.

**Rules** (`400 Validation failed` with `details`):

| Rule                                                                                                               | Field in `details`                   |
| ------------------------------------------------------------------------------------------------------------------ | ------------------------------------ |
| `flight_date` cannot be later than tomorrow in UTC (allows for Philippine time being ahead of UTC)                 | `flight_date`                        |
| Times must follow the order `off_block` ≤ `airborne` ≤ `touchdown` ≤ `on_block` (only the ones given are compared) | the later field                      |
| `sta` cannot be before `std`                                                                                       | `sta`                                |
| `fuel_arrival` cannot exceed `fuel_departure`                                                                      | `fuel_arrival`                       |
| `fuel_used` must equal `fuel_departure` − `fuel_arrival` (within 0.01) when all three are given                    | `fuel_used`                          |
| `fuel_unit` is required when any fuel quantity is given                                                            | `fuel_unit`                          |
| `sic_emp_UUID` must differ from `pic_emp_UUID`; `observer_emp_UUID` must differ from both                          | `sic_emp_UUID` / `observer_emp_UUID` |

Reference errors: `404` for unknown aircraft, flight status, flight type, delay category; crew must be **active** employees (`404 Pilot in command not found`, `400 Pilot in command is not an active employee`, same pattern for `Second in command` and `Observer`). The API does **not** check that the pilot's personnel category is "Pilot".

### GET `/api/logbook/sectors`

**Two response formats:**

- **Legacy**: `aircraft_UUID`, `from`, `to`, `order` only → array + `X-Total-Count`
- **Paged**: any of `limit`, `offset`, `sort_by`, `search` → envelope + `X-Total-Count`

| Parameter       | Type   | Description                                                                                                                       |
| --------------- | ------ | --------------------------------------------------------------------------------------------------------------------------------- |
| `aircraft_UUID` | string | Filter by aircraft UUID (optional)                                                                                                |
| `from`          | string | Start date (inclusive), `YYYY-MM-DD`                                                                                              |
| `to`            | string | End date (inclusive), `YYYY-MM-DD`                                                                                                |
| `search`        | string | Case-insensitive search on route, flight status, flight type, PIC name (max 100 chars). Multiple words must each match something. |
| `limit`         | number | 1 to 200. **When provided (or `offset`/`sort_by` provided), enables paged response format.** Default: 50.                         |
| `offset`        | number | Default 0. Used with `limit` for paging.                                                                                          |
| `sort_by`       | string | Field to sort by. Allowed: `flight_date`, `off_block`, `route`, `created_at`.                                                     |
| `sort_order`    | string | `"asc"` or `"desc"`. Default: `"asc"` (oldest first).                                                                             |

Legacy params `order` (`asc`/`desc`) and `from`/`to` are still supported. The legacy `order` param maps to `sort_order` with `sort_by=flight_date`.

**Response formats:**

- **Legacy (array)**: When no paging params (`limit`, `offset`, `sort_by`, `search`) are provided, returns an array of sectors sorted by flight date then off-block time, with `X-Total-Count` header.
- **Paged (envelope)**: When any paging param is provided, returns `{ total, records, page, pageSize, totalPages }` with `X-Total-Count` header.

`from` after `to` returns `400`; an unknown aircraft returns `404`; an aircraft with no entries returns `[]`.

### PATCH `/api/logbook/sectors/:sector_UUID`

Any subset of the create fields **except `fuel_transactions`** (edit fuel rows through their own endpoints). `aircraft_UUID` can be corrected, and the entry's fuel rows follow it. `entered_by` never changes. `null` clears the nullable fields. The server only rejects problems that **this change would introduce**, so editing one field is not blocked by an older rule violation elsewhere on the record.

### Fuel transactions

**Body** for `POST .../fuel-transactions` (and each item of `fuel_transactions` on sector create):

```json
{
    "issued_to": "<employee uuid>",
    "transaction_date": "2026-11-10",
    "transaction_type": "Refuel",
    "quantity_gal": 40,
    "remarks": "optional"
}
```

| Field              | Rule                                                      |
| ------------------ | --------------------------------------------------------- |
| `issued_to`        | required; existing **active** employee (`Fuel recipient`) |
| `transaction_date` | required; cannot be later than tomorrow in UTC            |
| `transaction_type` | required free text, ≤50                                   |
| `quantity_gal`     | required number **greater than 0**, at most 2 decimals    |
| `remarks`          | optional (or `null`), ≤500                                |

`PATCH .../fuel-transactions/:fuel_UUID` takes any subset (at least one); `remarks` can be `null`. The date is only re-checked if you send it. Responses use the fuel object shown inside the sector object above.

### POST `/api/logbook/export`

Returns a **CSV file**, not JSON.

Body (all optional, but **at least one is required**, so the whole logbook cannot be exported by accident):

```json
{
    "aircraft_UUID": "…",
    "from": "2026-10-01",
    "to": "2026-10-31",
    "sector_UUIDs": ["…", "…"]
}
```

- `sector_UUIDs`: 1 to 500 UUIDs. If any is not found the request fails with `404` and `details` lists the missing IDs (`[{ "field": "sector_UUIDs", "message": "<uuid>" }]`).
- Limit of **5000 entries** per export (`400` with a message to narrow the range). `404 No logbook records match the export request` when nothing matches. `from` after `to` returns `400`.

Success `200` headers: `Content-Type: text/csv; charset=utf-8`, `Content-Disposition: attachment; filename="logbook-RPC1234-2026-10-01_to_2026-10-31-exported-2026-11-11.csv"`, `X-Total-Count: <number of sectors>`.

CSV layout: comma separated, CRLF line ends. The first column `record_type` is `SECTOR` or `FUEL`; **each `SECTOR` row is immediately followed by its `FUEL` rows**; columns that do not apply to a row are empty. People appear as `First Last (SA-0001)`. Text starting with `=`, `+`, `-` or `@` is prefixed with `'` so spreadsheets do not run it as a formula.

Columns, in order: `record_type, sector_UUID, aircraft_registration, flight_date, route, flight_status, flight_type, day_night, pilot_in_command, second_in_command, observer, std, sta, off_block, airborne, touchdown, on_block, flight_time, pax_count, fuel_departure, fuel_arrival, fuel_used, fuel_unit, delay_category, delay_cause, qa_check_status, entered_by, fuel_transaction_UUID, fuel_transaction_date, fuel_transaction_type, fuel_quantity_gal, fuel_issued_to, fuel_recorded_by, fuel_remarks`.

Because the request needs the `Authorization` header, a plain `<a href>` link will not work; see the [download snippet](#download-the-csv-export).

---

## 10. Reference data and known gaps

### GET `/api/lookups`

All dropdown lists for the forms, in one request. Any authenticated account can call it: it needs a valid token but **no feature**, so users who cannot open Aircraft or Personnel can still fill in the logbook and employee forms. Lists are sorted by name. `bases` and `positions` return **active rows only**; the other lists have no active flag and return every row.

**Response (200):**

```json
{
    "flight_types": [
        { "flight_type_UUID": "…", "type_name": "Charter", "description": "…" }
    ],
    "flight_statuses": [
        {
            "flight_status_UUID": "…",
            "status_name": "Completed",
            "description": "…"
        }
    ],
    "delay_categories": [
        {
            "delay_category_UUID": "…",
            "category_name": "Weather",
            "description": "…"
        }
    ],
    "bases": [{ "base_UUID": "…", "base_name": "Cebu", "base_location": "…" }],
    "employment_statuses": [
        { "emp_status_UUID": "…", "status_name": "Regular", "description": "…" }
    ],
    "personnel_categories": [
        {
            "personnel_category_UUID": "…",
            "category_name": "Pilot",
            "description": "…"
        }
    ],
    "positions": [
        { "position_UUID": "…", "position_name": "Captain", "description": "…" }
    ],
    "aircraft_types": [
        {
            "aircraft_type_UUID": "…",
            "type_name": "Cessna 208B Grand Caravan",
            "description": "…"
        }
    ],
    "aircraft_statuses": [
        {
            "aircraft_status_UUID": "…",
            "status_name": "Airworthy",
            "description": "…"
        }
    ],
    "suppliers": [
        {
            "organization_UUID": "…",
            "organization_name": "AeroParts Cebu",
            "organization_location": "Cebu, Philippines"
        }
    ],
    "manufacturers": [
        {
            "organization_UUID": "…",
            "organization_name": "AeroParts Cebu",
            "organization_location": "Cebu, Philippines"
        }
    ]
}
```

Errors: `401` without a valid token.

| Form                                                     | Lists to use                                                        |
| -------------------------------------------------------- | ------------------------------------------------------------------- |
| Create / edit logbook sector                             | `flight_types`, `flight_statuses`, `delay_categories`               |
| Create employee                                          | `bases`, `employment_statuses`, `positions`, `personnel_categories` |
| Pilot / mechanic dropdowns, fuel `issued_to`, supervisor | `GET /api/personnel/directory` (see section 6)                      |
| Aircraft                                                 | `aircraft_types`, `aircraft_statuses`                               |
| Supplier / manufacturer pickers                          | `suppliers`, `manufacturers` (send `organization_UUID`)             |
| Logbook, maintenance and part-assignment aircraft picker | `GET /api/lookups/aircraft`                                         |

Send the UUID from the row (for example `base_UUID`), never the name. `GET /api/aircraft/statuses` still exists and returns the same data as `aircraft_statuses`.

### GET `/api/lookups/aircraft`

The aircraft list for pickers, open to any authenticated account (valid token, **no feature**). Use it to get `aircraft_UUID` for logbook entries, AD / CPCP records and part assignment when the user does not have the `Aircraft` feature.

**Two response formats:**

- **Legacy** (no paging params): array ordered by registration
- **Paged** (any of `limit`, `offset`, `sort_by`, `search`): envelope + `X-Total-Count`

| Parameter    | Type   | Description                                                                                                                         |
| ------------ | ------ | ----------------------------------------------------------------------------------------------------------------------------------- |
| `search`     | string | Case-insensitive search on registration, aircraft type name, status name (max 100 chars). Multiple words must each match something. |
| `limit`      | number | 1 to 200. **When provided (or `offset`/`sort_by` provided), enables paged response format.** Default: 50.                           |
| `offset`     | number | Default 0. Used with `limit` for paging.                                                                                            |
| `sort_by`    | string | Field to sort by. Allowed: `registration`, `current_hours`, `hours_updated_at`.                                                     |
| `sort_order` | string | `"asc"` or `"desc"`. Default: `"asc"`.                                                                                              |

It returns the same data as `GET /api/aircraft`: every aircraft with its status object and hours (see the aircraft status object in section 5). It is read-only; changing status or hours still needs `Aircraft` through `/api/aircraft/:aircraft_UUID/status`. `GET /api/aircraft` keeps its `Aircraft` feature gate.

Errors: `401` without a valid token.

### Dropdown data: what is still missing

Lookups that `GET /api/lookups` does **not** cover:

| Needed for                                                                                   | Available?      | Where to get it                                                                                                                              |
| -------------------------------------------------------------------------------------------- | --------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Aircraft list (`aircraft_UUID`)                                                              | Yes             | `GET /api/lookups/aircraft` (any authenticated user). `GET /api/aircraft` returns the same data but needs the `Aircraft` feature.            |
| Employees for pickers (supervisor, mechanic, assignee, PIC / SIC / observer, fuel recipient) | Yes             | `GET /api/personnel/directory?category=&q=` (any authenticated user). The full `GET /api/personnel/employees` needs the `Personnel` feature. |
| Parts                                                                                        | Yes             | `GET /api/inventory/parts`                                                                                                                   |
| Inventory location (`location_UUID`)                                                         | Yes             | `GET /api/inventory/locations` (needs the `Inventory` feature)                                                                               |
| License type, renewal status                                                                 | **No endpoint** | n/a                                                                                                                                          |
| Suppliers, manufacturers                                                                     | Yes             | `GET /api/lookups` (`suppliers`, `manufacturers`)                                                                                            |

Seeded values in the dev database (names only; IDs must be fetched, never hard-coded): bases Cebu / Manila / Davao; employment statuses Regular, Probationary, On-call, Contractual, Owner; personnel categories Pilot, Operations Personnel, Aircraft Maintenance Technician, Inventory Personnel, Quality / Safety Personnel; inventory locations Cebu Main Store, Cebu Maintenance Room, Manila Store, Davao Store; flight statuses Completed, Delayed; flight types Charter, Cargo, Positioning; delay categories Weather, Maintenance; aircraft statuses Airworthy, In Maintenance, AOG.

### Things to confirm with the backend team

1. **Feature gating can block pickers.** With the seeded positions, Captain and First Officer have `Logbook` but not `Aircraft` or `Personnel`, so they cannot load the aircraft list or crew list needed to fill in a logbook entry. Chief Aircraft Mechanic has `Maintenance` but not `Aircraft` or `Personnel`, so the same applies to AD / CPCP forms. `GET /api/lookups` covers the dropdown lists and `GET /api/personnel/directory` covers the crew / employee pickers for any authenticated user. `GET /api/lookups/aircraft` covers the aircraft picker for any authenticated user.
2. **Malformed JSON returns `500`**, not `400`. Always send valid JSON with `Content-Type: application/json`.
3. **Inconsistent shapes:** aircraft `status` is an object in `/aircraft` but a string in maintenance and logbook summaries; license dates are ISO timestamps while employee dates are `YYYY-MM-DD`.
4. **Sessions:** no refresh endpoint (8 hour tokens); logout revocation is in server memory only.
5. **Not built yet:** endpoints for `Dashboard`, `Availability` and `Notifications`; any DELETE; photo upload; editing an employee's contacts / licenses; managing user accounts beyond create and list.

---

## 11. Admin: add dropdown entries

Requires feature `User Accounts` (in the seeded data only President / CEO holds it). Every endpoint is **create only** (`POST`, success **201**). A new entry shows up in the matching list straight away:

| Adds                          | Endpoint                               | Read the list from                          |
| ----------------------------- | -------------------------------------- | ------------------------------------------- |
| Aircraft                      | `POST /api/admin/aircraft`             | `GET /api/lookups/aircraft`                 |
| Flight status                 | `POST /api/admin/flight-statuses`      | `GET /api/lookups` → `flight_statuses`      |
| Flight type                   | `POST /api/admin/flight-types`         | `GET /api/lookups` → `flight_types`         |
| Delay category                | `POST /api/admin/delay-categories`     | `GET /api/lookups` → `delay_categories`     |
| Category (personnel category) | `POST /api/admin/personnel-categories` | `GET /api/lookups` → `personnel_categories` |
| Location (inventory location) | `POST /api/admin/locations`            | `GET /api/inventory/locations`              |
| Manufacturer                  | `POST /api/admin/manufacturers`        | `GET /api/lookups` → `manufacturers`        |
| Supplier                      | `POST /api/admin/suppliers`            | `GET /api/lookups` → `suppliers`            |

**Bodies and responses**

```json
// POST /api/admin/aircraft   (current_hours optional, starts at 0)
{ "registration": "RP-C9999", "aircraft_type_UUID": "…", "aircraft_status_UUID": "…", "current_hours": 120.5 }
// -> the aircraft status object from section 5

// POST /api/admin/flight-statuses  (description optional, stored as "" when left out)
{ "status_name": "Cancelled", "description": "Sector cancelled before departure." }
// -> { "flight_status_UUID": "…", "status_name": "Cancelled", "description": "…" }

// POST /api/admin/flight-types
{ "type_name": "Training", "description": "Crew training flight." }
// -> { "flight_type_UUID": "…", "type_name": "Training", "description": "…" }

// POST /api/admin/delay-categories  and  POST /api/admin/personnel-categories
{ "category_name": "Crew Availability", "description": "…" }
// -> { "delay_category_UUID" | "personnel_category_UUID": "…", "category_name": "…", "description": "…" }

// POST /api/admin/locations
{ "location_name": "Iloilo Store", "storage_area": "Shelf A1" }
// -> { "location_UUID": "…", "location_name": "Iloilo Store", "storage_area": "Shelf A1" }

// POST /api/admin/manufacturers  and  POST /api/admin/suppliers
{ "organization_name": "Lycoming", "organization_location": "Pennsylvania, USA" }
// -> { "organization_UUID": "…", "organization_name": "…", "organization_location": "…",
//      "is_supplier": false, "is_manufacturer": true }
```

**Rules**

- Text is trimmed. Names are required (max 100 characters; organization fields max 150; description max 500). Unknown fields are rejected (`400`).
- Duplicates are checked **ignoring case**: `409` for the same flight status / flight type / delay category / personnel category name, the same location name **and** storage area, or the same aircraft registration.
- `registration` is stored upper-case, letters / numbers / hyphens only, 2 to 12 characters.
- `aircraft_type_UUID` and `aircraft_status_UUID` must exist (`404 Aircraft type not found`, `404 Aircraft status not found`).
- A supplier and a manufacturer are roles on one organization. If an organization with the same name and location already exists, the new role is attached to it (no duplicate organization, `is_supplier` / `is_manufacturer` show both). Adding a role it already has gives `409 This organization is already a supplier` (or `manufacturer`).
- Errors: `401` without a token, `403` without `User Accounts`, `400` validation.

**Not covered:** editing or deleting a dropdown entry and creating an aircraft type.

---

## 12. Frontend snippets

### API client with auth and error handling

```ts
const API = "http://localhost:5000/api";

export class ApiError extends Error {
    constructor(
        public status: number,
        message: string,
        public details?: unknown,
    ) {
        super(message);
    }
}

export async function api<T>(path: string, init: RequestInit = {}) {
    const token = localStorage.getItem("token");
    const res = await fetch(`${API}${path}`, {
        ...init,
        headers: {
            ...(init.body ? { "Content-Type": "application/json" } : {}),
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            ...init.headers,
        },
    });

    if (res.status === 401) {
        localStorage.removeItem("token");
        window.location.assign("/login"); // session ended or token invalid
    }
    if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new ApiError(
            res.status,
            body.message ?? "Request failed",
            body.details,
        );
    }
    const total = res.headers.get("X-Total-Count");
    return {
        data: (await res.json()) as T,
        total: total === null ? null : Number(total),
    };
}
```

Careful with 401 on the login call itself: wrong credentials also return 401, so skip the redirect for `/auth/login`.

### Show field errors from a 400

```ts
try {
    await api("/personnel/employees", {
        method: "POST",
        body: JSON.stringify(form),
    });
} catch (e) {
    if (e instanceof ApiError && e.status === 400 && Array.isArray(e.details)) {
        // e.details: [{ field: "date_hired", message: "..." }]
        const byField = Object.fromEntries(
            e.details.map((d: any) => [d.field, d.message]),
        );
        setFieldErrors(byField);
    }
}
```

### Paged list

```ts
const page = 0,
    pageSize = 25;
const { data, total } = await api<Employee[]>(
    `/personnel/employees?record_status=Active&limit=${pageSize}&offset=${page * pageSize}`,
);
const pageCount = Math.ceil((total ?? 0) / pageSize);
```

### Download the CSV export

```ts
async function exportLogbook(body: object) {
    const res = await fetch(`${API}/logbook/export`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${localStorage.getItem("token")}`,
        },
        body: JSON.stringify(body),
    });
    if (!res.ok) throw new ApiError(res.status, (await res.json()).message);

    const filename =
        /filename="(.+?)"/.exec(
            res.headers.get("Content-Disposition") ?? "",
        )?.[1] ?? "logbook.csv";
    const url = URL.createObjectURL(await res.blob());
    const a = Object.assign(document.createElement("a"), {
        href: url,
        download: filename,
    });
    a.click();
    URL.revokeObjectURL(url);
}
```
