# 8. Courier research

Researched 24 December 2026 from public pages. No courier has been contacted and no API has been called. **Confirmed** means read on the provider's own page; **Reported** means a search excerpt of it; **Unknown** means we could not find out.

## The question that decides the business

> Can one merchant account send parcels from hundreds of unrelated homes, each used once?

**No provider's public material says yes.** Technically, pickup locations can be added. Contractually, nothing we found permits it, and one provider's terms may forbid it.

| | Shiprocket | Delhivery | India Post |
|---|---|---|---|
| Add pickup addresses by API | Yes: `settings/company/addpickup` (Reported) | Yes, including "one-time pickup locations" (Reported) | Bulk pickup-request endpoint for contract customers (Reported, 2021 document) |
| Contact check per address | Sample response includes `phone_verified` (Reported) | **OTP to each contact number** in the dashboard (Confirmed). Unknown for API | Unknown |
| Shared or third-party use | Terms: "not to reproduce, duplicate, copy, **sell, resell** or exploit any portion of the Service… without the express written permission" (Confirmed) | Unknown | Contract customers; free pickup for eligible bulk customers "from **their** premises" (Confirmed) |
| Goods paperwork | Unknown | **Seller GST and HSN code mandatory** on orders (Reported). Awkward for private gifts | Declared as "merchandise" (Confirmed) |
| Pickup limits | Varies by courier and location (Reported) | One open pickup request per location; within 7 days (Reported) | Unknown |
| Removing an address later | Unknown | **Cannot be deleted, only deactivated** (Confirmed) | Unknown |
| Rates by API | Courier serviceability and rates (Reported) | Calculate Shipping Cost API (Reported) | Tariff published openly (Confirmed) |
| Tracking | Webhooks and lookup (Confirmed) | Lookup; push unknown | Status files for contract customers; public tracking page |
| Test environment | Unknown | Staging and separate test token (Confirmed, page about 5 years old) | Unknown |
| Access | API user on a KYC-verified account; individuals can use Aadhaar or PAN (Reported) | Through an account manager (Confirmed) | Sales contact, contract, whitelisted IP (Reported). Render's shared addresses may not qualify |

**Surcharges after booking.** On Shiprocket, a courier can dispute weight up to 35 days after pickup; the merchant has 7 days to contest or it is accepted automatically (Reported). This collides with "never silently increase the price", so the platform must absorb it.

**Loss cover** is limited: ₹2,500 or order value, whichever is lower, in Shiprocket's 2025 agreement (Reported; its support pages say ₹5,000). India Post pays double the postage or ₹1,000, whichever is less, unless insured (Confirmed). Tell senders before they choose.

**Consumer services** exist that suit us better in principle, such as Delhivery's person-to-person app and Ekart's customer-to-customer service, but we found no public API for either.

## Approaches

| | How | For | Against |
|---|---|---|---|
| **1. Platform books** | Our account; each Santa is a pickup location | The full vision: doorstep pickup, one flow, automatic tracking | Needs written permission, a contract, KYC, OTP per sender and a surcharge reserve. May be refused |
| **2. Assisted drop-off** | Santa posts it at an India Post counter; we show the published tariff, reveal the address, take the tracking number | **Works for real with no contract.** Prices are official. No payment to handle, no surcharge risk | Santa visits a counter; tracking is entered by hand unless access is obtained; the sender writes a return address |
| **3. Hub** | Everyone ships to us, we re-label and forward | Hides the sender completely | Two journeys, double cost, premises, liability |

**Decision: build 2 and a simulated 1 behind the same interface; pursue 1 commercially in parallel.** Real exchanges can then run before any courier agrees, and a refusal does not sink the product. Approach 3 is rejected on cost.

## Published tariff used for estimates (Confirmed)

[India Post Speed Post Parcel, retail](https://www.indiapost.gov.in/mailproducts/domesticservices/speedpostparceldomestic), effective 1 August 2026, in rupees, **GST extra**:

| Weight | Local | Within state | Zone / metro | Other states |
|---|---|---|---|---|
| Up to 500 g | 28 | 76 | 82 | 90 |
| 501 to 1,000 g | 48 | 101 | 137 | 143 |
| 1,001 to 1,500 g | 60 | 130 | 182 | 228 |
| 1,501 to 2,000 g | 87 | 178 | 254 | 319 |

Heavier slabs exist; volumetric weight can apply. Stored as dated configuration and re-checked before each season. Zone and local boundaries are not something we can compute reliably, so we show the within-state to other-states range, and the counter decides.

## Questions to put to Shiprocket and Delhivery in writing

1. May our account book parcels picked up from many private individuals' homes, each used once or twice, with the parcel being a personal gift?
2. What consignor name and return address will be printed? May we use our own?
3. Is an OTP or KYC needed per sender, and can it run through the API?
4. How are GST and HSN handled for a private gift with no sale?
5. How many pickup locations are allowed, what is the minimum parcel count per pickup, and can locations be erased on request?
6. Can weight disputes be capped, or raised only with photographs?
7. Is there a test environment, booking lookup by our reference, and signed webhooks?

**Gate:** real courier booking stays off until 1 to 4 are answered in writing and a test booking, cancellation, webhook and refund have all been seen working.

## Sources

[Shiprocket terms](https://www.shiprocket.in/terms-conditions/), [Shiprocket API](https://apidocs.shiprocket.in/), [Shiprocket merchant agreement, 2025](https://www.shiprocket.in/wp-content/uploads/2025/02/Shiprocket-Merchant-Agreement-CBT.pdf), [Shiprocket weight terms](https://support.shiprocket.in/support/solutions/articles/43000662858-important-terms-all-shiprocket-users-should-know), [Shiprocket pickup API copy](https://apis.apievangelist.com/store/shiprocket-pickup-addresses-api/), [Shiprocket KYC](https://support.shiprocket.in/support/solutions/articles/43000662578-what-documents-are-required-for-kyc-verification-), [Delhivery pickup locations](https://help.delhivery.com/docs/pickup-locations-1), [Delhivery prerequisites](https://delhivery-express-api-doc.readme.io/reference/must-to-have-for-integration), [Delhivery pickup requests](https://delhivery-express-api-doc.readme.io/reference/pickup-request-creation-api), [Delhivery order creation](https://delhivery-express-api-doc.readme.io/reference/order-creation-api), [India Post bulk integration v8, 2021](https://cept.gov.in/apiintegration/pdf/DOP_BulkCustomerIntegration_v8_1.pdf), [Ekart](https://www.ekartlogistics.in/?p=4036), [Render free plan](https://render.com/docs/free), [Render cron](https://render.com/docs/cronjobs), [Vercel terms](https://vercel.com/legal/terms), [Resend quotas](https://resend.com/docs/knowledge-base/account-quotas-and-limits), [Neon free plan](https://neon.com/faqs/free-plan-limits-and-quotas), [Razorpay pricing](https://razorpay.com/blog/razorpay-payment-gateway-pricing-explained/), [Razorpay webhooks](https://razorpay.com/docs/webhooks/validate-test), [DPDP Rules 2025](https://www.dpdpa.com/DPDP_Rules_2025_English_only.pdf).
