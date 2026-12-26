# 9. Development milestones

> **Changed on 26 December 2026.** The product is now City in a Box. Members pack and photograph a box before matching, wishlists are optional, and arrived boxes can be guessed at in public. Read "Santa" as sender and "gift" as box. [The status page](../DEVELOPMENT_STATUS.md) lists what changed.

**What was built:** milestones 1 to 5 and the admin part of 7, with counter posting in place of courier quotes. See [the status page](../DEVELOPMENT_STATUS.md). The rest is the original plan.

Each milestone is a working slice through database, API and interface. It is done when the app runs, tests pass, the journey has been walked in a real browser at phone and desktop width, and the documents and `DEVELOPMENT_STATUS.md` are current. A detailed task plan is written at the start of each one.

| # | Delivers | Must be proven |
|---|---|---|
| **1** | Project scaffold, CI, design system, landing page, registration, email verification, login, refresh, reset, profile, encrypted address book, account deletion | Token reuse revokes the session family; responses do not reveal whether an email exists; one user cannot read another's address; ciphertext moved to another row fails to decrypt |
| **2** | Create, explore, join, leave, vote, results, scheduler, tariff-based estimates | 50 simultaneous votes and joins never exceed one vote each or the capacity; votes after the deadline are refused; ties resolve to the lower amount; private exchanges look nonexistent |
| **3** | Wishlists, matching, reveal, withdrawal repair, blocking | Property tests for 3 to 500 people; simultaneous triggers produce one match; a failed run changes nothing; no endpoint leaks a pair |
| **4** | Provider interface, simulated courier, assisted drop-off, quotes, approval, over-limit choices | Changed or expired price needs new approval; ten simultaneous bookings create one; a timeout never double-books; simulated provider refuses production |
| **5** | Tracking for Santa and recipient, simulator, webhooks, reconciliation, receipt, disputes, backup Santa | Duplicate, late and missing webhooks; recipient's view never contains origin or AWB |
| **6** | One real courier adapter, tested against its sandbox | The written gate in [courier research](08-courier-research.md) |
| **7** | Razorpay, refunds, reconciliation, full email set, admin dashboard, audit log | Tampered signatures; paid but not booked is refunded; every admin action is logged |

**Two adjustments to the requested order**
- Real courier booking (6) is built before payments (7) but **cannot be switched on for the public until 7 is done**, because the platform would be paying for everyone's postage.
- **Blocking (3), reporting with a minimal admin queue (4) and disputes (5) arrive early**, not 7. Strangers should not exchange real gifts without them.

**Earliest real exchange: after milestone 5**, using assisted drop-off, provided legal pages and the privacy review are done. It does not depend on 6 or 7.

**Needed from the owner**

| By | What |
|---|---|
| 1 deployed | Neon, Render, Vercel and Resend accounts; a domain, which Resend needs for sending to the public |
| Now, runs in parallel | The written questions to Shiprocket and Delhivery |
| Before real users | Legal review of terms, privacy notice and retention |
| 6 and 7 | Courier account, Razorpay account with business KYC, a surcharge and gateway-fee budget |
