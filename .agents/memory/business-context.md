---
name: Business context architecture
description: How BusinessContext is structured and why it must be inside TorchyProvider.
---

## Rule
`BusinessProvider` must be nested INSIDE `TorchyProvider` because it calls `useTorchy()` internally to inject real offers into the consumer's request feed via `addOfferToRequest`.

**Why:** Business offer sent → needs to appear in consumer's Offers tab immediately. The only shared state is TorchyContext's `requests` array. BusinessProvider reads `requests` to detect accepted offers and create jobs automatically.

**How to apply:**
In `_layout.tsx`, the provider order is:
```
<ProfileProvider>
  <TorchyProvider>
    <BusinessProvider>    ← must be here, inside TorchyProvider
      ...
    </BusinessProvider>
  </TorchyProvider>
</ProfileProvider>
```

## Data isolation
Each device gets a stable `business_owner_id_v1` UUID in AsyncStorage. All keys are prefixed: `biz_profile_{ownerId}`, `biz_jobs_{ownerId}`, etc. No data ever leaks between "owner identities."

## Job creation flow
BusinessContext watches TorchyContext `requests` via `useEffect`. When `req.acceptedOfferId` matches a sent offer and no job exists yet, it auto-creates a `BusinessJob` and fires an "offer_accepted" notification.
