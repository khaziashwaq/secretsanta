# 7. Frontend structure

```
web/
  app/
    (public)/   page.tsx  explore/  exchanges/[slug]/  how-it-works/  shipping-costs/  safety/  privacy/  terms/
    (auth)/     login/  register/  verify-email/  forgot-password/  reset-password/
    (app)/      home/  exchanges/new/  exchanges/[slug]/assignment/  send/[assignmentId]/
                shipments/[id]/  wishlist/  profile/  settings/  notifications/
    (admin)/    admin/…
  components/
    ui/         shadcn/ui, restyled with our tokens
    brand/      Parcel  ParcelLabel  HiddenName  Stamp  covers/
    money/      Money  PriceBreakdown  PriceSourceTag
    exchange/   ExchangeCard  ExchangeFilters  LifecycleTimeline  BudgetVote  CostEstimate  CreateWizard
    gift/       WishlistEditor  WishlistView  AssignmentReveal
    shipping/   ParcelForm  QuoteOptions  QuoteApproval  OverLimit  TrackingTimeline
  lib/          api client (generated types), auth, dates (Asia/Kolkata), money
  config/       brand.ts
```

- **Rendering.** Public pages render on the server and are cached, so they stay fast while the free API is asleep. Signed-in pages fetch in the browser with TanStack Query, because the access token lives only in memory.
- **Slow start.** If the API takes more than two seconds, show skeletons and "Waking things up, this can take a minute".
- **One way to show money.** `PriceBreakdown` requires a `priceKind`, so an unlabelled price does not compile.
- **`HiddenName`** renders a hidden sender from no data. The API never sends the name, so there is nothing to find in the page source.
- **Live votes** refresh every 10 seconds while the page is visible. WebSockets would keep the free server awake for little benefit.
- **Forms** use React Hook Form and Zod; the server remains the authority.
- **Every screen** has loading, empty, error and success states, keyboard access, visible focus, and works at 360 px.
- **Tests:** Vitest for components, Playwright for each milestone's journey, axe checks on key pages.
