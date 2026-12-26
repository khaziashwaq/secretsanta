# 1. Product requirements

> **Changed on 26 December 2026.** The product is now City in a Box. Members pack and photograph a box before matching, wishlists are optional, and arrived boxes can be guessed at in public. Read "Santa" as sender and "gift" as box. [The status page](../DEVELOPMENT_STATUS.md) lists what changed.

## What we are building and why

Secretly lets strangers across India join a public gift exchange, agree a budget by vote, and each send one gift to a randomly assigned person. The platform exists to remove the two things that stop strangers doing this today: **nobody trusts the other person to send something**, and **nobody knows what postage will cost until it is too late**.

**Success:** a participant can say, before joining, what it will probably cost; pays exactly what they approved; and receives a gift. The headline measure is the *completion rate*: gifts confirmed received ÷ people matched. Supporting measures: share of exchanges reaching their minimum, share dispatched by the deadline, and backup Santa rate.

**It has failed, even if it works technically, if** a Santa's identity leaks before delivery, anyone pays more than they approved, a simulated price is mistaken for a real one, or a home address reaches someone who did not need it.

## Scope

| In the MVP | Later | Not planned |
|---|---|---|
| Public and private exchanges, budget voting, wishlists, matching, shipping quotes, booking, tracking, disputes, backup Santas, admin tools | Digital gifts, Google sign-in switched on, SMS, Hindi and other languages, image uploads, native apps | Gift marketplace, holding gift money, refundable deposits, cash on delivery, international shipping |

## Rules that govern behaviour

**Eligibility.** 18+ only, confirmed at sign-up. This avoids the parental-consent duties India's data protection rules place on under-18 accounts. A verified email is required to join, create or vote; a wishlist with at least three ideas and a delivery address are required before matching.

**Exchange lifecycle.**

| Status | What is happening | Moves on when |
|---|---|---|
| `open` | People join and vote | Joining deadline. Below the minimum: `cancelled` |
| `voting` | Membership closed, voting continues | Voting deadline |
| `review` | Budget decided. Anyone may leave without penalty, for at least 24 hours | Matching time. Below the minimum: `cancelled`. If blocks make a full match impossible, retried for 24 hours, then `cancelled` |
| `matched` | Gifts are bought, sent and tracked | Every assignment is received, or closed by an admin |
| `completed` / `cancelled` | Final | |

Members missing a wishlist or address are reminded during `review` and removed at matching. The creator participates like anyone else, never sees who is matched to whom, and cannot edit budget options once voting has started or change deadlines once someone else has joined.

**Voting rule.**
1. Each active member has one vote, changeable until the voting deadline. The database clock decides what is late.
2. The option with the most votes wins (plurality).
3. **On a tie, the lower amount wins**, because it excludes the fewest people. No votes at all counts as a tie.
4. A member who leaves takes their vote with them while voting is open. After the deadline the result is fixed.

**Spending ceiling.** Members may set a private maximum total (gift + postage + fees). It is never shown to others or used in the vote. We warn when an option or the winning budget exceeds it, and block booking above it until the member raises it or chooses another option.

**Leaving.**
- *Before matching:* free.
- *After matching, before anything is sent on either side:* the withdrawing person's Santa is reassigned to the withdrawing person's recipient. Others are untouched unless a block rules that pair out, when as few as possible move. Blocking someone you are matched with does the same. With one person left, the exchange is cancelled.
- *After something is sent:* the recipient goes to a backup Santa, and the gift already travelling to the person who left is still delivered.
- *Because postage exceeds the ceiling:* as above, with no mark on their record. Other post-matching withdrawals are recorded and visible to admins.

**Backup Santas.** Members can opt in as volunteers. If a gift is not booked or marked sent 48 hours after the dispatch deadline, an admin (later, the system) offers the recipient to a volunteer, who buys and sends at their own cost and is told so first. If no volunteer accepts, the recipient is told plainly. **We do not promise that everyone receives a gift.**

## Price transparency

Seven amounts are kept separate in data and on screen: gift budget, estimated shipping, confirmed shipping, platform fee, taxes, estimated total, actual total.

1. Every shipping price carries its source: **Simulated**, **Published tariff** or **Live courier quote**. There is no unlabelled price.
2. Pre-joining estimates use India Post's published Speed Post tariff, cited with its effective date. Once a sender's PIN is known the range covers same-state to other-state; before that it covers the whole country.
3. Taxes the provider does not itemise are shown as "not stated by the courier", never as zero.
4. Approval is for one specific quote. If it expires or the price changes, the old approval does not carry over.
5. **What the sender approved is the most they pay.** Couriers can re-weigh a parcel and bill more, weeks later ([research](08-courier-research.md)). Any later adjustment is the platform's cost, not the sender's. This is a real commercial exposure and must be budgeted before courier booking goes live.

## Privacy and secrecy

| Information | Participant | Assigned Santa | Recipient | Admin |
|---|---|---|---|---|
| Display name, avatar, city, interests | Yes | Yes | Yes | Yes |
| Wishlist | No | Their recipient's | Own | With reason |
| Full address and phone | No | Their recipient's, once they start sending | Own | With reason, logged |
| Who the Santa is | No | – | Only if the Santa chooses to reveal after receipt | With reason, logged |
| AWB, scan locations, sender's city | No | Yes | **No, until receipt** | Yes |
| Another member's spending ceiling | No | No | No | No |

The last-but-one row matters: a public courier tracking page shows the origin, so handing a recipient the AWB would partly reveal their Santa. **The printed label is a harder leak**: couriers normally print a sender name and return address. Whether a neutral sender ("Secretly, c/o …") is allowed must be confirmed with each courier. Until then Santas are warned that their label may identify them.

**Retention.** Address access ends when an assignment ends. India's 2025 data protection rules, which mostly take effect in May 2027, are reported to require a minimum one-year retention of processing data and logs, then erasure. Proposed: archive on completion with admin-only access, erase address ciphertext after 13 months, erase on account deletion subject to that minimum. **This needs a lawyer's confirmation before launch.** Some couriers never delete pickup locations, which the privacy notice must disclose.

## Assumptions

- English only at first; the typeface family supports Indian scripts for later.
- Exchanges hold 3 to 500 people. Below three, a match has no secret.
- Cover images are a bundled illustrated set, so no upload storage or image moderation is needed.
- Wishlist links are displayed, never fetched by our servers.
- Prohibited gifts (alcohol, medicines, batteries, perishables, cash and similar) are listed and acknowledged before sending.
- It is 24 December, so the first real exchanges will be themed for the new year onward, not Christmas.
