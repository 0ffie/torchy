---
name: Feather icon name gotchas
description: Common wrong icon names for the @expo/vector-icons Feather set
---

## Wrong → Correct
- `droplets` → `droplet` (no plural)
- Always verify icon names at https://feathericons.com before using

**Why:** Feather silently renders nothing (no error in prod) when the icon name is wrong, making it easy to miss.
