---
name: API Routes Real DB
description: Architecture notes for the real DB-backed API routes (requests, offers, jobs, businesses)
---

## Routes added
- `POST /api/requests` — creates service request in DB (customer only)
- `GET /api/requests` — customer's own requests (with embedded offers)
- `PATCH /api/requests/:id` — updates category/summary/urgency from AI analysis
- `POST /api/requests/:id/offers` — business submits offer; auto-updates request status to `receiving_offers`
- `GET /api/requests/:id/offers` — poll for live offers (every 5s on mobile offers screen)
- `POST /api/offers/:id/accept` — accepts offer, rejects others, creates job record, returns `{ job, acceptedOfferId }`
- `GET /api/jobs` — jobs for current user (customer OR business role)
- `PATCH /api/jobs/:id/status` — business updates job status (with VALID_TRANSITIONS guard)
- `GET /api/businesses/me` — business profile
- `POST /api/businesses/me` — create business profile
- `PATCH /api/businesses/me` — update business profile
- `GET /api/businesses/me/requests` — open requests matching business categories (excludes ones already offered)

## Status mapping
DB service_requests.status: `open | receiving_offers | accepted | in_progress | completed | cancelled`
- API returns `open` → `receiving_offers` to mobile

DB jobs.status: `waiting | accepted | provider_on_the_way | arrived | in_progress | completed | cancelled`
- API maps to mobile: waiting/accepted → pending; provider_on_the_way → on_the_way
- Mobile PATCH sends: pending → waiting; on_the_way → provider_on_the_way; etc.

## ID handling
DB uses integer IDs. All API responses convert to `.toString()` for mobile string-ID compatibility.
`parseInt(req.params.id as string, 10)` — cast needed because Express 5 types `req.params` as `string | string[]`.

## Mobile data flow
1. Customer POSTs /requests → gets requestId
2. Background fetch to /api/ai/analyze → PATCHes /requests/:id with analysis
3. Offers screen polls /requests/:id/offers every 5s, calls updateRequestOffers
4. Customer POSTs /offers/:id/accept → gets jobId → navigates to tracking with jobId param
5. Tracking screen polls /jobs/:jobId every 5s for real status

## Business side
BusinessContext no longer imports from TorchyContext. It independently polls:
- GET /businesses/me/requests every 10s for matchingRequests
- GET /jobs every 10s for jobs
`getMatchingRequests(_)` ignores passed argument, returns matchingRequests from API state.

**Why:** Decoupling business feed from consumer requests eliminates race conditions and lets each role see only their own data.
