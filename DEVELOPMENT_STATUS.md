# Development status

_Updated 24 December 2026_

**Now:** planning documents written, awaiting the owner's review.
**Next:** detailed task plan for milestone 1, then build it.

| Milestone | State |
|---|---|
| Planning | Awaiting review |
| 1 to 7 | Not started |

## Decisions awaiting the owner
- Offer assisted India Post drop-off as the first real shipping method ([why](docs/08-courier-research.md#approaches)).

## Open risks
- No courier has confirmed that one account may collect from many private homes.
- Printed labels may reveal the Santa.
- Post-booking weight surcharges and payment fees fall on the platform while the fee is ₹0.
- Data retention rules need legal confirmation.

## Verified so far
- `docs/schema.sql` loads on PostgreSQL 16; ten integrity rules were tested by attempting to break them.
- Wireframes checked at 1280 px and 390 px.

## Notes for the next session
- Courier, Render, Vercel and government sites are blocked by the cloud environment's network policy; findings came from search excerpts and a few page reads. Labels in the research document show which.
