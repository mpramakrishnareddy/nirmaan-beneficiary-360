# Nirmaan One — Local Testing Guide

This guide covers running **Nirmaan One** locally to test the three roles (Admin, Project Manager, Field Operator).
The default database is SQLite; set `DATABASE_URL` in `.env` to use PostgreSQL instead.

---

## 1. Setup

```bash
make install          # venv + backend and frontend dependencies
cp .env.example .env  # optional: every setting has a safe dev default
```

Seeded users (override in `.env`):
- `ADMIN_EMAIL=admin@nirmaan.local` / `ADMIN_PASSWORD=admin123`
- `PM_EMAIL=pm@nirmaan.local` / `PM_PASSWORD=pm123`
- `FIELD_EMAIL=field@nirmaan.local` / `FIELD_PASSWORD=field123`

---

## 2. Seed the database

```bash
make seed        # demo data, then `make seed-local`
make seed-local  # only the role data: 3 users, sample projects, assignments, beneficiaries,
                 # milestones, identity_links and a pending merge request (idempotent)
```

---

## 3. Start the app

```bash
make dev   # FastAPI on http://127.0.0.1:8000, Vite on http://127.0.0.1:5173
```

---

## 5. Seeded Test Accounts & Routes

| Role | Email | Password | Dashboard Route |
|---|---|---|---|
| **Admin** | `admin@nirmaan.local` | `admin123` | `http://127.0.0.1:5173/dashboard/admin` |
| **Project Manager** | `pm@nirmaan.local` | `pm123` | `http://127.0.0.1:5173/dashboard/pm` |
| **Field Operator** | `field@nirmaan.local` | `field123` | `http://127.0.0.1:5173/dashboard/field` |

---

## 6. Verification Checklist

1. **Login as each of the 3 test users**:
   - Admin lands on `/dashboard/admin`
   - Project Manager lands on `/dashboard/pm`
   - Field Operator lands on `/dashboard/field`
2. **RBAC enforcement**:
   - Field Operator attempting to create a project (`POST /api/projects`), approve/reject merges, unmerge, or access `/dashboard/admin` or `/dashboard/pm` receives `403 Forbidden` (API) / Access Denied (UI).
   - Project Manager sees only managed projects (`Bengaluru North School Cohort 2025`, `Mysuru Retail Skilling Batch 1`) and cannot see Admin-only projects (`Bengaluru Impact Hiring Drive`) or `/users` / `/audit`.
   - Admin has access to all projects, user/role management (`/users`), merge approvals (`/merge-requests`), unmerge, and `app_logs` (`/audit`).
3. **Merging & Unmerging Flow**:
   - Field Operator enters a beneficiary matching an existing person on `phone + dob` or `name + dob + centre` -> system creates a `pending` `merge_requests` row without auto-merging.
   - Project Manager accepts -> both `identity_links` point to one `canonical_beneficiary_id`, enrollments/milestones move to canonical profile, funnel count does not double count, and `app_logs` records the merge.
   - Project Manager rejects -> pair is marked `rejected` and not suggested again unless beneficiary data changes.
   - Admin clicks **Unmerge (Admin)** -> removes one `identity_links` row and restores separate active profiles without deleting any data.
4. **Automated Tests**:
   ```bash
   cd backend && python -m pytest -q
   cd frontend && npm test
   ```

