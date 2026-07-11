---
name: TorchyContext sendRequest + acceptOffer
description: API contract for TorchyContext's main mutation functions (sendRequest, acceptOffer)
---

## sendRequest(userMessage: string): Promise<string>
Returns the real DB requestId (as string). Flow:
1. POST /api/requests → gets `created.id`
2. Sets `activeRequestId = created.id`
3. Fire-and-forget: POST /api/ai/analyze → PATCH /api/requests/:id (stores analysis)
4. Returns `created.id`

Callers (analysis.tsx) navigate to `/analysis?requestId=xxx` after calling it.

## acceptOffer(requestId, offerId): Promise<{jobId: string} | null>
Calls `POST /api/offers/:offerId/accept` which returns `{ job: { id }, acceptedOfferId }`.
Returns `{ jobId: job.id }` (string) for callers to navigate to tracking.

Callers (offer-details.tsx) navigate to `/tracking` with params `{ requestId, offerId, jobId }`.

## updateRequestOffers(requestId, offers)
Called by the offers screen polling loop every 5s. Updates the embedded `offers` array in the matching `ServiceRequest`.

## refreshRequests()
Reloads all requests from GET /api/requests. Used after auth state changes.

**Why:** acceptOffer returning jobId eliminates the need for a second API call to find the job on the tracking screen.

## Storage keys
- Messages: `torchy_messages_v2`
- Conversations: `torchy_conversations_guest`
- Requests: loaded from API on mount (not AsyncStorage)
