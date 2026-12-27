# Mail clubs: design

**Why.** Owners of small Indian mail clubs run them from order forms, Instagram messages and handwritten labels. Their
links go stale, and making content is the job they like least. Existing tools need Stripe, which is invite-only in India.

**For whom.** One person running a club of 5 to 200 members in India. Their members have no account.

**First version**

| Part | What it does |
|---|---|
| Club page `/c/<name>` | This month's box, past boxes, price, closing date, rules. Moves to the next box by itself |
| Member list | People join with their address. A private link lets them change it, pause, cancel or report lost mail |
| Posting day | Tick who paid, print labels, tick who's posted; members are emailed |
| Content kit | Dated images and captions made in the browser from the owner's own photos, with an email on posting days |

**Not in this version:** automatic payment tracking, reels, referrals, selling past boxes, a directory.
**Never:** holding members' money, promising new members, AI-made artwork.

**Approaches considered**

1. *A new module and pages in this project (chosen).* Reuses logins, address encryption, photo cleaning, email and the scheduler.
2. A separate project. Cleaner name and address, but copies all of the above.
3. Replacing City in a Box. Simplest to explain, but throws away finished work before anyone has asked for the new one.

**Rules**

- A box is open to orders until the end of its closing day, India time. The open box with the earliest closing day is the
  current one. Later boxes stay hidden; closed ones become past boxes.
- Payment is a Razorpay link the owner supplies. Only Razorpay addresses are accepted, because we send people there.
- An owner lists someone for a box by ticking that they paid. Only paid parcels can be posted.
- Joining never reveals whether an email is already a member, and never changes an existing member's address. They are
  emailed their private link instead.
- Private links are signed, sit after `#`, and travel in a header, so they never reach a log. The page they open shows
  only the city and PIN code of the saved address.
- Addresses are encrypted whole. Only the owner can open them, and only for paid parcels. They are erased 60 days after
  someone cancels.
- Pausing or cancelling here does not stop a Razorpay payment. The page says so and the owner is emailed.
- A lost parcel can be reported once the club's waiting time has passed.
- "Posted" emails are queued and retried by the hourly scheduler.
- An administrator can take a club offline with `python -m app.admin hide-club NAME`.

**What it costs owners.** Free for up to 10 active members, then ₹299 a month.

- Above 10, the owner's page shows an upgrade button that opens our own Razorpay link (`PLAN_PAYMENT_URL`). With no link set, nobody is asked.
- Nothing is locked: members can always join, and every feature keeps working.
- We check Razorpay and switch a club by hand: `python -m app.admin set-plan NAME paid`, or `free` if they stop paying.
- Clubs made before there was a price are `founder`, and stay free.

**Working name:** Postday. It lives in `web/config/brand.ts` and has not been checked for trademarks or domains.
