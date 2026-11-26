# Clustered Regional Learners Convergence – Cluster 4 (Mindanao Cluster)

Official digital documentation archive, photo and video gallery, and regional resolutions repository for the **Clustered Regional Learners Convergence of Cluster 4 (Mindanao Cluster)**.

## Architecture

- **Frontend**: React 19, TypeScript, Tailwind CSS v4, Vite
- **Backend**: Node.js + Express (`server.ts`)
- **Database**: SQLite (`better-sqlite3`) with SQL migrations in `db/migrations/001_initial.sql` (lightweight relational metadata store outside Cloudflare)
- **Object Storage**: Cloudflare R2 via S3-compatible API (`@aws-sdk/client-s3`) for uploaded photographs (`photos/`), with automatic local persistent volume fallback (`data/uploads/photos/`) when R2 credentials are not yet configured.
- **Video & Resolution Links**: Video submissions embed directly from YouTube links, and Adopted / Deliberation resolutions link directly to Google Drive documents.

> **Cloudflare Constraint Compliance**: Cloudflare R2 is used exclusively for photograph storage (`photos/`). No Cloudflare D1, Workers, Pages, or Durable Objects are used.

### R2 Object Key Prefixes

Uploaded photograph assets are automatically stored under:

- `photos/` — Published & draft photographs (captions and metadata stored in SQLite)

---

## Local Development

1. **Install dependencies**

   ```bash
   npm install
   ```

2. **Configure environment variables**

   Copy `.env.example` to `.env` and fill in your values (all R2 variables are optional for local testing; when omitted, files are persisted safely under `./data/uploads/`):

   ```bash
   cp .env.example .env
   ```

3. **Run the development server**

   ```bash
   npm run dev
   ```

   The application runs on `http://localhost:3000`. Database migrations in `db/migrations/001_initial.sql` execute automatically on startup and seed the default convergence categories.

---

## Cloudflare R2 Setup

1. Log in to your Cloudflare Dashboard and open **R2 Object Storage**.
2. Create a bucket (for example, `cluster4-convergence-media`).
3. Under **R2 → Manage R2 API Tokens**, create an API token with **Object Read & Write** permissions scoped to your bucket.
4. Copy the generated credentials into your deployment environment variables:
   - `R2_ACCOUNT_ID`: Your Cloudflare Account ID
   - `R2_ACCESS_KEY_ID`: R2 API Token Access Key ID
   - `R2_SECRET_ACCESS_KEY`: R2 API Token Secret Access Key
   - `R2_BUCKET_NAME`: Your R2 bucket name
   - `R2_PUBLIC_URL` *(optional)*: Custom public domain if you connect a custom domain to your R2 bucket; if omitted, the server securely streams R2 objects through `/api/storage/file` with HTTP Byte-Range support for video seeking and PDF previews.
5. *(Recommended if using `R2_PUBLIC_URL`)* Configure a CORS policy on the R2 bucket allowing `GET` and `HEAD` from your production domain.

---

## Secretariat Access & Security

- **Discreet Access**: The Secretariat Console is intentionally omitted from the main public navigation bar. Access it via the subtle **Secretariat** link in the bottom corner of the footer (or directly at `/secretariat`).
- **Authentication**: Passwords are verified on the server using salted `scrypt` hashing (`crypto.timingSafeEqual`) and signed HMAC-SHA256 Bearer tokens held strictly in memory.
- **Changing the Password**: Sign in with the initial Secretariat credential, open **Security** in the Secretariat sidebar, and set a new password (minimum 10 characters). Updating the password immediately invalidates prior sessions.
- **Environment Override**: In production, you may optionally set `ADMIN_PASSCODE` in your host's Secrets/Environment panel to enforce an environment-managed passcode.

---

## GitHub-Compatible Production Deployment

This repository deploys directly to any Node.js hosting platform connected to GitHub (such as Render, Railway, Fly.io, or Google Cloud Run):

1. Push this repository to GitHub (`.env` and `data/` are excluded via `.gitignore`).
2. Configure the build and start commands on your host:
   - **Build Command**: `npm install && npm run build`
   - **Start Command**: `npm start`
3. Attach a persistent volume for SQLite (`DATABASE_PATH=/var/data/convergence.db`) and configure your `R2_*` environment variables in your host's Secrets manager.
