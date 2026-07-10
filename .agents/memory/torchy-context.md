---
name: TorchyContext sendRequest return value
description: sendRequest was changed to return the requestId string for navigation
---

## Change
`sendRequest(userMessage: string): Promise<string>` — returns the generated requestId immediately (before API call completes). Callers must navigate to `/analysis?requestId=xxx` right after.

**Why:** Screens need the requestId to pass as a URL param to the analysis screen. Previously returned void, which required using `activeRequestId` from context which had timing issues.

**How to apply:** Always `const rid = await sendRequest(text); router.push({ pathname: "/analysis", params: { requestId: rid } })`.

The request is optimistically created in state before the API call completes. The API call updates serviceType/urgency/summary/offers after completion.

## Storage keys
- Requests: `torchy_requests_v2` (bumped from v1 due to schema change: added `in_progress`, `scheduled` statuses)
- Messages: `torchy_messages_v2`
