# Development status

_Updated 24 December 2026_

**Now:** milestones 1 to 3 are built and tested locally. Nothing is deployed.
**Next:** milestone 4, simulated courier prices and transparent costs.

| Milestone | State |
|---|---|
| Planning | Done |
| 1. Landing page, accounts, profiles, addresses | Built, tested locally |
| 2. Creating, finding, joining and voting on exchanges | Built, tested locally |
| 3. Wishlists, matching, opening the parcel, withdrawal, blocking | Built, tested locally |
| 4 to 7 | Not started |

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
- Profile pictures are eight illustrations, not uploads. This avoids moderation and file storage.
- Changing a password goes through an emailed link. There is no separate form.
- Exchanges have no drafts. The create form checks everything before publishing, and the terms stay editable until someone relies on them.
- Everyone, including visitors, sees running vote totals. Only you see your own vote and spending limit.
- Reporting someone arrives with the admin queue in milestone 4, because nobody could read a report before then. Blocking works now.
- Preferred gift categories moved from the profile page to the wishlist page.
- A match that blocks make impossible is retried for 24 hours, then the exchange is cancelled. Nobody is told that blocks were the cause.
- Blocking someone you're matched with changes the match when it can. Limited to 20 a day, so it can't be used to choose a recipient.
- An exchange matched late moves its sending dates, so everyone has at least three days.
- Volunteering as a backup Santa moves to milestone 5, where it is first used.

## Needed from the owner
- Accounts and a domain to deploy; see [deployment](docs/10-deployment.md).
- A real support address in `web/config/brand.ts` (now `support@example.com`).
- Legal review of the terms and privacy drafts before real users.

## Open risks
- When a match or repair is impossible, administrators only get an error in the log. Someone has to watch it until the admin screens exist.
- In a group of three, or one reduced to two, people can work out who their Santa is. The create form says so.
- The free email plan allows 100 a day, so a bigger match delays some emails, and after about a day of failures an email is given up. The news still shows on the home page.
- No courier has confirmed that one account may collect from many private homes.
- Printed labels may reveal the Santa.
- Post-booking weight surcharges and payment fees fall on the platform while the fee is ₹0.
- Data retention rules need legal confirmation.
- The India Post tariff on the landing page is typed in by hand (`web/lib/tariff.ts` and the API's `tariff.py`; a test keeps them equal). Recheck it before launch.

## Notes for the next session
- Courier, Render, Vercel and government sites are blocked by the cloud environment's network policy; findings came from search excerpts and a few page reads. Labels in the research document show which.
