---
name: Business API routes
description: DB-backed business/requests/offers/jobs REST routes on the API server
---

## Routes registered
All in `artifacts/api-server/src/routes/index.ts`:
- `artifacts/api-server/src/routes/businesses.ts` — POST /businesses, GET /businesses/mine, PATCH /businesses/mine
- `artifacts/api-server/src/routes/requests.ts` — POST /requests, GET /requests/mine (customer), GET /requests/available (business, filtered by category)
- `artifacts/api-server/src/routes/offers.ts` — POST /offers, GET /offers/mine (business), GET /offers/request/:id, POST /offers/:id/accept (creates job)
- `artifacts/api-server/src/routes/jobs.ts` — GET /jobs/mine (business), GET /jobs/customer, PATCH /jobs/:id/status

## Auth
All routes require `requireAuth` middleware (`artifacts/api-server/src/middleware/requireAuth.ts`). Auth user id comes from `req.user.id`.

## DB schema
Integer IDs from Drizzle schema. Status transitions for jobs: `waiting → accepted → provider_on_the_way → arrived → in_progress → completed/cancelled`.

## Zod import
MUST use `import { z } from "zod"` — never `import { z } from "zod/v4"`. The `/v4` path breaks esbuild bundling.

## BusinessContext integration
On mobile, BusinessContext:
- Bootstrap: tries `GET /api/businesses/mine`, falls back to AsyncStorage
- `createBusiness()`: POSTs to `/api/businesses`, uses returned DB integer id
- `updateJobStatus()`: PATCHes `/api/jobs/:id/status` when jobId is numeric (DB-backed), skips for locally-simulated string IDs
- Keeps the AI simulation flow (AsyncStorage-only) intact for the consumer-facing demo path

**Why:** Hybrid approach lets the existing simulated offer flow continue working while real business accounts are persisted to DB.
