# Certificate Generator

The Next.js app handles registration, sign-in, billing and the dashboard. The FastAPI service renders certificates.

## Local sign-in

1. Install Node.js 22.12 or later and run `npm ci`.
2. Start a development PostgreSQL database. To use the bundled Prisma development server, run `npx prisma dev --name certi-generator --detach`. To restart an existing instance, run `npx prisma dev start certi-generator`. Use `npx prisma dev ls` to see its PostgreSQL URL.
3. Create an ignored `.env.development.local` with the values below. Use the local PostgreSQL URL for both database entries. Generate a session secret with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`.

```dotenv
DATABASE_URL=<local PostgreSQL URL>
DIRECT_URL=<local PostgreSQL URL>
AUTH_SECRET=<generated secret>
NEXTAUTH_URL=
```

4. For a new, empty development database, run `npx prisma db push` to create its tables. Run `npm run dev` and open [the registration page](http://localhost:3000/register). Accounts belong to the database where you registered them.

The blank legacy URL lets Auth.js use the local request origin when a deployment URL exists in the base environment. If you set `AUTH_URL`, set it to the origin you actually open. To enable Google sign-in, supply `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` and register `http://localhost:3000/api/auth/callback/google` as an authorized redirect URI for that Google OAuth client.

## Batch assistant

Run Ollama on the Next.js server and install the local model with `ollama pull llama3.2`. The app connects to `http://127.0.0.1:11434` by default. Set `OLLAMA_BASE_URL` or `OLLAMA_MODEL` in the Next.js environment to use a different server or local model with structured output support. For Compose, make Ollama reachable from the frontend container through the configured host address.

In the dashboard, upload a spreadsheet, describe the batch, and choose **Prepare draft**. The model selects columns to inspect, receives their blank-cell counts, and proposes mappings and additional checks. Only the instruction, column metadata and mappings reach Ollama. Actual row values stay in the browser during assistant review. Revise the draft in plain language, inspect the preview and flagged spreadsheet rows, then choose **Apply to designer**. Upload a template and choose **Generate** to create PDFs using your allowance.

## Certificate generation

Install `backend/requirements.txt` and run `python run.py` from `backend`. Set the same `BACKEND_API_KEY` in the backend process and the Next.js environment. Set `FASTAPI_URL=http://localhost:8000/api` in the Next.js development environment to use the local generator.

## Production deployment

Use a Linux Docker host behind an HTTPS reverse proxy. The default listener is loopback port 80. Set `APP_PORT` or `APP_BIND_ADDRESS` for your proxy topology. Preserve the public host and scheme and allow at least 240 seconds for an assistant request. PostgreSQL, the generator and the bundled model use the private Compose network.

### New installation with bundled AI and PostgreSQL

1. Copy `.env.example` to `.env` on the server. Set `AUTH_URL` to the public HTTPS origin. Set `AUTH_SECRET`, `BACKEND_API_KEY` and `POSTGRES_PASSWORD` to three different random hex strings. Generate each with `openssl rand -hex 32`.
2. Run `docker compose -f docker-compose.yml -f compose.stack.yml up -d --build --wait frontend`. Compose starts PostgreSQL and Ollama, applies the schema migration and downloads `llama3.2` before starting the web app. Provision memory for inference and disk space for the images, model and database. The first pull takes longer than a restart.
3. Open `/register` and create your account. Download the [sample workbook](public/demo/demo-recipients.xlsx) and [certificate template](public/demo/certificate-of-completion.png). Sign in, upload both and select **Prepare draft**. Review the preview before choosing **Generate**.

The stack uses a new database in its own named volume. It does not import existing accounts. Persist and back up the PostgreSQL volume or use managed database backups. Keep the model volume between restarts. Run the same Compose command after updating the checkout.

### Existing PostgreSQL and Ollama services

Use just `docker-compose.yml`. Set `DATABASE_URL` to your runtime connection, `DIRECT_URL` to your schema administration connection, and `OLLAMA_BASE_URL` to an endpoint reachable from the web container. For a protected Ollama gateway, supply `OLLAMA_API_KEY` server-side and use HTTPS. Pull the configured `OLLAMA_MODEL` on that server. It must support structured responses through `/api/chat`. `docker compose up -d --build --wait frontend` applies pending migrations and starts the application.

An existing database previously created with `prisma db push` needs a baseline **once**. Back it up, run `NODE_ENV=production npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code` using the deployment's production environment and confirm the diff is empty. Only for a matching schema, run `NODE_ENV=production npx prisma migrate resolve --applied 20261212000000_initial` before the first deploy. Reconcile a nonempty diff before marking the baseline. [Prisma baselining guide](https://www.prisma.io/docs/orm/prisma-migrate/workflows/baselining)

For a separately hosted Next.js frontend, configure the same production secrets, `FASTAPI_URL` and reachable model endpoint, then run `NODE_ENV=production npx prisma migrate deploy` as a release step. The frontend host's own loopback address cannot reach services on your laptop. Give the assistant route a request timeout of at least 240 seconds on that platform.

Google and Razorpay are optional for registration, AI planning and PDF generation. For Google, register `/api/auth/callback/google` under the public origin in the OAuth client. Set Razorpay's public key and plan IDs before the frontend build, and supply its API and webhook secrets at runtime.

## Verification

- `node --experimental-strip-types --test tests/batch-plan.test.mjs` checks mappings and row review.
- `python -B backend/tests/test_generator.py` checks PDF generation and duplicate recipient names.
- `npm run lint` and `npm run build` check the active Next.js app.

GitHub Actions builds the production containers and exercises a real model on an ephemeral database. To repeat the integration check locally, start a disposable full stack on port 3185 with `AUTH_URL=http://localhost:3185` and `APP_PORT=3185`. Run `node tests/production-smoke.mjs`. Each run registers a test account and charges six certificates to it.
