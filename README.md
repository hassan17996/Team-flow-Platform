# TeamFlow – Project & Task Management Platform API

A RESTful backend where users create workspaces, organize projects, assign tasks to team members, collaborate through comments, and track project activity.

<!-- Comment here -->

**Live API:** `<https://team-flow-platform.onrender.com>`
**Swagger docs:** `<https://team-flow-platform.onrender.com/api/docs`

> The API runs on Render's free plan, which spins the service down after 15 minutes without traffic. The first request after a sleep can take up to a minute.

## Tech stack

| Area          | Choice                                                |
| ------------- | ----------------------------------------------------- |
| Framework     | NestJS (TypeScript, CommonJS)                         |
| Database      | PostgreSQL (Neon in production)                       |
| ORM           | TypeORM with migrations (`synchronize` is off)        |
| Auth          | JWT access tokens, bcrypt password hashing, email OTP |
| Validation    | class-validator / class-transformer DTOs              |
| Docs          | Swagger / OpenAPI                                     |
| Email         | Brevo HTTP API (Render's free plan blocks SMTP)       |
| Rate limiting | @nestjs/throttler                                     |
| Tests         | Jest (unit) and Supertest (e2e)                       |

## Project structure

```
src/
  auth/          register, login, OTP verification, password reset, JWT guard
  users/         profile (GET/PATCH /users/me)
  workspaces/    workspaces, members, access service, membership guard
  projects/      projects and project access rules
  tasks/         tasks, filters, pagination, assignment rules
  comments/      task comments
  activities/    activity log and project activity feed
  otp/           OTP issue and verify logic
  mail/          email delivery
  health/        GET /health
  common/        enums, pipes, decorators, pagination DTO
  config/        environment validation
  database/      data-source.ts and migrations/
test/            end-to-end tests
docs/erd/        ERD (image and .dbml)
```

## Prerequisites

- Node.js `<v24.14.0>` or newer
- PostgreSQL 14+ (local or hosted)
- npm

## Local setup

```bash
git clone <https://github.com/hassan17996/Team-flow-Platform.git>
cd teamflow-platform
npm install
cp .env.example .env        # then fill in real values
npm run migration:run       # creates the schema
npm run start:dev
```

The API is then at `http://localhost:3000` and the docs at `http://localhost:3000/api/docs`.

With `BREVO_API_KEY` empty and `NODE_ENV` not set to `production`, OTP codes are printed in the server console instead of being emailed.

Generate strong secrets with:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

## Environment variables

See `.env.example` for the full list with safe placeholders.

| Variable                                             | Purpose                                                    |
| ---------------------------------------------------- | ---------------------------------------------------------- |
| `PORT`                                               | HTTP port (supplied by the host in production)             |
| `NODE_ENV`                                           | `development`, `production` or `test`                      |
| `DATABASE_HOST/PORT/USER/PASSWORD/NAME`              | PostgreSQL connection                                      |
| `DATABASE_SSL`                                       | `true` for hosted databases that require SSL               |
| `JWT_SECRET`                                         | Signs access tokens (at least 32 characters in production) |
| `JWT_RESET_SECRET`                                   | Signs password-reset tokens; must differ from `JWT_SECRET` |
| `JWT_EXPIRES_IN`                                     | Access token lifetime, for example `1h`                    |
| `CORS_ORIGINS`                                       | Comma-separated allowed frontend origins                   |
| `BREVO_API_KEY`, `MAIL_FROM_EMAIL`, `MAIL_FROM_NAME` | Email delivery                                             |

## Scripts

| Script                                                          | Purpose                                                         |
| --------------------------------------------------------------- | --------------------------------------------------------------- |
| `npm run start:dev`                                             | Run with file watching                                          |
| `npm run build`                                                 | Compile to `dist/`                                              |
| `npm run start:prod`                                            | Run the compiled app (`node dist/main`)                         |
| `npm run migration:generate -- src/database/migrations/Name`    | Generate a migration from entity changes                        |
| `npm run migration:run` / `migration:revert` / `migration:show` | Apply, undo, or list migrations                                 |
| `npm run migration:run:prod`                                    | Apply migrations from the compiled `dist/` (used in production) |
| `npm run migration:run:test`                                    | Apply migrations to the test database                           |
| `npm test`                                                      | Unit tests                                                      |
| `npm run test:e2e`                                              | End-to-end tests                                                |

## Database and migrations

The schema is defined by TypeORM entities and created only through migration files in `src/database/migrations/`. `synchronize` is disabled in every environment.

The ERD is in `docs/erd/` (image and `.dbml` source). Tables: `users`, `workspaces`, `workspace_members`, `projects`, `tasks`, `comments`, `activities`, `otps`.

Key rules enforced by the database:

- `workspace_members` has a unique `(workspace_id, user_id)` pair.
- Deleting a workspace cascades to its members and projects; deleting a project cascades to its tasks, comments and activities, so no orphaned tasks remain.
- Deleting a task keeps its activity history (`activities.task_id` becomes `NULL`) and removes its comments.
- A task's assignee is set to `NULL` if the user is deleted.

## API overview

All routes except those marked public need `Authorization: Bearer <accessToken>`. Full details and schemas are in Swagger.

| Module        | Endpoints                                                                                                                                                          |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Auth (public) | `POST /auth/register`, `/auth/verify-email`, `/auth/resend-verification`, `/auth/login`, `/auth/forgot-password`, `/auth/verify-reset-otp`, `/auth/reset-password` |
| Auth          | `GET /auth/me`                                                                                                                                                     |
| Users         | `GET /users/me`, `PATCH /users/me`                                                                                                                                 |
| Workspaces    | `POST /workspaces`, `GET /workspaces`, `GET /workspaces/:id`, `PATCH /workspaces/:id`, `DELETE /workspaces/:id`                                                    |
| Members       | `POST/GET /workspaces/:id/members`, `PATCH/DELETE /workspaces/:id/members/:userId`                                                                                 |
| Projects      | `POST/GET /workspaces/:id/projects`, `GET/PATCH/DELETE /projects/:id`                                                                                              |
| Tasks         | `POST/GET /projects/:id/tasks`, `GET/PATCH/DELETE /tasks/:id`                                                                                                      |
| Comments      | `POST/GET /tasks/:id/comments`, `PATCH/DELETE /comments/:id`                                                                                                       |
| Activity      | `GET /projects/:id/activities`                                                                                                                                     |

List endpoints accept `page` and `limit` and return `{ data, meta: { total, page, limit, totalPages } }`. Task lists also accept `status`, `priority`, `assigneeId`, `sortBy` and `order`.

Errors share one shape: `{ statusCode, error, message }`.

## Business rules

- **Roles:** `OWNER` and `MEMBER`. A workspace has exactly one owner. Ownership is transferred with `PATCH /workspaces/:id/members/:userId` and `{ "role": "OWNER" }`; the previous owner becomes a member.
- **Workspace:** only members can see it; only the owner can rename or delete it and manage members. Non-members receive `404`, so the existence of a workspace is not revealed.
- **Projects:** any member can create, view and edit; only the owner can delete.
- **Tasks:** any member can create and edit (including status). Assignees must be members of the task's workspace. The owner or the task's creator can delete a task.
- **Comments:** members can comment; only the author can edit or delete their own comment.
- **Activity:** recorded for project creation, task creation, task assignment and task status changes.
- **Removing a member** unassigns their tasks in that workspace.

## Security

- Passwords are hashed with bcrypt; password hashes and OTP hashes are never returned by the API.
- Email OTPs are 6 digits, stored hashed, expire after 5 minutes, are single-use, and are locked after 5 wrong attempts.
- Verification and password-reset responses do not reveal whether an email exists. Login returns the same error for unknown users and wrong passwords.
- Unverified users cannot sign in or use protected routes. Tokens are re-checked against the database on every request.
- The password-reset token is signed with a separate secret and cannot be used as an access token.
- Rate limiting on all routes, with a stricter limit (10 requests per minute per IP, Auth endpoints have only 5 requests) on authentication and OTP endpoints.
- Request bodies are validated with a whitelist: unknown fields are rejected, and ids such as `createdById` or `projectId` in a body are never trusted. Ownership and relationships are checked on the server.
- Helmet security headers and CORS restricted to `CORS_ORIGINS`.
- Secrets live only in environment variables; `.env` is git-ignored.

### Transactions

Multi-step writes run in a database transaction:

- creating a workspace and its owner membership
- transferring ownership (with a row lock)
- removing a member and unassigning their tasks
- creating a project with its activity record
- creating or updating a task together with its activity records (with a row lock on update)
- issuing an OTP (invalidating older codes and saving the new one)

Deleting a project is atomic through `ON DELETE CASCADE`.

## Testing

Unit tests cover the important services (auth, OTP, tasks):

```bash
npm test
```

End-to-end tests run the real app against a separate PostgreSQL database with a fake mail service. They refuse to run unless the database name contains `test`.

```bash
# 1. create an empty database, e.g. teamflow_test
# 2. create .env.test (same variables as .env, with DATABASE_NAME=teamflow_test and different JWT secrets)
npm run migration:run:test
npm run test:e2e
```

The e2e suite covers registration, OTP verification, login, password reset, workspace membership rules, projects, tasks (assignee rules, filters, activity), comments.

## Deployment

Production runs on Render (API) with Neon (PostgreSQL).

**Render settings**

| Setting       | Value                                                                 |
| ------------- | --------------------------------------------------------------------- |
| Build Command | `npm ci --include=dev && npm run build && npm run migration:run:prod` |
| Start Command | `npm run start:prod`                                                  |

Environment variables are configured in the Render dashboard (see the table above). `DATABASE_SSL=true` is required for Neon, and `PORT` is provided by Render.

**Migrations:** Render's Pre-Deploy Command is not available on the free plan, so migrations run at the end of the build. A failing migration fails the deploy and the previous version keeps running.

**Email:** the free plan blocks outbound SMTP, so OTP emails are sent through the Brevo HTTP API.

**Release checklist**

- [ ] `/api/docs` loads
- [ ] Register → verify email → login works on the public URL
- [ ] A workspace → project → task → comment flow works on the public URL
