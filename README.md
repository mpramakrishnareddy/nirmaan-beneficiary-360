# Nirmaan Beneficiary 360 — Final Hackathon MVP

Beneficiary 360 is a project-aware beneficiary lifecycle application for Nirmaan. It maintains one central identity for each person while allowing each project to manage its own roster, interventions, enrolments, progress updates and outcomes. Central administrators can view the consolidated beneficiary journey across projects; project users work within the projects assigned to them.

> **MVP scope:** School Adoption, Skill Development and Impact Hiring are represented as configurable interventions/programs. Eligibility is rule-based. An eligibility result is a recommendation—not an automatic enrolment. A human decision is required before Impact Hiring enrolment.

## 1. What the MVP supports

- Secure demo login using JWT and three application roles.
- Central beneficiary registry with generated Nirmaan beneficiary code and optional existing/external ID.
- Duplicate checks against existing external ID, normalized phone number and normalized email. Potential matches are returned for review; the system does not automatically merge records.
- Project creation and configuration, including the interventions available to that project.
- Project roster: add an existing beneficiary to a project without creating a second person record.
- Project-level user assignment and project-scoped data retrieval.
- Program/intervention configuration: create, edit, activate/deactivate, reorder and archive.
- Configurable eligibility rules using beneficiary profile attributes and completed prior interventions.
- Eligibility evaluation with matched and missing conditions, pending human approval, rejection with reason, and explicit enrolment after approval.
- Intervention enrolment progress updates (`ENROLLED`, `IN_PROGRESS`, `COMPLETED`, `WITHDRAWN`) and program-specific data capture.
- Consolidated beneficiary profile with project memberships, enrolments, recommendations and chronological journey events.
- Impact Insights dashboard with project filter, headline metrics, intervention/project comparisons, geographic reach, education distribution and hiring outcome signals derived from captured program data.

## 2. Application modules

### Frontend modules

| Module / route | Purpose | Main user actions |
|---|---|---|
| Login (`/login`) | Authenticate demo users | Sign in and establish the JWT-backed session used by API requests |
| Overview (`/`) | Landing dashboard | Review top-level beneficiary, intervention, enrolment, completion and pending recommendation metrics |
| Projects (`/projects`) | Project administration and project workspace | Create/edit/archive projects, select linked interventions, assign project users, inspect project beneficiary roster |
| Beneficiaries (`/beneficiaries`) | Beneficiary registry and project roster view | Search records, register a person, select project context, identify possible duplicates |
| Beneficiary 360 (`/beneficiaries/:id`) | Person-level lifecycle view | Review profile, project memberships, intervention enrolments, eligibility recommendations, update progress and view journey timeline |
| Programs (`/programs`) | Intervention catalogue | Create/edit interventions, change display order, activate/deactivate/archive interventions and manage eligibility rules |
| Eligibility (`/eligibility`) | Eligibility work queue and rule management | Evaluate a beneficiary, inspect matched/missing criteria, approve/reject recommendations and enrol after approval |
| Impact Insights (`/insights`) | Leadership impact dashboard | Filter by project and review aggregate reach, intervention progress, geography, education and recorded hiring outcomes |

### Backend modules

| Backend module | Responsibility |
|---|---|
| `common/auth` | Login endpoint, JWT validation guard, role metadata and role guard |
| `beneficiaries` | Central beneficiary create/list/detail, duplicate checks, project-scoped visibility and project membership on registration |
| `projects` | Project CRUD/archive, project-program links, project-user assignment, project roster management and project access checks |
| `programs` | Intervention catalogue CRUD, ordering, activation/deactivation and safe archive behaviour |
| `eligibility` | Eligibility rule CRUD, condition validation, evaluation, recommendation queue, human decision and approved recommendation enrolment |
| `enrollments` | Project-scoped enrolment creation, stage-order validation, status/progress updates and journey-event creation |
| `analytics` | Authenticated dashboard aggregates, scoped to the projects assigned to the user where applicable |
| `PrismaService` | Prisma ORM access to PostgreSQL |

## 3. Architecture and technology

```text
Browser
  └── Next.js 14 + React + TypeScript
        └── REST calls with JWT Bearer token
              └── NestJS + TypeScript API (/api/v1)
                    ├── Authentication / role guards
                    ├── Beneficiaries
                    ├── Projects
                    ├── Programs
                    ├── Eligibility
                    ├── Enrollments / Journey events
                    └── Analytics
                          └── Prisma ORM
                                └── PostgreSQL 16
```

- **Frontend:** Next.js 14, React 18, TypeScript.
- **Backend:** NestJS 10, TypeScript, REST API.
- **Database:** PostgreSQL 16.
- **ORM:** Prisma 6.
- **Local runtime:** Docker Compose.
- **Authentication:** local JWT login with bcrypt password verification.
- **Charts:** client-side visualizations in the Impact Insights screen.
- **Document storage:** the `Document` model stores metadata/storage references. Azure Blob integration and actual production file storage are not implemented in this hackathon MVP.

The application is structured as a modular monolith: modules are separated by domain but deployed as one API service and one frontend service for the MVP.

## 4. Core data model and relationships

| Entity | What it represents |
|---|---|
| `User` | Application user and role (`CENTRAL_ADMIN`, `PROGRAM_MANAGER`, `FIELD_OFFICER`) |
| `Project` | A time-bound or operational Nirmaan project/workstream with its own intervention set and roster |
| `ProjectProgram` | Join between a project and the interventions enabled for it; includes display order |
| `ProjectUser` | Join between a project and its assigned users |
| `Beneficiary` | Canonical person identity shared across projects; has generated `beneficiaryCode` and optional `externalId` |
| `ProjectBeneficiary` | Project-specific membership/roster entry for a beneficiary |
| `Program` | Configurable intervention, such as School Adoption, Skill Development or Impact Hiring |
| `Enrollment` | A beneficiary's participation in one program within one project; stores status, dates, notes and program-specific JSON data |
| `EligibilityRule` | Configurable conditions associated with a program |
| `EligibilityResult` | Evaluation result/recommendation for a beneficiary, program and optionally a project |
| `JourneyEvent` | Chronological activity/milestone event used by Beneficiary 360 |
| `Document` | Document metadata and storage key/reference; not a file blob store |
| `AuditLog` | Audit-related model reserved for recording application activity; comprehensive audit coverage is a production hardening item |

**Important identity rule:** do not create one beneficiary row per project. A person has one central `Beneficiary` record and can have multiple `ProjectBeneficiary` memberships. Project-specific enrolments and outcomes are stored against the project. The Beneficiary 360 profile consolidates the journey while respecting project visibility in the API.

## 5. Functional flow — end to end

### A. Project setup

1. Central Admin or an authorized Program Manager signs in.
2. Create a project with a unique project code and name.
3. Select the interventions that are available in that project and set their order.
4. Assign Program Managers and Field Officers to the project.
5. Project users see only projects assigned to them; Central Admin can view all projects.

### B. Beneficiary registration and project membership

1. User selects the active project context.
2. Search the beneficiary registry before creating a new record.
3. If the person already exists, add that beneficiary to the project roster. This creates a `ProjectBeneficiary` membership, not a duplicate beneficiary.
4. If the person is new, capture profile details, existing ID (if any), contact details, education/location and consent fields.
5. The API checks external ID, normalized phone and normalized email for possible duplicates.
6. If a possible duplicate is found, creation is blocked and the matching record(s) are returned to Central Admin for manual review.
7. If no duplicate is found, the API creates a central beneficiary code and person record, creates the project membership and records a journey event.

### C. Intervention lifecycle

1. The project defines which interventions are available and their sequence (for example School Adoption → Skill Development → Impact Hiring).
2. Enrol the beneficiary in the first applicable intervention. The API checks that the intervention belongs to the selected project and that the prior configured intervention is completed where a prior stage exists.
3. Update the enrolment as work progresses: `ENROLLED` → `IN_PROGRESS` → `COMPLETED`, or `WITHDRAWN` when applicable.
4. Capture program-specific details in `programData` and add notes/milestones.
5. Each enrolment creation, status change or progress-data update appends a `JourneyEvent` for the Beneficiary 360 timeline.

### D. Eligibility and Impact Hiring approval

1. Program Manager configures an active eligibility rule for the target intervention.
2. A project user runs eligibility evaluation for a beneficiary in a selected project.
3. The rule engine evaluates configured conditions such as age, completed prior program, education, location, gender, consent, guardian consent and identity status.
4. The result is `PENDING` when all conditions match, or `INCOMPLETE` when one or more conditions are missing/unmet. `INCOMPLETE` is a follow-up state, not an automatic rejection.
5. The user reviews matched and missing conditions in the Eligibility queue.
6. An authorized project user or Central Admin approves or rejects the recommendation and can record a reason.
7. Approval does not create an enrolment. The user must explicitly choose **Enroll**.
8. Impact Hiring enrolment is guarded by the API: it must originate from an approved eligibility recommendation. The resulting enrolment and decision are visible in the beneficiary journey.

### E. Impact Insights

1. The user opens Impact Insights.
2. The page loads the authenticated dashboard and available projects.
3. When a project is selected, the page loads that project's beneficiary roster and project-specific enrolments.
4. The page derives aggregate metrics and visualizations from returned beneficiary/enrolment data: reach, intervention performance, geographic reach, education profile and hiring outcome signals.
5. Hiring outcome counts are inferred from captured employment-status values containing terms such as `joined`, `employed` or `placed`. They are **recorded outcome signals**, not independently verified job placements.

## 6. Roles and access model

| Capability | Central Admin | Program Manager | Field Officer |
|---|---:|---:|---:|
| View all projects | Yes | Assigned projects | Assigned projects |
| Create project | Yes | Yes | No |
| Edit/archive project | Yes | Assigned project | No |
| Assign project users | Yes | Assigned project | No |
| Register/add beneficiary to project | Yes | Assigned project | Assigned project |
| Manage interventions and eligibility rules | Yes | Yes | No |
| Evaluate eligibility | Yes | Assigned project | Assigned project |
| Review eligibility recommendation | Yes | Assigned project | Assigned project (project membership is the current API authorization boundary) |
| Create/update enrolment and progress | Yes | Assigned project | Assigned project |
| View Impact Insights | All-project scope | Assigned-project scope | Assigned-project scope |

**Authorization caveat:** this is a hackathon-grade access model. Before real deployment, enforce the intended permission matrix consistently on every endpoint and action, and perform a security review. The current code's exact guard coverage is not equivalent to a production policy engine.

## 7. GitHub upload and local setup with Docker Compose

### 7.1 What needs to be installed locally

Only **Docker Desktop** with Docker Compose v2 is required to run the MVP. You do not need to install Node.js, npm, Nest CLI, Next.js, Prisma or PostgreSQL on your Windows machine. The Dockerfiles install application dependencies, generate Prisma Client and build both applications inside Docker images.

For browser-based GitHub upload, a GitHub account is sufficient:

1. Create a private repository named `nirmaan-beneficiary-360` at <https://github.com/new>.
2. Do not initialize a second README if you are uploading this complete project.
3. Extract the project ZIP locally.
4. In the new repository, choose **Add file → Upload files** and upload the extracted project contents (not the ZIP itself).
5. Commit with a message such as `Initial Nirmaan Beneficiary 360 MVP`.
6. Ensure `.env` is not uploaded. Commit `.env.example` only.

For large uploads, GitHub Desktop or Git is an alternative; neither Node.js nor npm is required for uploading.

### 7.2 First-time setup

1. Install and start Docker Desktop.
2. Open PowerShell in the repository root (the folder containing `docker-compose.yml`).
3. Create your local environment file:

```powershell
Copy-Item .env.example .env
```

4. For a local demo, the defaults in `.env` work. Before sharing the environment with others, change `JWT_SECRET` and `POSTGRES_PASSWORD` to strong values. Keep `.env` private.
5. Build and start all services:

```powershell
docker compose up --build -d
```

The first run downloads the PostgreSQL and Node base images, installs npm dependencies inside the frontend/backend images, builds the frontend/backend, waits for PostgreSQL, applies the Prisma schema, seeds demo data and starts the API.

### 7.3 Check status and logs

```powershell
docker compose ps
docker compose logs -f backend
docker compose logs -f frontend
```

Open:

- Frontend: <http://localhost:3001>
- API base: <http://localhost:4001/api/v1>
- PostgreSQL host port (optional pgAdmin connection): `5433`

### 7.4 Seeded demo accounts and scenario

The backend runs `prisma db seed` on startup. The seed script uses stable IDs and upserts so repeated starts reuse the demo records instead of creating another copy. It creates synthetic users, three interventions, a demo project, project memberships, project user assignments, beneficiaries, prior enrolments and eligibility rules. It also seeds a pending Impact Hiring recommendation for Ananya Rao so the human-review step can be demonstrated.

| Role | Email | Password |
|---|---|---|
| Central Admin | `admin@nirmaan.local` | `ChangeMe123!` |
| Program Manager | `manager@nirmaan.local` | `ChangeMe123!` |
| Field Officer | `field@nirmaan.local` | `ChangeMe123!` |

Demo project: `COMMUNITY_PATHWAYS` (Community Pathways Project).

Demo beneficiary: Ananya Rao (`NIR-DEMO-1001`), with School Adoption and Skill Development completed and a pending Impact Hiring eligibility recommendation. A human must approve the recommendation and explicitly enrol her; the seed does not create a hiring enrolment automatically.

All seed records are synthetic. Never replace them with real beneficiary data in a public repository.

### 7.5 Database persistence and reset

PostgreSQL data is stored in the dedicated Docker volume `nirmaan_beneficiary360_demo_data`. It is intentionally separate from the earlier local MVP volume so this GitHub-ready setup does not overwrite that database.

- `docker compose down` stops containers but keeps the database volume.
- `docker compose up -d` starts the existing environment and reruns the idempotent seed script.
- **Destructive reset only:** `docker compose down -v` deletes the database volume and all local data. Use it only when you intentionally want a completely fresh demo database.

The backend container runs `prisma db push --skip-generate` without `--accept-data-loss`, then `prisma db seed`. On a fresh dedicated volume, this creates the schema. If a future schema change would require dropping or rewriting existing data, startup should fail rather than silently accept data loss. Back up and review migrations before upgrading a database that contains data you need to preserve.

### 7.6 Useful commands

```powershell
# Rebuild after source changes
docker compose up --build -d

# Follow all logs
docker compose logs -f

# Stop containers, preserve database
docker compose down

# Show container status
docker compose ps
```

## 8. API reference (MVP routes)

All routes are under `/api/v1`. Except the login route, API calls are expected to include `Authorization: Bearer <accessToken>`.

| Method | Route | Purpose |
|---|---|---|
| `POST` | `/auth/login` | Authenticate and return access token |
| `GET` | `/projects` | List projects visible to current user |
| `POST` | `/projects` | Create project |
| `PATCH` | `/projects/:id` | Update project and configured intervention list |
| `DELETE` | `/projects/:id` | Delete an unused project or archive a project with activity |
| `GET` | `/projects/users` | List users for project assignment |
| `POST` | `/projects/:id/users` | Assign a user to a project |
| `DELETE` | `/projects/:id/users/:userId` | Remove project assignment |
| `GET` | `/projects/:id/beneficiaries` | List project roster and project enrolments |
| `POST` | `/projects/:id/beneficiaries` | Add an existing beneficiary to a project |
| `GET` | `/beneficiaries` | Search/list beneficiaries, optionally scoped by project |
| `GET` | `/beneficiaries/:id` | Get Beneficiary 360 profile and journey |
| `POST` | `/beneficiaries` | Register beneficiary and optionally add to a project |
| `GET` | `/programs` | List interventions |
| `POST` | `/programs` | Create intervention |
| `PATCH` | `/programs/:id` | Update intervention, order or active state |
| `DELETE` | `/programs/:id` | Delete unused intervention or archive one referenced by history |
| `GET` | `/eligibility/rules` | List eligibility rules |
| `POST` | `/eligibility/rules` | Create eligibility rule |
| `PATCH` | `/eligibility/rules/:id` | Update eligibility rule |
| `DELETE` | `/eligibility/rules/:id` | Deactivate/archive eligibility rule |
| `POST` | `/eligibility/evaluate` | Evaluate beneficiary against configured rules in a project |
| `GET` | `/eligibility/recommendations` | List recommendations visible to current user |
| `POST` | `/eligibility/:id/decision` | Approve or reject recommendation |
| `POST` | `/eligibility/:id/enroll` | Create enrolment from approved recommendation |
| `GET` | `/enrollments` | List enrolments visible to current user |
| `POST` | `/enrollments` | Create a non-Impact-Hiring enrolment |
| `PATCH` | `/enrollments/:id` | Update status, notes and program data |
| `PATCH` | `/enrollments/:id/status` | Update enrolment status |
| `GET` | `/analytics/dashboard` | Return dashboard aggregate metrics |

## 9. Eligibility rule model

Rules are stored as JSON with an `all` array. All listed conditions must match for a recommendation to become `PENDING`.

```json
{
  "all": [
    { "field": "completedProgram", "op": "eq", "value": "SCHOOL_ADOPTION" },
    { "field": "age", "op": "gte", "value": 16 },
    { "field": "age", "op": "lte", "value": 25 },
    { "field": "educationLevel", "op": "in", "value": ["10th Pass", "12th Pass", "Graduate"] }
  ]
}
```

Supported fields in the evaluator: `age`, `completedProgram`, `educationLevel`, `location`, `gender`, `consentRecorded`, `guardianConsent`, `identityStatus`.

Supported operators: `eq`, `gte`, `lte`, `in`, `contains`.

## 10. Demo scenario

1. Sign in as `admin@nirmaan.local`.
2. Open Projects and select the seeded project (or create a project and link the interventions).
3. Assign the Program Manager and Field Officer to the project.
4. Open Beneficiaries and inspect the synthetic beneficiary `NIR-DEMO-1001` (Ananya Rao) if present in the seed data.
5. Open Beneficiary 360 and inspect project membership and prior intervention history.
6. Open Eligibility and inspect Ananya’s seeded pending Impact Hiring recommendation (or run a fresh evaluation for another beneficiary).
7. Review matched/missing criteria, approve the recommendation and then explicitly enrol.
8. Update the Impact Hiring enrolment with employment status/outcome data and save.
9. Open Impact Insights, select the project and review the derived metrics and charts.

The seeded data is synthetic and intended for local demonstration only. The eligibility result depends on the current date, configured rules and the beneficiary's seeded profile/history.

## 11. Current limitations and production-readiness backlog

- Replace demo JWT login with organization SSO (for example Microsoft Entra ID), secure cookie/session handling, refresh/revocation and managed secrets.
- Revisit authorization end-to-end. Ensure every beneficiary, project, rule, recommendation, enrolment and analytics operation applies a consistent project/role policy.
- Replace the local timestamp-derived beneficiary code with a collision-safe sequence/ULID strategy and add database-level normalized identity constraints/transaction-safe duplicate handling.
- Replace `prisma db push` bootstrap with reviewed, versioned migrations and CI migration validation. Back up existing data before schema changes.
- Add concurrency-safe enrolment/eligibility operations and explicit transaction boundaries for recommendation decision plus enrolment.
- Add comprehensive unit, integration and end-to-end tests; the current repository is a hackathon MVP, not a certified production system.
- Add pagination, server-side filtering, export controls, accessibility checks and responsive/mobile field workflows.
- Implement private Azure Blob document storage, malware scanning, file validation, short-lived access URLs and retention policies. Current `Document` data is metadata only.
- Add comprehensive audit event writing, structured logs, request IDs, rate limits, security headers, monitoring and alerting.
- Add eligibility rule versioning, effective dates, reproducible evaluation snapshots and rule test cases.
- Add notification workflows and background processing for reminders, re-evaluation and integrations.
- Establish consent, guardian-consent, data minimization, retention/deletion, encryption and safeguarding controls before handling real beneficiary data, especially minors.
- Verify hiring outcomes with an explicit source/evidence workflow. The dashboard's current hiring metric is derived from entered status strings and is not independently verified.
- Review applicable legal, privacy and organizational safeguarding requirements before a live pilot.

## 12. Documentation and diagrams

- `docs/functional-flow.md` — readable end-to-end functional flow.
- `diagrams/nirmaan-beneficiary-360-final-functional-flow.drawio` — editable diagrams.net (draw.io) functional flow.
- `docs-architecture.md` — initial architecture notes; this README describes the current project-aware MVP scope.

## External data integrations

The **External data sources** menu is available to Central Admin users. It allows the administrator to register multiple external REST API sources, configure authentication and field mapping, run an immediate pull, set a recurring refresh interval, pause/resume scheduled pulls, inspect sync history, and soft-remove a connection.

### How the data pull works

1. Central Admin creates a connection with a trusted HTTPS `GET` endpoint.
2. The administrator selects authentication (none, bearer token, API key header, or basic authentication), configures optional query parameters and the response array path, and maps source fields to the central Beneficiary fields.
3. **Pull data now** starts an immediate sync. The backend reads the response array and imports each record into the central beneficiary registry.
4. External records are linked through `ExternalBeneficiaryRef` using `(sourceId, sourceRecordId)`. Repeated pulls update the same beneficiary rather than creating another copy.
5. When a new source record has an exact email/phone match to one unambiguous central beneficiary, the source reference is linked to that existing beneficiary. Ambiguous matches are not automatically merged.
6. The backend checks due connections every minute. When due, it pulls records and adds the last successful sync timestamp as the configured `sinceParam` query parameter. Set this parameter to blank when the upstream API does not support incremental filtering.
7. Pause disables scheduled pulls. Remove soft-deletes the connection and stops future pulls. Previously imported beneficiary records and sync history are retained.

### External API configuration

- HTTPS `GET` APIs are supported in this MVP.
- Response must be JSON. `dataPath` must resolve to an array; use `data.records` for `{ "data": { "records": [...] } }`, or leave it blank when the response itself is an array.
- Field mapping is a JSON object from Nirmaan field names to source JSON paths. Required mappings: `externalId`, `firstName`, `lastName`. Supported optional mappings: `dateOfBirth`, `gender`, `phone`, `email`, `location`, `educationLevel`, `consentRecorded`, `guardianConsent`, `identityStatus`, `sourceUpdatedAt`.
- Default mapping example:

```json
{
  "externalId": "id",
  "firstName": "first_name",
  "lastName": "last_name",
  "dateOfBirth": "date_of_birth",
  "gender": "gender",
  "phone": "phone",
  "email": "email",
  "location": "location",
  "educationLevel": "education_level",
  "consentRecorded": "consent",
  "guardianConsent": "guardian_consent",
  "identityStatus": "identity_status",
  "sourceUpdatedAt": "updated_at"
}
```

- Supported refresh intervals are 15 minutes to 30 days. The first pull imports the records returned by the endpoint; subsequent pulls send the last successful sync time in `sinceParam`.
- Credentials are encrypted at rest using AES-256-GCM. They are not returned by the API. Custom headers and query parameters must not contain credentials; use the dedicated authentication controls.
- The raw external payload is not stored. A normalized mapped snapshot is retained with the source-reference record for troubleshooting and traceability.

### Configure the encryption key

Set `INTEGRATION_ENCRYPTION_KEY` in `.env` before creating authenticated connections. Generate a strong unique value, for example:

```bash
openssl rand -hex 32
```

Keep this value private and persistent. If it is lost or changed, saved API credentials cannot be decrypted and the connections must be reconfigured. Never commit `.env` to GitHub.

### Integration API endpoints

All endpoints require a valid bearer token and the `CENTRAL_ADMIN` role.

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/v1/integrations` | List connections (credentials excluded) |
| POST | `/api/v1/integrations` | Add a connection |
| PATCH | `/api/v1/integrations/:id` | Update configuration |
| PATCH | `/api/v1/integrations/:id/status` | Pause or resume scheduled pulls |
| POST | `/api/v1/integrations/:id/sync` | Trigger a manual pull |
| GET | `/api/v1/integrations/:id/runs` | View sync history |
| DELETE | `/api/v1/integrations/:id` | Soft-remove a connection |

### MVP boundaries and production considerations

This first adapter supports JSON `GET` endpoints with one response array per request. Cursor/page pagination, OAuth2 client credentials, webhooks, per-source project assignment, field-level conflict policies, and automated duplicate-resolution review are not included yet. Exact email/phone matching is deliberately conservative; ambiguous records are not auto-merged. Before production use, add an outbound host allowlist, distributed scheduler/locking for multiple backend replicas, retry/backoff and dead-letter handling, pagination adapters, upstream contract tests, and a formal consent/data-retention policy.
