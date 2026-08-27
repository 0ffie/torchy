---
name: Retry-safe refresh rotation
description: Invariants for preserving sessions through uncertain refresh responses without weakening logout.
---

Refresh-token rotation must be idempotent for a short, bounded retry window: if a successful rotation response is lost, retrying the presented parent must recover the same replacement rather than force a logout.

**Why:** A delete-then-insert rotation can commit successfully while its response is lost. Treating the next use of the parent as theft or expiry logs out a legitimate user during an ordinary network failure. Conversely, logout must revoke both the presented token and any retry-safe child created concurrently.

**How to apply:** Preserve the bounded lost-response retry property whenever refresh storage changes. Test parent retry, ancestor invalidation after advancement, and refresh-commit followed by logout with the consumed parent.