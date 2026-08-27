---
name: Signup state isolation
description: Why terms, account mode, and session recovery must stay scoped to the authenticated user.
---

Terms acceptance is server-authoritative, user-bound, and version-bound. Never use a device-global local flag as the gate.

**Why:** A shared device flag lets a newly registered account inherit another account's legal acceptance, while best-effort server writes can grant access without a durable audit record.

**How to apply:** Load authenticated terms status before gated routing. Advance only after the server confirms acceptance, and keep failures visible and retryable.

Account mode is stored per user. A new business-role account defaults to business mode and, after onboarding and terms, goes to business setup when no business profile exists.

**Why:** Device-global mode can send a new business account into customer tabs or make it inherit another user's last mode.

**How to apply:** Reset/reload mode whenever the authenticated user changes and include the user ID in any persisted preference key.

A successful signup response remains a valid in-memory session even if secure storage is temporarily unavailable.

**Why:** Reporting account creation as failed after the server committed it leads users to retry, receive a duplicate-email error, and believe they are locked out.

**How to apply:** Clean partial local credentials, retry persistence, retain the returned session in memory, and direct future recovery through sign-in rather than registration.