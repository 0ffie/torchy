---
name: Request lifecycle race safety
description: Atomicity rules for request cancellation, expiration, offer creation, and acceptance.
---

Any operation that creates, accepts, rejects, or updates an offer/request must atomically verify that the request is still active and unexpired while holding the request row lock. Cancellation and acceptance must compete for the same active status transition, so only one can win.

**Why:** Mobile analysis, business offer submission, customer cancellation, and offer acceptance can arrive concurrently. A read-then-write check can revive cancelled requests or create jobs after cancellation.

**How to apply:** Put active-status, ownership, and expiration predicates in the write itself or lock the request row inside one transaction before changing related offers, jobs, payments, or notifications. Terminal states must never be changed by delayed updates.