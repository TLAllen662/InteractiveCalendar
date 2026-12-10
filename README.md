# Interactive Calendar

An interactive calendar for college students to keep track of classes,
assignments, and other commitments. The app combines a monthly calendar and
local task list with an optional, read-only view of Google Calendar events.

**Live application:** [interactive-calendar-cyan.vercel.app](https://interactive-calendar-cyan.vercel.app/)

## Problem statement

College students juggle lectures, assignment deadlines, exams, and personal
commitments across several tools. Interactive Calendar puts a monthly calendar,
a per-day task list, and (optionally) their Google Calendar events in a single
lightweight, responsive web app, behind a simple sign-in.

## Features

- Register, sign in, and sign out; all calendar pages require authentication.

- Navigate between months, select a day, and return to today.
- Add dated tasks, edit them, mark them complete, and delete them.
- Save tasks in the current browser using local storage. Tasks do not sync
  between browsers or devices and may be lost if browser data is cleared.
- Optionally view events from your primary Google Calendar for the selected day.
- Session expiry, validation, and success/error feedback on all auth flows.
- Use a responsive layout on mobile, tablet, and desktop.

Courses, Assignments, and Settings are currently placeholder pages; their
features are not implemented.

## Technologies

- React 19, React Router 7, Vite 8, and plain CSS for the SPA.
- React Context for authentication and shared task state, with local component
  state for forms and calendar selection.
- Web Crypto API (HMAC-SHA-256 and PBKDF2) for JWT signing and password hashing;
  no extra runtime dependencies.
- Google Calendar API and Google Identity Services for optional event access.
- Vitest, React Testing Library, jsdom, `@vitest/coverage-v8`, Oxlint, and
  Playwright for testing and linting.

Runtime dependencies are only `react`, `react-dom`, and `react-router-dom`;
everything else is a development dependency. See
[`package.json`](./interactive-calendar/package.json) for exact versions.

The application source, dependency manifest, and lockfile are in
[`interactive-calendar/`](./interactive-calendar/).

## Setup and installation

The versions in the lockfile require Node.js **22.22.2 or newer in the 22.x
series, 24.15.0 or newer in the 24.x series, or 26 or newer**, plus npm.

```sh
git clone https://github.com/TLAllen662/InteractiveCalendar.git
cd InteractiveCalendar/interactive-calendar
npm ci
npm run dev
```

Open the local URL printed by Vite, normally `http://localhost:5173`. Google
Calendar is optional; the calendar and local tasks work without it.

From `interactive-calendar/`, use:

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the development server. |
| `npm run build` | Create the production build in `dist/`. |
| `npm run preview` | Preview a previously created production build locally. |
| `npm run lint` | Run Oxlint. |
| `npm test` | Run the Vitest utility and React interaction tests. |
| `npm run test:coverage` | Run Vitest and print a coverage table. |
| `npm run test:responsive` | Run Playwright browser checks. |

For responsive checks, first run `npx playwright install chromium` and install
any operating-system libraries Playwright requires. Google Calendar tests use
mocked responses and do not require Google credentials.

## Testing

```sh
cd interactive-calendar
npm test              # 64 unit and integration tests
npm run test:coverage # same, with a coverage report
npm run lint
npm run test:responsive
```

Tests live beside the code they cover:

- `src/App.test.jsx`: routing, calendar, and task flows (with a signed-in session).
- `src/Auth.test.jsx`: validation, hashing, JWT creation/verification and
  tampering, registration, login, logout, redirects, expiry, protected routes,
  XSS sanitizing, and CSRF rejection.
- `src/GoogleCalendar.test.jsx`: Google Calendar API responses (pagination,
  HTTP 401/403/404/429/5xx, network errors, malformed payloads, stale
  responses, script loading) using mocked `fetch`.
- `src/utils/*.test.js`: date and storage utilities.

At the time of writing, overall coverage is about 94% of statements, 93.5% of
branches, and 95% of lines. The least-covered files are
`GoogleCalendarEvents.jsx`, `CalendarGrid.jsx`, `CalendarPage.jsx`, and
`main.jsx`.

## Routes

| Route | Current behavior |
| --- | --- |
| `/login` | Public. Sign-in form. |
| `/register` | Public. Registration form. |
| `/` | Protected. Monthly calendar, local tasks, and optional Google Calendar events. |
| `/courses` | Protected. Courses placeholder. |
| `/assignments` | Protected. Assignments placeholder. |
| `/settings` | Protected. Settings placeholder. |
| Other paths | Public not-found page. |

Visiting a protected route while signed out redirects to `/login` and returns
you to the requested page after signing in.

## Authentication

> **Important:** the app has no backend. Accounts and tokens are created and
> verified entirely in the browser, which demonstrates the client-side flow but
> is **not secure against someone with access to the browser**. Replace
> `registerUser`/`loginUser` in `src/utils/auth.js` with real API calls before
> handling real user data.

- **State:** `AuthProvider` (`src/contexts/AuthProvider.jsx`) exposes
  `user`, `isAuthenticated`, `notice`, `register`, `login`, `logout`, and
  `clearNotice` through the `useAuth()` hook.
- **Registration/login:** forms in `src/components/AuthForm.jsx` validate the
  name, email format, password (8+ characters with a letter and a number), and
  password confirmation. Passwords are salted and hashed with PBKDF2
  (SHA-256, 100,000 iterations); only hashes are stored.
- **Tokens:** a successful login issues an HS256 JWT (`sub`, `email`, `name`,
  `iat`, `exp`) valid for one hour, signed with a random per-browser secret.
  The token is kept in `sessionStorage` (cleared when the tab closes). On load
  its expiry is checked synchronously and its signature verified
  asynchronously; invalid tokens sign the user out.
- **Logout/expiry:** logging out clears the token and rotates the CSRF token. A
  timer signs the user out automatically when the token expires and explains
  why.
- **Protected routes:** `ProtectedRoute` wraps all calendar pages.
- **Feedback:** field-level errors, a form-level error banner, and
  success/sign-out notices.

### Frontend security measures

- React escapes rendered text and the code uses no `dangerouslySetInnerHTML`,
  `innerHTML`, or `eval`. `sanitizeText` (`src/utils/security.js`) additionally
  strips control and bidirectional-override characters and limits length for
  task titles and names.
- Forms include a per-session CSRF token (hidden field) that is verified on
  submit. This guards the client-side forms only; a future API must validate it
  server-side too.
- `vercel.json` sets a Content-Security-Policy (own origin plus Google
  sign-in), `X-Content-Type-Options`, `X-Frame-Options`, and
  `Referrer-Policy` headers in production. They do not apply to `npm run dev`.

## Google Calendar API

The app requests events from the signed-in user's **primary** calendar using
the [Google Calendar events list API](https://developers.google.com/workspace/calendar/api/v3/reference/events/list)
and Google Identity Services. It requests the
`https://www.googleapis.com/auth/calendar.events.readonly` OAuth scope. This
permission allows reading events from all calendars the user can access, though
the app only requests the primary calendar.

Events are read-only and are not copied into local tasks; local tasks are not
sent to Google. The API request includes adjacent days to account for calendar
time zones, and the app displays only events overlapping the selected day.
Timed events use the browser's local time zone. The interface shows loading and
error states and allows retrying requests.

### Optional Google setup

1. Create a project in [Google Cloud Console](https://console.cloud.google.com/)
   and enable the Google Calendar API.
2. Configure the OAuth consent screen and the read-only scope above. Add test
   users if the app is in testing mode.
3. Create an OAuth client ID for a **Web application**. Add the exact app
   origin, such as `http://localhost:5173`, to its authorized JavaScript origins.
4. In `interactive-calendar/`, copy `.env.example` to `.env.local` and set
   `VITE_GOOGLE_CLIENT_ID` to your client ID. Restart Vite after changing it.
5. On the calendar page, select **Connect Google Calendar** and grant access.

Do not put an OAuth client secret in the client application. Access tokens are
kept in memory only; leaving the calendar page or reloading requires connecting
again. Disconnecting clears the current session but does not revoke the Google
grant. Access can be revoked in
[Google Account permissions](https://myaccount.google.com/permissions). Google
may require app verification before public release.

## Deployment

The live app is hosted on [Vercel](https://interactive-calendar-cyan.vercel.app/).
For a Vercel project connected to this GitHub repository:

1. Set the project root directory to `interactive-calendar` and select the Vite
   framework preset.
2. Use `npm run build` as the build command and `dist` as the output directory.
3. Connect the production branch in Vercel for automatic deployments. The
   included [`vercel.json`](./interactive-calendar/vercel.json) rewrites SPA
   routes to `index.html` so direct links work.
4. No environment variables are required for authentication. To enable Google
   Calendar, set `VITE_GOOGLE_CLIENT_ID` in the Vercel
   environment, add the production origin to the Google OAuth client's authorized
   JavaScript origins, and redeploy. Do not add a client secret to the
   client-side environment. `VITE_*` variables are embedded in the public
   bundle, so never store secrets in them.

### Docker

From the repository root, build and run the production image with Docker:

```sh
docker build -t interactive-calendar .
docker run --rm -p 8080:8080 interactive-calendar
```

Open `http://localhost:8080`. The image serves the built SPA with Nginx on
port 8080, including fallback for direct links and the production security
headers. Change the first port in `-p` if 8080 is already in use.

Google Calendar is optional. To enable it, supply the public OAuth client ID
when building the image:

```sh
docker build --build-arg VITE_GOOGLE_CLIENT_ID=YOUR_CLIENT_ID -t interactive-calendar .
```

Add the exact browser origin (for example `http://localhost:8080`) to the
OAuth client's authorized JavaScript origins. Vite embeds this value at build
time; setting it on `docker run` does not change an existing image. Never put
secrets in a `VITE_*` variable. Local `.env` files are excluded from the build
context. Browser Web Crypto requires a secure context: use localhost for
local testing or HTTPS when deploying to another host.

## Demo

Try the [live application](https://interactive-calendar-cyan.vercel.app/):
register an account, add a task to a day, and optionally connect Google
Calendar. Screenshots and a demo video have not been added yet.

## Known issues and future enhancements

- Authentication is client-side only (see the warning above). Planned: a real
  backend issuing `HttpOnly`, `Secure`, `SameSite` cookie sessions with
  server-side CSRF validation, refresh tokens, and password reset.
- Accounts and tasks are stored per browser and do not sync across devices;
  tasks are shared by all accounts in the same browser.
- Courses, Assignments, and Settings are placeholders.
- Playwright responsive tests need Chromium and its system libraries installed.
- Possible additions: recurring tasks, reminders, course-linked assignments,
  and more test coverage for the Google events and calendar components.

## Project structure

Within [`interactive-calendar/src/`](./interactive-calendar/src/):

- `components/`: reusable UI, calendar, task, and layout components.
- `pages/`: route-level pages.
- `contexts/` and `hooks/`: authentication and task state, and stateful behavior.
- `services/`: Google authorization and API requests.
- `utils/`: date, local-storage, authentication, and security utilities.
- `test/`: shared Vitest setup; component and utility tests live alongside
  application code.

Playwright responsive tests are in
[`interactive-calendar/tests/`](./interactive-calendar/tests/).
