# Clustered Regional Learners Convergence – Cluster 4 (Mindanao Cluster) 

Official digital documentation archive, photo and video gallery, and regional resolutions repository for the **Clustered Regional Learners Convergence of Cluster 4 (Mindanao Cluster)**.

## Architecture

- **Frontend**: React 19, TypeScript, Tailwind CSS v4, Vite (`dist/`)
- **Backend API**: Cloudflare Pages Functions (`/functions/api/[[route]].ts` + `_router.ts`, `_auth.ts`, `_r2.ts`, `_types.ts`)
- **Database**: Cloudflare D1 bound natively as `DB` (`context.env.DB`), initialized from `/schema.sql`
- **Object Storage**: Cloudflare R2 via S3-compatible AWS SigV4 API (`R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, optional `R2_PUBLIC_URL`) for uploaded photographs (`photos/`)
- **Video & Resolution Links**: Video submissions embed directly from YouTube links, and Adopted / Deliberation resolutions link directly to Google Drive documents

---

## Local Development

1. **Install dependencies**

   ```bash
   npm install
   ```

2. **Configure environment variables (optional locally)**

   ```bash
   cp .env.example .env
   ```

3. **Run the development server**

   ```bash
   npm run dev
   ```

   The application runs on `http://localhost:3000`. Locally, `server.ts` executes `schema.sql` against `./data/convergence.db` via Node's built-in `node:sqlite` (emulating the Cloudflare D1 `DB` binding) and stores photographs locally under `./data/uploads/photos/` whenever `R2_*` variables are not set.

---

## Cloudflare Pages & D1 Deployment

1. **Create your D1 Database**
   - In the Cloudflare Dashboard, go to **Storage & Databases → D1 SQL Database** and create a database (for example, `cluster4-convergence-db`).
   - Open the **Console** tab of your D1 database, paste the entire contents of `/schema.sql`, and click **Execute** (or run `npx wrangler d1 execute cluster4-convergence-db --remote --file=schema.sql`).

2. **Create your R2 Bucket**
   - Go to **R2 Object Storage**, create a bucket (for example, `cluster4-convergence-media`), and create an **R2 API Token** with **Object Read & Write** permissions scoped to that bucket.
   - Uploaded photographs are saved under the `photos/` prefix.

3. **Deploy on Cloudflare Pages**
   - Connect your GitHub repository in **Workers & Pages → Create → Pages**.
   - **Build command**: `npm run build`
   - **Build output directory**: `dist`
   - Under **Settings → Bindings**, add a **D1 database binding** with variable name **`DB`** pointing to your D1 database.
   - Under **Settings → Variables and Secrets**, configure:
     - `R2_ACCOUNT_ID`
     - `R2_ACCESS_KEY_ID`
     - `R2_SECRET_ACCESS_KEY`
     - `R2_BUCKET_NAME`
     - `R2_PUBLIC_URL` *(optional)*
     - `ADMIN_PASSWORD` *(optional; overrides the D1-stored Secretariat password)*
     - `SESSION_SECRET` *(recommended random string for persistent HMAC session signing across edge isolates)*

---

## Secretariat Access & Security

- **Discreet Access**: The Secretariat Console is omitted from the main public navigation bar and accessible via the subtle **Secretariat** link in the footer (or `/secretariat`).
- **Authentication**: Passwords use salted PBKDF2-SHA256 verification via Web Crypto (`crypto.subtle`) or constant-time `ADMIN_PASSWORD` verification, issuing signed HMAC-SHA256 Bearer tokens held strictly in memory.
