# 7. Frontend structure

> **Changed on 26 December 2026.** The product is now City in a Box. Members pack and photograph a box before matching, wishlists are optional, and arrived boxes can be guessed at in public. Read "Santa" as sender and "gift" as box. [The status page](../DEVELOPMENT_STATUS.md) lists what changed.

```
web/
  app/
    (public)/   page.tsx  explore/  exchanges/[slug]/  people/[username]/  privacy/  terms/
    (auth)/     login/  register/  verify-email/  forgot-password/  reset-password/
    (app)/      home/  profile/  addresses/  account/  exchanges/new/  exchanges/[slug]/assignment/
                send/[assignmentId]/  shipments/[id]/  wishlist/
    (admin)/    admin/…
  components/
    ui/         shadcn/ui, restyled with our tokens
    brand/      Parcel  LabelLine  HiddenName  Stamp  Avatar  Cover
    money/      PriceBreakdown  PriceSourceTag
    exchange/   ExchangeView  Explorer  ExchangeCard  BudgetVote  JoinPanel  CreatorTools  CreateExchange  EditExchange
    gift/       WishlistEditor (wishlist/)  AssignmentView (exchange/)
    shipping/   ParcelForm  QuoteOptions  QuoteApproval  OverLimit  TrackingTimeline
  lib/          api client (generated types), auth, dates (Asia/Kolkata), money
  config/       brand.ts
  proxy.ts      sends /api/* to FastAPI, with the visitor's address and a shared secret
```

Folders for later milestones are listed so new work has an agreed home.

- **Rendering.** Public pages render on the server and are cached, so they stay fast while the free API is asleep. Signed-in pages fetch in the browser with TanStack Query, because the access token lives only in memory.
- **Leaving an account reloads the page.** Next.js keeps recent pages alive in memory, so logging out or deleting an account always does a full page load. Other open tabs follow.
- **An unreachable API never logs anyone out.** Only a refusal from the API itself ends a session.
- **Slow start.** If the API takes more than two seconds, show skeletons and "Waking things up. This can take a minute".
- **One way to show money.** `PriceBreakdown` requires a `priceKind`, so an unlabelled price does not compile.
- **`HiddenName`** renders a hidden sender from no data. The API never sends the name, so there is nothing to find in the page source.
- **Live votes** refresh every 10 seconds while the page is visible. WebSockets would keep the free server awake for little benefit.
- **Dates** are always India time, whatever the browser says. Every deadline falls at 8:00 pm.
- **Invitations** sit after `#` in the link, so they never reach a server log. The browser remembers them through sign-up.
- **The landing page** shows real exchanges from a cache refreshed in the background, or labelled samples when there are none.
- **Forms** use React Hook Form and Zod; the server remains the authority.
- **Every screen** has loading, empty, error and success states, keyboard access, visible focus, and works at 360 px.
- **Tests:** Vitest for components, Playwright for each milestone's journey, axe checks on key pages.
