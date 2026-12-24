# Development status

_Updated 24 December 2026_

**Now:** milestone 1 is built and tested locally. Nothing is deployed.
**Next:** milestone 2, creating, joining and voting on exchanges.

| Milestone | State |
|---|---|
| Planning | Done |
| 1. Landing page, accounts, profiles, addresses | Built, tested locally |
| 2 to 7 | Not started |

## Verified in milestone 1
- 85 API tests on a real database, 21 web unit tests, and 17 browser tests run on both desktop and phone against the production build.
- The browser tests cover sign-up, confirmation, login, a second tab, profile, addresses, logout, password reset and deletion. Main pages have no automated WCAG A or AA violations, and public pages fit a 360 px screen.
- Safety checks were tested by removing each and confirming that a test fails: address ownership, session reuse detection, sign-out on password reset, and binding of encrypted addresses to their owner.
- The production start command runs with production settings.

## Not verified
- Real email. Only the development mailbox has been used; Resend has never been called.
- Deployment to Neon, Render or Vercel, including whether Vercel's visitor address header behaves as documented.
- Google login. The database is ready for it, and the endpoint answers "not available".

## Choices made while building
- Sign-up doesn't ask for a username. "Username taken" would complicate a form that must not reveal who has an account; one is generated and can be changed.
- Profile pictures are eight illustrations, not uploads. This avoids moderation and file storage.
- Changing a password goes through an emailed link. There is no separate form.
- Milestone 3 must freeze a copy of each address at matching, because addresses are now edited in place.
- Exchanges on the public pages are labelled samples until milestone 2.

## Needed from the owner
- Accounts and a domain to deploy; see [deployment](docs/10-deployment.md).
- A real support address in `web/config/brand.ts` (now `support@example.com`).
- Legal review of the terms and privacy drafts before real users.

## Open risks
- No courier has confirmed that one account may collect from many private homes.
- Printed labels may reveal the Santa.
- Post-booking weight surcharges and payment fees fall on the platform while the fee is ₹0.
- Data retention rules need legal confirmation.
- The India Post tariff on the landing page is typed in by hand (`web/lib/tariff.ts`). Recheck it before launch.

## Notes for the next session
- Courier, Render, Vercel and government sites are blocked by the cloud environment's network policy; findings came from search excerpts and a few page reads. Labels in the research document show which.
