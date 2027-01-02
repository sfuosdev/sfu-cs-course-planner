# Architecture

> This describes the planned design. Most of it isn't built yet.

## Components

| Component | Technology              | Responsibility                                      |
| --------- | ----------------------- | --------------------------------------------------- |
| Frontend  | React, TypeScript, Vite | User interface and course planning interactions     |
| Backend   | Python, FastAPI         | REST API, business logic and data processing        |
| Database  | PostgreSQL, SQLAlchemy  | Application data, user information and course plans |
| Adminer   | Adminer                 | Browser-based inspection of the local database      |

## How they connect

React frontend -> REST API -> FastAPI backend -> SQLAlchemy -> PostgreSQL

## Course data

Course data comes from the sfucourses API (`api.sfucourses.com`), an unofficial API
not affiliated with SFU. `docs/sfucourses-api.json` is its Swagger 2.0 description.
It covers course outlines, sections, instructors, prerequisites and reviews.

The backend copies course outlines into its own database. The frontend never calls
the sfucourses API directly; it only calls our backend.

How sfucourses outline fields map to the `Course` model:

| sfucourses field      | `Course` column      | Note                                                                         |
| --------------------- | -------------------- | ---------------------------------------------------------------------------- |
| `dept`                | `dept`               | e.g. `"CMPT"`. Indexed for subject search                                    |
| `number`              | `number`             | e.g. `"225"` or `"105W"`, so stored as a string. `dept` + `number` is unique |
| `dept` + `number`     | `course_code`        | Combined, e.g. `"CMPT 225"`. What the frontend displays                      |
| (built by the loader) | `outline_url`        | Link to the course's official SFU page, or `null`                            |
| `title`               | `title`              |                                                                              |
| `units`               | `credits`            | Sent as a string (`"3"`), stored as an integer                               |
| `description`         | `description`        |                                                                              |
| `designation`         | `designation`        |                                                                              |
| `degreeLevel`         | `degree_level`       |                                                                              |
| `prerequisites`       | `prerequisites_text` |                                                                              |
| `corequisites`        | `corequisites_text`  |                                                                              |

Empty strings from the API are stored as `null`.

The client that fetches this data is `SFUCoursesClient` in
`backend/app/services/sfu_courses.py`. It retrieves outlines and parsed
prerequisite trees, and returns descriptions as plain text. The provider URL and
request timeout can be set with `SFU_COURSES_API_BASE_URL` and
`SFU_COURSES_API_TIMEOUT_SECONDS`.

The loader in `backend/app/services/course_import.py` uses this client to fill the
database. It is run with `python -m app.import_courses` (see
[setup.md](setup.md#import-course-data)), and it:

- Normalizes codes and titles: `dept` and `number` are trimmed and uppercased
  (`" cmpt"`, `"105w "` → `CMPT 105W`), and runs of whitespace in titles become
  single spaces. `units` that aren't a whole number (empty, missing, or text)
  become `0` credits.
- Matches existing courses on `dept` + `number`. A course already in the
  database is updated in place and gets a new `last_synced_at`. If a course
  appears twice in one import, the last copy is used.
- Rebuilds each imported course's `prerequisites` rows from the sfucourses
  prerequisite tree, deleting the old rows first. The conversion is described
  under [Data model](#data-model).
- Runs as one transaction, so a failed import changes nothing.

`designation`, `degree_level` and `outline_url` are not filled yet, because
`SFUCoursesClient` doesn't return those fields.

For now, `GET /courses` (`backend/app/api/courses.py`) calls this client live and
returns its shape (`dept`, `number`, `units`, no `id`). That is temporary: #14
replaces it with a database-backed `GET /api/courses` in the shape described in
[api-contracts.md](api-contracts.md). Don't build frontend code against the
current `/courses` response.

## Data model

![ER diagram](er-diagram.png)

The tables are defined as SQLAlchemy models in `backend/app/models/`:

| Table                         | Model                      | Holds                                                                                                |
| ----------------------------- | -------------------------- | ---------------------------------------------------------------------------------------------------- |
| `courses`                     | `Course`                   | One SFU course                                                                                       |
| `prerequisites`               | `Prerequisite`             | A course that another course requires. Rows with the same `group_number` are alternatives            |
| `terms`                       | `Term`                     | An SFU term, keyed by its 4-digit code                                                               |
| `users`                       | `User`                     | An account: email, display username and a hashed password                                            |
| `user_sessions`               | `UserSession`              | A signed-in browser session: a hash of its token and when it expires                                 |
| `plans`                       | `Plan`                     | A user's course plan, with an optional `start_term_code`                                             |
| `plan_courses`                | `PlanCourse`               | One course placed in one `year` and `season` slot of a plan. A course can appear in a plan only once |
| `user_courses`                | `UserCourse`               | A course a user has completed or is taking, with an optional `grade`. One row per user and course    |
| `program_requirements`        | `ProgramRequirement`       | One requirement of a program, e.g. "2 calculus courses"                                              |
| `program_requirement_courses` | `ProgramRequirementCourse` | Links a requirement to the courses that satisfy it, with a `group_label` and `needs_permission`      |

A course's prerequisite rows mean "one course from each group". Rows in the same
`group_number` are alternatives, and every group must be satisfied. Groups are
numbered from 1. The same (course, required course, group) can't be stored twice.

The loader converts the sfucourses prerequisite tree into groups. `and` joins its
children's groups. `or` combines one group from each child, so any nesting can be
stored:

| Tree                     | Rows                                              |
| ------------------------ | ------------------------------------------------- |
| one course: `A`          | group 1: `A`                                      |
| `A and B`                | group 1: `A`; group 2: `B`                        |
| `A or B`                 | group 1: `A`, `B`                                 |
| `A and (B or C)`         | group 1: `A`; group 2: `B`, `C`                   |
| `(A and B) or C`         | group 1: `A`, `C`; group 2: `B`, `C`              |
| `(A and B) or (C and D)` | groups: `A`, `C` / `A`, `D` / `B`, `C` / `B`, `D` |

Both forms mean the same thing. For example, `(A and B) or C` is satisfied by
taking `C`, or by taking both `A` and `B`.

sfucourses sends requirements that aren't courses as course nodes with special IDs,
such as `UNITS:60`, `PERMISSION:permission of the instructor` and
`COREQUISITE:MATH 152`. The loader treats these, and any course that isn't in the
database, as something the app can't check. A group that contains one is left
out. The student might satisfy that group in a way the app can't see, so the app
never blocks a course because of it.

The course's `has_unsupported_prerequisites` is set to `true` when any part of its
prerequisites was left out:

- a group was left out because it names a requirement or course the app can't check
- the tree has a node that is not `and`, `or` or `course`, or a course node with no ID
- sfucourses sends prerequisite text, but no rows are stored, for example because
  there is no tree

The flag is worked out again on every import, so it clears itself when sfucourses
fixes a course's data.

The loader also leaves out a course listed as its own prerequisite.

Known gaps:

- Minimum grades ("with a minimum grade of C-") aren't stored or flagged, because
  almost every course has one. They are only in `courses.prerequisites_text`.
- In an import of CMPT, MACM, MATH and STAT, 78 of 231 courses with prerequisite
  text get no rows. Most need units, permission or a course from another
  department, and 17 have no tree from sfucourses. `CMPT 225` is one of them,
  because every way to satisfy it includes an `ENSC` course, and ENSC isn't
  imported.

## Prerequisite checks

`app/services/prerequisite_check.py` checks every course in a plan against its
prerequisite rows. A group is satisfied when one of its courses is completed or is
planned in an **earlier** term. A course in the same term doesn't count.

Terms are ordered by year of study, and Fall, Spring, Summer within a year, so
Year 1 Summer comes before Year 2 Fall.

Each planned course gets a status:

| Status         | Meaning                                                                  |
| -------------- | ------------------------------------------------------------------------ |
| `met`          | Every group is satisfied                                                 |
| `out_of_order` | The missing courses are in the plan, but in the same term or a later one |
| `missing`      | At least one group has no course anywhere in the plan                    |

`has_unsupported_prerequisites` is passed through, so the frontend can tell the
student to check SFU's wording as well.

### Courses counted as done

The check takes the IDs of courses that count as done before the plan starts:

- **MATH 100, for every student.** Admission to Computing Science needs
  Pre-Calculus 12. In the current import, every course that accepts MATH 100 also
  accepts Pre-Calculus 12 instead: MATH 130, 141W, 150, 151, 154 and 157, MACM 101
  and CMPT 130. sfucourses leaves the high-school option out of its prerequisite
  trees, so without this the planner would tell every student to take MATH 100
  first. The list is `ADMISSION_EQUIVALENT_CODES` in `prerequisite_check.py`.
  Minimum grades still aren't checked, and some courses need a high grade in
  Pre-Calculus 12 (an A for MATH 151, a B+ for MATH 150).
- **Courses marked `completed`.** `GET /api/plans/{plan_id}/prerequisites` reads them
  from the plan owner's `user_courses` rows. `POST /api/prerequisites/check` takes
  them in `completedCourseIds`. The planner uses the second endpoint for guests and
  signed-in users, and runs the check again when a course is marked or unmarked.
  Courses marked `in_progress` don't count as done.

### Guest plans

A guest's plan only exists in the browser, so it has no plan ID.
`POST /api/prerequisites/check` takes the plan's courses in the request body and
runs the same check without signing in. Both endpoints call `check_courses`, which
takes any list of placed courses. `check_plan` passes it a saved plan's courses.

## Degree requirements

Each section of a program's graduation planner is one `program_requirements` row
(`program_code` is e.g. `CMPT_MAJOR`). It lists its courses in
`program_requirement_courses`, and is satisfied by `min_courses` of them and/or
`min_credits` credits.

- `group_label`: courses in the same requirement with the same label are
  alternatives, so only one counts (MATH 150/151). `NULL` means the course is its
  own group. The Breadth requirement uses the Table I column name as the label, so
  4 courses must come from 4 different columns.
- `needs_permission`: a substitute the School has to approve, like MATH 154 for
  MATH 150.

Requirements are loaded from `backend/app/data/cmpt_major.json`, not hard-coded:

```
python -m app.import_courses --dept CMPT MACM MATH STAT
python -m app.load_requirements [--file path.json] [--strict]
```

Import the courses first. The loader expands the JSON's Table I and III rules
(columns, `min_level`, permission courses) into course rows, replaces the
program's old rows so it can be run again, and lists any course codes that aren't
in the database. `app/services/degree_progress.py` compares a plan's courses and the
user's completed courses with these rows and returns `met`, `planned` or `missing`
for each requirement.

Completed courses are stored in `user_courses`, per user rather than per plan. Only
rows with the status `completed` count as completed. In the planner, the checkbox on
a planned course adds or deletes its row, and removing the course from the plan
deletes it too. A guest's completed courses are kept in memory and lost on refresh.

Known gaps:

- Grades aren't checked, so a `completed` course with an `F`, `N` or `W` still counts.
  The planner doesn't ask for a grade, so this only affects grades set through the API.
- Transfer credits and equivalencies aren't supported.
- A course that satisfies several requirements (e.g. a 400-level Table I course for
  Breadth, Depth and BSc) counts toward each of them. The graduation planner may
  not allow that.
- The JSON's `totals` (120 units, 45 upper division) aren't loaded or checked.

## Authentication

Accounts use an email and a password. A signed-in browser holds a random session
token in a cookie, and the backend looks the token up in the `user_sessions` table
on each request. The endpoints are in [api-contracts.md](api-contracts.md#auth).

### Options considered

| Option                                     | Verdict                                                                                                                                                                                         |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Server-side sessions in an HttpOnly cookie | **Chosen.** Logging out deletes the session, so a copied token stops working. JavaScript can't read the cookie, which limits what an XSS bug can steal. Needs one table and no new auth library |
| JWT sent in an `Authorization` header      | Stateless, but a JWT can't be revoked before it expires, so logout only forgets the token in the browser. The frontend also has to store it where scripts can read it                           |
| JWT in an HttpOnly cookie                  | Safer storage than the header, but still can't be revoked, and adds a JWT library and key management                                                                                            |
| SFU login (CAS) or Google/GitHub OAuth     | No passwords to store, but SFU CAS needs the university to register the app, and OAuth adds a provider to set up and depend on. Could be added later                                            |

### How it works

- **Passwords** are hashed with Argon2 (`backend/app/services/passwords.py`) and are
  never stored or returned. Passwords must be 8 to 128 characters.
- **Emails** are stored trimmed and lowercase, so `Student@SFU.ca` and
  `student@sfu.ca` are the same account.
- **Sessions:** login creates a 32-byte random token and sets it in the `session`
  cookie. Only its SHA-256 hash is stored, so a leaked database doesn't leak working
  sessions. A session lasts `SESSION_TTL_DAYS` (default 7), then is rejected and
  deleted. Every login gets a new token, and logout deletes the session on the server.
- **Cookie flags:** `HttpOnly`, `SameSite=Lax`, `Path=/`, and `Secure` unless
  `APP_ENV` is `development` (override with `SESSION_COOKIE_SECURE`).
- **Failed logins** return the same `401` for a wrong password and an unknown email,
  and the backend does the same amount of hashing work for both.
- **Plan access:** every plan belongs to one user through `plans.user_id`. Routes
  under `/api/plans` take the user from the session and never from the request, and
  look plans up with `get_owned_plan` in `backend/app/api/deps.py`. A plan that
  belongs to someone else gets the same `404` as one that doesn't exist. New routes
  that take a `plan_id` should depend on `get_owned_plan` too.

### Known gaps

- No rate limiting or lockout on login or sign-up. Argon2 makes each guess slow, but
  repeated guesses aren't blocked.
- No CSRF token. `SameSite=Lax` stops other sites from sending the cookie with
  `POST`, `PATCH` and `DELETE` requests, and no state-changing route uses `GET`.
  Revisit this if the frontend is ever served from a different site than the API.
- No email verification or password reset.
- The frontend doesn't have login pages yet. Serving the frontend and API from one
  origin (for example a Vite dev proxy for `/api`) or adding CORS with credentials is
  needed before it can use the cookie.
- Sign-up returns `409` for an email that's taken, which reveals that the account
  exists.
- `er-diagram.png` doesn't show `user_sessions` or `user_courses` yet.

## API

The REST API between the frontend and backend is described in
[api-contracts.md](api-contracts.md). Its request and response shapes are Pydantic
schemas in `backend/app/schemas/`.

## Repository layout

- `frontend/src/`: `components/`, `pages/` and `services/`
- `backend/app/`: `api/`, `models/`, `schemas/` and `services/`
- `backend/tests/`: backend tests
- `docs/`: project documentation
