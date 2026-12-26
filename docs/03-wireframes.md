# 3. Wireframes and visual direction

> **Changed on 26 December 2026.** The product is now City in a Box. Members pack and photograph a box before matching, wishlists are optional, and arrived boxes can be guessed at in public. Read "Santa" as sender and "gift" as box. [The status page](../DEVELOPMENT_STATUS.md) lists what changed.

Open [wireframes/index.html](wireframes/index.html) in a browser. It covers the landing page (first half), voting, wishlist, assignment, postage options, over-limit handling, recipient tracking and the admin overview. The page is responsive.

## Direction

The idea is **the parcel label**. The *From* line is always blacked out, on the hero, on the assignment, everywhere, until a Santa chooses to reveal themselves. That is the brand, the secrecy promise and the logo idea in one device. Price breakdowns borrow the same plain label style, so money always looks like a document, not a promotion.

| Token | Value | Use |
|---|---|---|
| Cream | `#FBF5E9` | Page |
| Paper | `#FFFDF8` | Labels, cards |
| Kraft | `#DDBF92` | Parcels, illustration |
| Forest | `#1C4B36` | Primary action, progress |
| Christmas red | `#A93636` | Stamps, problems |
| Gold | `#C8932F` | Focus ring, accents (never small text) |
| Ink | `#22332A` | Text |

**Type:** Anek Latin (open licence, from the Indian foundry Ek Type), one variable family using width for hierarchy: wide for headings, normal for text. Its sister families cover Devanagari, Tamil, Bangla and more, so translation will not change the brand.

**Motion:** one big moment, opening the parcel to reveal your recipient. Otherwise movement only answers an action. Reduced-motion settings are respected.

**Brand config:** name, tagline, support address and colours live in one file (`web/config/brand.ts`) and one API setting.

## Screens not drawn

```
EXPLORE (desktop)                                 CREATE (one question group per step)
┌──────────────────────────────────────────────┐  ┌──────────────────────────────┐
│ Find an exchange    [ Search            ]    │  │ Dates                3 of 5  │
│ Theme ▾  Budget ▾  Location ▾  Closing ▾     │  │ Joining closes   [10 Jan ]   │
├──────────────────────────────────────────────┤  │ Voting closes    [12 Jan ]   │
│ ┌ closing soonest, large ┐ ┌ card ┐ ┌ card ┐ │  │ Matching         [14 Jan ]   │
│ └────────────────────────┘ └──────┘ └──────┘ │  │ Send by          [24 Jan ]   │
│ ┌ card ┐ ┌ card ┐ ┌ card ┐ ┌ card ┐          │  │ Arrives by       [ 2 Feb ]   │
└──────────────────────────────────────────────┘  │ People get 2 days to leave   │
Empty: "Nothing matches. Clear filters,           │ after the budget is decided. │
        or start your own exchange."              │ [ Back ]        [ Continue ] │
                                                  └──────────────────────────────┘
LANDING, REMAINDER                                PROFILE
 Starting later   (upcoming exchanges)             Avatar  Display name  @username
 Typical budgets  (₹300 / ₹500 / ₹750 / ₹1,000)    City, state        ← others see this
 Staying safe     (addresses, 18+, reporting)      ──────────────────────────────────
 What people say  (marked "Sample content")        PIN, email, address  ← only you
 Questions        (FAQ accordion)                  Interests, likes, dislikes
 Footer
```
