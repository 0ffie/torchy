---
name: Torchy navigation architecture
description: Tab structure, stack routes, and screen files for Torchy mobile app
---

## Tab Structure (5 tabs)
- `index` → Home (greeting, AI request card, services, recent jobs)
- `jobs` → Jobs (segmented: Active/Scheduled/Completed/Cancelled)
- `new-request` → New Request (floating center orange button in tab bar)
- `messages` → Messages (provider chat list)
- `profile` → Profile (stats, settings, switch to business preview)

Hidden tabs (no href): `offers`, `requests` (legacy — redirect to new routes)

Custom tab bar: `components/navigation/CustomTabBar.tsx` — renders center as raised 56px orange circle. Imports NO external type from @react-navigation/bottom-tabs to avoid missing type declarations.

## Stack Routes (not in tabs)
- `/onboarding` — 3-slide onboarding (checked via AsyncStorage `torchy_onboarded_v1`)
- `/analysis` — AI analysis animation (~4s), then navigates to /offers
- `/offers` — Offer list (filter chips, map placeholder, OfferCard list)
- `/offer-details` — Single offer detail with confirm modal
- `/tracking` — Live tracking map + chat + status timeline
- `/review` — Star ratings per category + success screen
- `/business/dashboard` — Dark mode business dashboard (accessed from Profile)

## Navigation Flow
Home/NewRequest → sendRequest() → /analysis?requestId=xxx → /offers?requestId=xxx → /offer-details?offerId=xxx&requestId=xxx → /tracking → /review → /(tabs)

**Why:** Stack routes give full-screen transitions without disrupting the tab bar. Floating center button in custom tabBar is cleaner than a modal trigger.
