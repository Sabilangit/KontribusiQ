# KontribusiQ

KontribusiQ uses an Express backend, Cloud Firestore for application data and sessions, and Cloudinary for progress screenshots. Login remains managed by the app; passwords continue to be hashed with bcrypt. Use Node.js 22 or newer.

## Configure Firebase

1. Create a Firebase project and enable Cloud Firestore.
2. Copy `.env.example` to `.env` for local development.
3. Set `FIREBASE_PROJECT_ID` to your Firebase project ID.
4. For local development, create a service account with Firestore access and set `GOOGLE_APPLICATION_CREDENTIALS` to its JSON file path. Do not commit the key or paste it into source files.
5. Set a long, random `SESSION_SECRET`.

## Configure Cloudinary

Create a Cloudinary account and set `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET` in the server environment. Keep the API secret private and never expose these values to browser code. Screenshots are uploaded as `authenticated` images. The backend checks login and project access, then streams screenshot bytes from Cloudinary; it never sends Cloudinary media URLs to clients.

The `_sessions` collection stores login sessions and the `_rate_limits` collection stores rate-limit windows. For automatic cleanup, enable Firestore time-to-live (TTL) on the `expiresAt` field of both `_sessions` and `_rate_limits`; expired sessions and rate-limit windows are also rejected when accessed.

On Google Cloud Run, use Application Default Credentials by assigning the runtime service account Firestore access. Set `FIREBASE_PROJECT_ID`, the Cloudinary variables, `SESSION_SECRET`, `APP_BASE_URL` (the public `https://...` origin used for password-reset and email-verification links), and `APP_TIMEZONE` (for example `Asia/Jakarta`) as service environment variables. Do not use the development fallback session secret in production.

The Firestore rules in this repository deny direct client access. The Express backend uses Firebase Admin credentials, so it must continue to enforce authentication and authorization on every API route.

## Project structure

```
server.js   Express entry point; serves the API and frontend/dist
routes/     API routes        lib/      shared backend modules
frontend/   Vite + Svelte app (see frontend/README.md)
tests/      node:test suite   scripts/  helper and static-check scripts
```

The backend intentionally stays in the root manifest rather than becoming its
own npm workspace: it is a single deploy unit (`server.js` serves the API and
`frontend/dist`, and PM2, the Dockerfile, and the deploy workflow all start
from the repo root), so a separate `backend/package.json` would only add a
second install step. Only `frontend/` is a workspace, because it has its own
build toolchain (Vite + Svelte).

## Run locally

```powershell
npm install
npm run build   # builds frontend/dist, which the Express server serves
npm start       # node server.js
```

For frontend development with hot reload, run `npm start` (API on port 3000) and `npm run dev:frontend` (Vite on port 5173, proxies `/api` to the API).

The app listens on the port in `PORT` (3000 by default). It requires Firebase credentials; the local SQLite file is no longer used by the running app.

## Migrate existing SQLite data

Stop the old app and back up `data/kontribusiq.db` and `data/uploads/` first. With Firebase credentials and both Firebase and Cloudinary environment variables configured, run:

```powershell
npm run migrate:firebase
```

The importer preserves numeric IDs, hashed passwords, and relationships. Existing screenshots are uploaded to Cloudinary as authenticated images, and their Cloudinary public IDs and image formats are saved in the corresponding Firestore progress documents. The importer refuses to write when a target Firestore collection already contains documents. `--replace` allows documents with matching IDs to be overwritten; it does not delete extra Firestore documents.

The SQLite database is read-only during migration and is not deleted. Keep a separate backup before switching users to the deployed app.

## Backfill task progress summaries (Firestore)

New tasks and progress submissions store `persen`, `aktivitas_terakhir`, and `completed_at` directly on each `tasks` document so dashboards, task lists, reminders, and contribution scores avoid scanning `progress_logs`. Existing tasks without those fields fall back automatically (read-only), and you can backfill them once to eliminate fallback reads:

```powershell
npm run backfill:tasks -- --dry-run
npm run backfill:tasks
```

## Deployment

Production runs on a VM: pushing the migration branch triggers `.github/workflows/deploy.yml`, which tests, builds the frontend, rsyncs a release to the VM, and restarts the app under PM2 behind nginx. The daily-reminder job runs in-process (06:00 `APP_TIMEZONE`). Alternatively deploy the included `Dockerfile` as a persistent Node.js web service (for example, Cloud Run) with the environment variables above; on Cloud Run, grant its runtime service account `roles/datastore.user`. Netlify's `netlify.toml` publishes only the static `frontend/dist` directory; it does not run this Express API.

Deploy Firestore rules and indexes/TTL policies with the Firebase CLI:

```powershell
firebase deploy --only firestore:rules,firestore:indexes
```

Never deploy a service-account JSON key as part of the public website or commit it to source control.
