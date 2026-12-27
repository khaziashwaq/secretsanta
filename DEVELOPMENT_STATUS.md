# Development status

_Updated 27 December 2026_

**Now:** the product is City in a Box, built on what began as Secretly, a Secret Santa. The whole journey works, tested locally and not deployed.
**Next:** put it online with [the deployment steps](docs/10-deployment.md).

| Milestone | State |
|---|---|
| Planning | Done |
| 1. Landing page, accounts, profiles, addresses | Built, tested locally |
| 2. Creating, finding, joining and voting on exchanges | Built, tested locally |
| 3. Wishlists, matching, opening the parcel, withdrawal, blocking | Built, tested locally |
| 4. Postage prices, addresses, sending | Built for posting at the counter. Quotes and simulated couriers left out |
| 5. Receiving, problems, reports, backup Santas | Built. No automatic tracking |
| 6. Booking a real courier | Not started: needs a courier's agreement and test credentials |
| 7. Admin page, audit log, all emails | Built. Online payment not started: only needed with 6 |

## Mail clubs (Postday)
A second product in the same app, for people who run a mail club in India. [Design](docs/superpowers/specs/2026-12-27-mail-clubs-design.md). It is the front page; City in a Box moved to `/city`. A club's page is `/c/NAME`, and its owner works in `/club`. "Postday" is a working name in `web/config/brand.ts` and `api/app/modules/clubs/mail.py`, not checked for trademarks or domains.
- **Built, tested locally:** the club page, joining with an address, private member links, ticking off payments, address labels, posted emails with tracking, lost-mail reports, and pictures and captions made from the owner's photos.
- **The plan:** free up to 10 active members, then ₹299 a month, switched on by hand with `python -m app.admin set-plan`. No club is asked to pay until `PLAN_PAYMENT_URL` is set on the API. Clubs from before the price stay free.
- **The owner ticks who paid.** We only link to their Razorpay page, so nothing here knows about a payment, and pausing here doesn't stop one.
- **Not tested:** a real Razorpay link, real email, sharing from a real phone, and labels on real sticker paper.
- Shares accounts with City in a Box, and no other tables. Deleting an account deletes its club and members.

## The change to City in a Box
Santa and gift below are the old words for sender and box.
- **Pack first.** Only members with a photographed box and an address are matched, so nobody can join just to receive. A tracking number is required. Anyone who never sent a box is blocked from joining until an administrator clears it, and profiles count boxes sent and missed.
- **Photos** are shrunk in the browser, redrawn by the API without hidden details such as location, and kept in PostgreSQL. This avoids a storage account. Neon's free 0.5 GB holds roughly 2,000 boxes; move photos to object storage before then.
- **The wall** (`/boxes`) shows a box only if its packer agreed, an administrator approved it, and it arrived. Visitors choose between four states; the answer also names the city. Never the packer.
- **A sheet of 36 stamps, not a map.** India's outline is legally sensitive to draw, and a stamp per state needs no borders.
- **Wishlists became optional**: things you like and avoid, shown to whoever sends to you.
- The wall trusts visitors: guesses aren't tied to a person, so the counts can be inflated.

## Verified in milestones 4 to 7
- 354 API tests, 50 web unit tests and 22 browser tests on both desktop and phone. One browser test goes from matching through sending, receiving, a damaged gift and a report to an administrator suspending someone.
- Recipients never see the courier, tracking number or origin. The full address appears only after its Santa asks for it, and each opening is recorded.
- A gift that has been sent is never rematched. A missed deadline passes the gift to a volunteer once, and to an administrator if nobody is free.
- Found and fixed along the way: a volunteer who had already helped could be picked again, which would have stopped that exchange from moving on.

## Verified in milestone 3
- 333 API tests, 50 web unit tests (in two time zones) and 21 browser tests on both desktop and phone, all passing against the production build.
- Matching works for groups of 3 to 500, with and without blocks. For five people, every possible set of blocks was compared with trying all orders by hand.
- Twelve simultaneous triggers make one match. A crash halfway saves nothing, and other exchanges still go ahead.
- Everything each member can read, every email and every log line was searched for their Santa's identity. A new endpoint fails this test until it is added to the search.
- Withdrawals, blocks and account deletions repair matches, including several at once and one during matching.
- Breaking eleven rules on purpose, one at a time, each makes a test fail.
- Found and fixed along the way: a second budget vote clicked before the first had been sent was ignored.

## Verified in milestone 2
- 140 API tests, 48 web unit tests (run in two time zones) and 19 browser tests on both desktop and phone, all passing against the production build.
- 50 people joining at once never exceed the limit, and 50 people voting three times each at once leave 50 votes.
- A vote that arrives in time but waits past the deadline is refused. Ties go to the lower amount. A late scheduler reaches the punctual answer.
- Every endpoint of a private exchange answers a stranger exactly as if it did not exist.
- Removing the row lock, the clock read after the lock, the membership count at the deadline, the privacy check, or the fixed vote after the deadline each makes a test fail.
- The landing page keeps showing the last real exchanges while the API is down, and labelled samples when it has never had an answer.

## Verified in milestone 1
- 85 API tests on a real database, 21 web unit tests, and 17 browser tests run on both desktop and phone against the production build.
- The browser tests cover sign-up, confirmation, login, a second tab, profile, addresses, logout, password reset and deletion. Main pages have no automated WCAG A or AA violations, and public pages fit a 360 px screen.
- Safety checks were tested by removing each and confirming that a test fails: address ownership, session reuse detection, sign-out on password reset, and binding of encrypted addresses to their owner.
- The production start command runs with production settings.

## Not verified
- The hourly scheduler workflow. It skips itself until the API is deployed and its two settings exist.
- Real email. Only the development mailbox has been used; Resend has never been called.
- Deployment to Neon, Render or Vercel, including whether Vercel's visitor address header behaves as documented.
- Google login. The database is ready for it, and the endpoint answers "not available".

## Choices made while building
- Sign-up doesn't ask for a username. "Username taken" would complicate a form that must not reveal who has an account; one is generated and can be changed.
- Profile pictures are eight illustrations, not uploads.
- Changing a password goes through an emailed link. There is no separate form.
- Exchanges have no drafts. The create form checks everything before publishing, and the terms stay editable until someone relies on them.
- Everyone, including visitors, sees running vote totals. Only you see your own vote and spending limit.
- Preferred gift categories moved from the profile page to the wishlist page.
- A match that blocks make impossible is retried for 24 hours, then the exchange is cancelled. Nobody is told that blocks were the cause.
- Blocking someone you're matched with changes the match when it can. Limited to 20 a day, so it can't be used to choose a recipient.
- An exchange matched late moves its sending dates, so everyone has at least three days.

- Santas post gifts themselves at published India Post prices. Simulated couriers were left out: a live site must not show invented prices, and real booking needs a contract.
- Three days after the send-by date, an unsent gift passes to a volunteer. Someone who sent nothing isn't given a volunteer's gift.
- Each person can be a backup Santa once per exchange.
- An exchange finishes when every gift has arrived, or 14 days after the arrival date. Addresses are then erased.
- Administrators never see who is matched with whom, and can't open addresses.

## Needed from the owner
- Accounts and a domain to deploy; see [deployment](docs/10-deployment.md).
- A real support address, in the `NEXT_PUBLIC_SUPPORT_EMAIL` setting.
- Legal review of the terms and privacy pages. They describe what the product does, but no lawyer has read them.

## Open risks
- Administrators are not emailed. Someone has to look at the admin page every day while exchanges are running, and check every box photo.
- In a group of three, or one reduced to two, people can work out who their Santa is. The create form says so.
- The free email plan allows 100 a day, so a bigger match delays some emails, and after about a day of failures an email is given up. The news still shows on the home page.
- A courier may insist on the sender's name on the parcel, which can reveal the Santa. The page warns about it.
- "Sent" and "received" are what people tell us. Nothing checks tracking numbers.
- Data retention rules need legal confirmation.
- The India Post tariff on the landing page is typed in by hand (`web/lib/tariff.ts` and the API's `tariff.py`; a test keeps them equal). Recheck it before launch.

## Notes for the next session
- Courier, Render, Vercel and government sites are blocked by the cloud environment's network policy; findings came from search excerpts and a few page reads. Labels in the research document show which.
