# Tech Debt: open items

**Last updated:** 2026-12-13 (Session 47)
**Closed items:** `../archive/tech_debt_archive.md`  |  **Companion docs:** `operations.md`, `troubleshooting.md`

---

## How to use this doc

This file holds only what is still open. Check it before starting work, and add an item the same turn something is deferred. Check the highest ID in use before numbering a new one (tails: **B59, D85, R28**; B58 is archived).

When an item is fixed, copy its block to `../archive/tech_debt_archive.md` with `✅ Fixed S<N>` and remove it here.

Format for a new item:

```
### XN. Short title
**What:** one or two sentences.
**Where:** file path(s), or TBD.
**Fix:** what needs to happen.
**Priority:** Low / Medium / High.
```

B = broken but shipped. D = deferred or partial. R = roadmap, not v1.

---

## Index

| ID | Item | Priority |
|---|---|---|
| B1 | Logistics payment: two pieces remain | Medium |
| B4 | Tracking number not shown in buyer shipment UI | Medium |
| B20 | RFQ matcher skips its filters for providers with no declared capabilities | High |
| B21 | Provider registration collects no capability data | High |
| B22 | Two live vocabularies for provider capability, read inconsistently by different code paths | High (Medium if D44 not built) |
| B23 | `rangkai-marketplace` has never typechecked clean (14 errors) | Medium |
| B24 | Buyer RFQ path converts weight units but not dimensions, and fabricates missing values | High |
| B25 | Buyer pending endpoint still shows a buyer their expired RFQs | Medium |
| B26 | Stripe payout pays the seller the whole order total | High |
| B27 | Governance fee changes have no effect; limits contradict the fee principle | High |
| B28 | Marketplace fee is calculated but never collected | High |
| B29 | Search loads every match, has no database ranking, cannot scale | High, launch blocker |
| B31 | Payout routes need only a login and take the destination from the request | High, before real funds |
| B32 | Release, completion and dispute resolution move no money | High |
| B33 | Auto-release can pay the seller inside the dispute window | Medium-High |
| B34 | Arbitration cannot be resolved; seller 48-hour deadline not enforced | High |
| B35 | Governance actions are records only; votes not cryptographically verified | Medium-High |
| B37 | One-sided ratings are never revealed | Medium |
| B39 | `getSuggestions` has no caller | Low |
| B42 | `calculateAverageRating` counts only revealed ratings, so a new rating can write 0 | Low-Medium |
| B43 | The rating path writes `score` directly instead of going through the reputation formula | Medium-High |
| B45 | A reputation failure after a rating is saved returns an error but keeps the rating | Low-Medium |
| B47 | Reputation starting scores and the 500 maximum disagree with the formula | Medium |
| B50 | SIGTERM and SIGINT each run two handlers, and the entry point's exits the process before the graceful close finishes | Low-Medium |
| B53 | The Next apps do not install reproducibly from a fresh clone (undeclared SDK dependency, unbuilt SDK dist, two lockfiles) | Medium |
| B54 | Both Next apps run `next@14.2.15`, which npm reports as vulnerable | Medium, before any public deploy |
| B55 | About 22 tables have row-level security switched off (including `api_keys`, `disputes`, `bitcoin_vendor_payouts`, `treasury_movements`) | High, before any public deploy |
| B57 | The logistics portal gate checks identity `type = kyc` only, not `verification_status` (both providers are `kyc` with `pending`) | Medium; checklist accepted for now, `verified` gate still to decide |
| B59 | The SDK's `getProvider` returns a wrapper, not the provider, so shipping quotes show no provider name | Low-Medium |
| B60 | The marketplace ID is taken from the request, not from the API key | High, before fee collection and before a real marketplace gets a key |
| B61 | A Nostr identity is marked verified without proof that the caller holds the key | High, before any public deploy |
| B62 | New anonymous and Nostr identities can sell and order at once; order routes do not check the order permission | Medium-High |
| B63 | One request limit covers every route, and it does not allow for a proxy | High, before any public deploy |
| B64 | The order completion route accepts a user ID that is a plain word | Low-Medium |
| D5 | No HS code on products | Medium-High |
| D6 | Currency layer absent | Medium |
| D7 | Provider rating field exists but isn't populated | Medium |
| D8 | Estimated quotes (rate cards) not implemented | Medium |
| D10 | Lightning untested | Low |
| D12 | No quote refresh / expiry handling | Low |
| D13 | BIP84 derivation path uses mainnet coin type on testnet | Low |
| D14 | BitcoinService instantiation pattern is inconsistent | Low |
| D15 | Trust and compliance: later pieces | Low until v1 ships |
| D16 | v2 search federation needs architectural decision (HIGH PRIORITY) | v2 |
| D17 | v2 public Rangkai channels architecture (HIGH PRIORITY) | v2 |
| D18 | v2 Frostr 2-of-3 multisig auth | v2 |
| D20 | Nostr data load management | Cross-cutting |
| D23 | Seller notification: firm quote expired → auto-converted to estimated, seller bears price risk | Low-Medium |
| D28 | `ownLogistics` is one checkbox for the whole cart — breaks with 2+ vendors | Low |
| D30 | Cart items carry a hardcoded "Vendor" placeholder name, never populated | Medium |
| D34 | Opportunities page "Submit quote" button resets on refresh | Low |
| D35 | Abandoned checkout leaves open `quote_requests` rows behind | Medium |
| D38 | Supabase SQL editor has accumulated ~116 untitled test queries | Low |
| D39 | Service-layer errors surface as 500 INTERNAL_ERROR instead of 4xx | Low-Medium |
| D40 | `acceptQuote()` infers context from product-level RFQ history, misclassifying seller standin... | Medium-High |
| D41 | Estimate-priced orders: no confirmation step, final payment not updated by a later real quote | Medium-High |
| D42 | Buyer reminder to request a real quote when ordering against a seller estimate | Medium |
| D44 | Seller-side pool control — browse providers, direct-request, opt out of broadcast | Medium |
| D45 | Quotes do not snapshot the declared basis they were quoted against | Medium |
| D46 | RFQ payload is insufficient for a provider to actually quote a shipment | High for MOQ |
| D47 | Logistics capability model gaps: no warehousing, no `updated_at`, and Incoterm asked in the ... | Low-Medium |
| D48 | SDK discards response envelope metadata, so the protocol cannot tell a marketplace anything ... | Medium |
| D49 | Quotes carry no destination, and the buyer pending list is scoped by product only | High |
| D50 | Marketplace registry (fee, limit, free-period end) | High |
| D51 | Fee ledger and live protocol and marketplace statistics | High |
| D52 | Search: ships-to country and Incoterm filter | High |
| D53 | Stripe Connect not set up, card payouts not live | Medium-High |
| D54 | Search: later steps (typo tolerance, multilingual, cache) | Medium |
| D55 | Anonymous users not blocked from logistics pool; no prohibited-goods list | Medium-High |
| D56 | A buyer cannot dispute an order that never arrives | Medium-High |
| D58 | Identity has drifted from Principle 3 (passwords, cryptographic identity) | Medium |
| D59 | KYC verification is a stub | Medium-High |
| D60 | Rebuild disputes to the confirmed model | High |
| D61 | Sample approval record linked to bulk orders | Medium-High |
| D62 | Freeze model | Medium-High |
| D63 | Seller-set advance (deposit) | Low, later |
| D64 | Product visibility states differ from the spec | Low-Medium |
| D65 | Reference client: clean-up and marketplace-entrepreneur tools | Medium |
| D75 | Completing an order and releasing its escrow are two separate steps in `POST /orders/:id/complete` | Medium-High, before real funds |
| D76 | `addProofOfDelivery` takes no caller, so B56's provider check does not cover it | Medium, before any proof-of-delivery route exists |
| D77 | Every status change rewrites the order's timestamps through a JS Date and loses microseconds | Low |
| D78 | The delivery scan walks a `paid` order in three separate writes (a failure on step 2 or 3 leaves it half-way) | Low-Medium |
| D79 | Vendor response and escalation to arbitration are still separate, partly unchecked writes | Medium |
| D81 | Finish B58: fix the 17 test-script tokens, the last inline DID lookup, then drop the `sub` fallback | Low; after old tokens have expired |
| D82 | `scripts/test-new-endpoints.ps1` holds a hardcoded login JWT, so the CI secret scan excludes that file | Low; the token expired on 2026-01-12 |
| D83 | `products` takes 13 MB for 8 rows (images probably stored inside the rows) | Medium, before real use |
| D84 | Test fixtures left in setup tables: two test sanctions entries, the test API key, placeholder governance signers | High, before real funds |
| D85 | No logistics provider DID reaches the order timeline, so D66 cannot name a provider | Low |
| D86 | Eleven indexes duplicate a unique index on the same column | Low |
| D87 | Pollen second-reviews Claude's D72 and D73 work | Done (S47); closes at the S47 close |
| D88 | The `payments` table is never written, and one payout method names a table that does not exist | Medium, before real funds |
| D89 | The database tests cannot be repeated from the repo alone | Low-Medium |
| D72 | The database holds test data: inventory, backup and cleanup before real funds | High, before real funds |
| D73 | The database schema is not in the repo (no SQL files; functions exist only in Supabase) | Medium-High |
| R1 | Provider pitches sellers (Scenario 4) | Roadmap |
| R2 | Multi-vendor logistics consolidation | Roadmap |
| R3 | Reverse logistics financial flow | Roadmap |
| R4 | Landed cost API integration | Roadmap |
| R5 | Commercial invoice auto-generation | Roadmap |
| R6 | HS code auto-suggest | Roadmap |
| R9 | Lightning Network as a payment rail | v1.5/v2 |
| R10 | BTCPay Server integration | v1.5 |
| R11 | Currency abstraction with Bitcoin settlement ("invisible Bitcoin") | v1.5 |
| R12 | Insurance marketplace | Roadmap |
| R13 | Customs broker integration | Roadmap |
| R14 | ESG / sustainability metadata | Roadmap |
| R15 | EU IOSS support for VAT collection | Roadmap |
| R16 | US de minimis policy changes | Roadmap |
| R18 | Naming/branding decision: rangkai.store | Pre-launch only |
| R19 | UX channel decision per user type | v2/v3 design consideration |
| R21 | Two-door shipping-price UI (what is left of the publish gate) | Medium |
| R22 | Buyer product-detail page "Add to Cart" button is a non-functional placeholder | Not triaged |
| R23 | Consolidated order-level RFQ for multi-product carts (bulk logistics quote) | Deferred |
| R24 | Buyer picks from multiple shipping quotes (sea/air, price vs speed) | v1.5/v2 |
| R25 | Destination and provider choice are single-valued where the flow needs several | Roadmap |
| R26 | Nostr communications build (relay, rooms, media, audit log) | Roadmap |
| R27 | Returns: replacement, credit, partial refund, optional physical return | Roadmap |
| R28 | Rating average for small counts (one 5★ rating gives the full bonus) | Roadmap |

---

## 🔴 Broken but shipped

### B1. Logistics payment: two pieces remain
**What:** Buyer pays product + logistics at checkout and the order stores `logistics_quote_id` and `logistics_cost` (L1–L16, all done; full history in the archive). Two pieces are left:
- **L10 split payout is untested end to end.** `executeSplitPayoutBTC()` and `POST /api/v1/bitcoin/split-payout` exist; testing needs a delivered order with confirmed BTC.
- **L17 spec corrections.** `LOGISTICS_ARCHITECTURE.md` section 3 still shows the 0.5% as a checkout line, which contradicts the fee model, and its "Architecture doc additions" block at the bottom was never merged. Resolved in S44: the logistics architecture is folded into `docs/architecture/logistics.md`.
**Where:** `src/core/layer2-transaction/bitcoin.service.ts`, `docs/architecture/logistics.md`
**Priority:** Medium.

### B4. Tracking number not shown in buyer shipment UI
**What:** Buyer's order page renders shipment data, but tracking number doesn't appear. Likely a missing field in the hydrated query or a renderer that's looking at the wrong path.
**Where:** `rangkai-marketplace/app/orders/[id]/page.tsx`, `components/logistics/TrackingTimeline.tsx`
**Fix:** Trace the data path from `getShipmentByOrder` → component props → render. Add the `tracking_number` field where missing.
**Priority:** Medium. Buyer-facing bug, makes the buyer experience feel incomplete.
**Status:** 🟡 Code verified S37. `mapDatabaseToOrder` correctly maps `tracking_number`, `markAsShipped` correctly writes it, and the order detail page correctly renders it when present. No shipped orders exist in DB to test against — all 10 orders are `payment_pending` or `paid`. Needs end-to-end shipping test once an order reaches `shipped` status.

### B20. RFQ matcher skips its filters for providers with no declared capabilities
**What:** `/logistics/opportunities` treats empty `routes` or `incoterms_supported` as "skip this filter", so a provider that declared nothing sees every open RFQ. Weight bounds have no such guard: `weight_min_kg` / `weight_max_kg` apply whenever they are non-null, so a wrong weight silently drops an RFQ from a provider's pool (SatsFleet's 0.1 kg floor drops any RFQ whose weight arrived as 0).
Providers with declared capabilities are filtered correctly: on 2026-10-21 BitHaul (routes MY→SG, incoterms DAP/DDP) was shown 6 of 8 open RFQs and correctly denied the MY→MY and MY→DE ones. Every provider who registers through the UI starts fully blank (B21), so behaviour differs from provider to provider. The incentive is inverted: a provider who declares its capabilities is the only kind that can be filtered out, while a blank one sees everything.
**Where:** `src/api/routes/logistics.routes.ts`, `/opportunities` handler (~626–713).
**Fix:** Decide what a blank profile should mean. "Match nothing until you declare" is the honest reading but strands existing providers, so it lands together with B21. Add a guard for weight, or make the bounds required at registration.
**Priority:** High.

### B21. Provider registration collects no capability data
**What:** Registration writes five fields: `business_name`, `identity_did`, `service_regions`, `shipping_methods`, `insurance_available`. Routes, modes, incoterms, door flags and weight bounds are never collected, and nothing in the routes file writes them. BitHaul's and SatsFleet's capability data were set by hand in SQL (S30 wrote SatsFleet's; when BitHaul's routes were set is unknown, because there is no `updated_at`, D47). A newly registered provider is fully blank (see B20). This is the residual of D2.
**Where:** `src/api/routes/logistics.routes.ts` registration schema (37–38), `src/core/layer3-logistics/provider.service.ts` (~38–54), `logistics-marketplace/app/auth/register/page.tsx`.
**Fix:** Collect them in operator language ("which countries do you collect from and deliver to?", "can you clear import customs and advance duty?", see D47), then backfill existing providers.
**Priority:** High. Blocks B20 and the browse half of D44.

### B22. Two live vocabularies for provider capability, read inconsistently by different code paths
**What:** `types.ts` marks `service_regions` deprecated in favour of `routes`, and `shipping_methods` deprecated in favour of `modes`. Both deprecated columns are still `NOT NULL`; all the canonical ones are nullable. Two code paths disagree on which to read:
- RFQ matching (`logistics.routes.ts` ~636) selects `routes, incoterms_supported, modes, weight_min_kg, weight_max_kg` — canonical.
- Provider search (`provider.service.ts` 95, 100) filters on `service_regions` and `shipping_methods` — deprecated.

Direct consequence for D44: a seller browsing the pool via `searchProviders` would see a list built from one vocabulary while their broadcast is matched against a different one. **The providers visible in the pool would not be the providers who receive the RFQ.**

**Observed live S42:** BitHaul's `service_regions` lists MY, SG, DE, GB, US, CA, NL, FR but its `routes` is MY→SG only. RFQ `d4cc2d30` (MY→DE) was withheld from BitHaul by the matcher, while a `searchProviders` browse would have listed BitHaul as serving DE. A seller would see one list and the matcher would use another — the failure predicted above, now seen rather than inferred.

Data-level symptom already present: SatsFleet's `service_regions` (MY, SG, US, CA, GB) and its `routes` (which include DE and AU) disagree, with no way to tell which is intended.
**Where:** `src/core/layer3-logistics/types.ts` 27–28, 46–47; `provider.service.ts` 95, 100, 206–207; `logistics.routes.ts` 37–38, 309–310, 636.
**Fix:** Pick canonical (`routes`/`modes`), migrate `searchProviders` onto it, derive or drop the deprecated columns. Do this before any capability filtering is built on top.
**Priority:** High if D44 is built, Medium otherwise.

### B23. `rangkai-marketplace` has never typechecked clean (14 errors)
**What:** `npx tsc --noEmit` in `rangkai-marketplace` reports 14 errors (15 until B17 was fixed in S44). The app runs anyway because Next dev skips typechecking. Breakdown (S42, B17 line removed S44):
- 5: the SDK does not export `SearchFilters` (×3), `SearchResultItem`, `Review`
- 3: `FilterSidebar.tsx`, implicit `any` on three filter callbacks
- 3: `ProductForm.tsx` 144/145/161, SDK `Product` vs the local `FormData` type
- 2: `LogisticsProviderSelector.tsx`, `provider_id` / `order_id` are `string | null` in the SDK type (S38 made them nullable for seller estimates)
- 1: `lib/api/auth.ts:56`, `email` is not in `RegisterIdentityRequest`. TypeScript reports only the first excess property, so the same `register` call (`password`, `contactInfo`, `metadata`) probably also fails the type; expect the count to rise by up to three once `email` is dealt with, and check before treating that as a regression.
**Where:** `rangkai-marketplace` (full list: `npx tsc --noEmit > tsc.txt 2>&1`).
**Fix:** Clear the 14, then add `tsc --noEmit` to a pre-commit or CI step for every package so it cannot recur.
**Priority:** Medium. 14 is the baseline (S44): more means something broke.

### B24. Buyer RFQ path converts weight units but not dimensions, and fabricates missing values
**What:** `POST /logistics/quote-requests/buyer` derives shipment data server-side from the product row. It handles weight units correctly (kg/lb/g branches), but reads dimensions raw with no unit check at all — `logistics.dimensions?.length || 1`. Products store the seller's chosen display unit, so a seller who entered inches has those numbers filed as centimetres. A 12×8×6 in carton becomes 12×8×6 cm: an 84 kg volumetric shipment quoted as 0.1 kg.

Same block fabricates data rather than failing: `|| 1` on each dimension and `|| 1` on weight mean a product with missing logistics data silently produces a 1 kg 1×1×1 cm RFQ. A provider cannot tell that apart from a real tiny parcel.

This is the latent half of the S40 unit-conversion fix. S40 fixed the seller broadcast path in `ProductForm.tsx` with `toKg()`/`toCm()` helpers and flagged the buyer path as the likely second site. Confirmed by reading the code in S41. **Not yet observed in data** — the one product tested (`6652da96`) stores `unit: cm`, so the bug did not fire. It needs a product saved in inches to demonstrate.

Interacts with B20: weight bounds are the one matcher filter with no graceful-degradation guard, so a fabricated or mis-scaled weight silently drops RFQs out of providers' pools with no error anywhere.
**Where:** `src/api/routes/logistics.routes.ts` ~931–946 (weight and dimensions fallbacks in the buyer handler).
**Fix:** Port the `toKg()`/`toCm()` conversion server-side and share it between both paths — the conversion belongs at the protocol, not in each marketplace's form (principle 9). Replace the `|| 1` fallbacks with an explicit error when a product has no usable logistics data.
**Priority:** High. Silent wrong numbers reaching providers is worse than a visible failure.
**Open decision (S43):** where the conversion lives. Option A: a shared server-side helper used by the buyer path only (small; the seller path keeps trusting the form). Option B: both paths read the product row server-side and the form helpers become redundant (one source of truth, bigger change, touches the seller path). Recommendation: A now, log B.

### B25. Buyer pending endpoint still shows a buyer their expired RFQs
**What:** The provider side is fixed (S42: expired RFQs no longer appear in `/opportunities`). `GET /logistics/quote-requests/buyer/pending` still returns a buyer's expired open RFQs in checkout. Left alone on purpose, because filtering could strand a buyer mid-checkout. Expired rows keep `status = 'open'`; no job closes them.
**Background:** before the S42 fix, `d4cc2d30` expired on 2026-08-01 and was still served to providers on 2026-08-14, while carrying a stale `weight_kg: 1.50` (the product now says 0.5 kg). Read-time filtering was chosen over a scheduled job because a filter has nothing to fail silently.
**Needs:** Pam's decision on what a buyer sees when their RFQ has expired: greyed out with "expired, request again", hidden, or refreshed automatically.
**Where:** `src/api/routes/logistics.routes.ts` (~1038–1099).
**Priority:** Medium. Related: D35, D49.

### B26. Stripe payout pays the seller the whole order total
**What:** `executeVendorPayout` passes `order.total` (product plus logistics) to the seller with 0.5% off. Logistics gets nothing and the second 0.5% is never taken. The Bitcoin path splits correctly. Decision (S44): Stripe must follow the Bitcoin payout.
**Where:** `src/core/layer2-transaction/payment-router.service.ts` (line 135), `src/infrastructure/payment/stripe.adapter.ts` (line 157).
**Fix:** Pay seller and logistics separately, 0.5% off each, using the same split rules as `executeSplitPayoutBTC`. Needs D53 first for live payouts.
**Priority:** High.

### B27. Governance fee changes have no effect, and their limits contradict the fee principle
**What:** `update_protocol_fee` and `update_client_fee` write to `protocol_parameters`. Nothing in `src` reads that table. Orders use `DEFAULT_FEE_CONFIG` (0 and 0). The 0.5% is a hard-coded number in four places. Governance allows a protocol fee of 0 to 10%. Decision (S44): 0.5% and never higher.
**Where:** `src/core/layer6-governance/execution.service.ts` (lines 143 to 200), `layer2-transaction/types.ts`, `order.service.ts`, `bitcoin.service.ts` (lines 334, 510), `payment-router.service.ts`, `stripe.adapter.ts`.
**Fix:** One fee setting read by every payout path. Cap the protocol fee at 0.5% in governance. Decide whether the action is kept (lower only) or removed.
**Priority:** High.

### B28. Marketplace fee is calculated but never collected
**What:** `calculateFees` computes and stores the marketplace fee on the order. No payout deducts it, and `fee.service.ts`, which would distribute it, is a mock that no route calls. Decision (S44): it must be collected.
**Where:** `order.service.ts` (line 450), `fee.service.ts`, payout code.
**Fix:** Deduct at payout, record in the ledger (D51). Needs D50.
**Priority:** High.

### B29. Search loads every match, has no database ranking, and cannot scale
**What:** Matching is `ILIKE '%text%'`. `search()` fetches all matches, runs three more queries per row, scores in JavaScript and paginates last. Search is a launch requirement (S44: Postgres full-text search with proper ranking).
**Where:** `src/core/layer1-catalog/search.service.ts` (lines 25 to 64, 197, 276 to 372); the `product_index` table and its trigger `trigger_sync_product_to_index`.
**Fix:** A `tsvector` column with GIN index, `websearch_to_tsquery` with `ts_rank` and field weights, filtering, vendor join and pagination in one database function. Keep the response shape. Facts checked in the live database (S44): no `search_vector` column; the only text index is on `name` with the English dictionary; the index holds no full description, Incoterm, ships-to or seller country. The trigger `trigger_sync_product_to_index` must be extended too. Use a non-English-specific dictionary.
**Note (S44):** B30's `buildTextSearchFilter()` in `search.service.ts` is the interim safe text filter. Remove it when this replaces the text match.
**Priority:** High, launch blocker.

### B31. Payout routes need only a login, and take the destination from the request
**What:** `POST /api/v1/bitcoin/vendor-payout` and `/split-payout` use `requireAuth`, which accepts any valid token. They take the destination address (and, for split, the amounts) from the request body and check only that the order is `delivered` or `completed`. Neither service function checks that the caller is the seller or that the address belongs to the seller. Not tested. Sandbox and testnet today, so it matters before real funds.
**Where:** `src/api/routes/bitcoin.routes.ts` (lines 205 to 262, 290 to 345), `bitcoin.service.ts` (`executeVendorPayoutBTC`, `executeSplitPayoutBTC`).
**Fix:** Do not expose payout as a route. Run it inside the release step (B32), with the destination taken from the seller's and provider's stored payout details.
**Priority:** High, before any real funds.

### B32. Release, completion and dispute resolution move no money
**What:** `releaseEscrow`, `refundEscrow`, order completion and `executeResolution` only change statuses. Nothing calls `executeVendorPayout`, `executeSplitPayoutBTC` or a refund. Payout happens only if someone calls the routes in B31 by hand.
**Where:** `escrow.service.ts`, `order.routes.ts` (line 505), `dispute.service.ts` (`executeResolution`), `payment-router.service.ts`.
**Fix:** One release step: status change, then split payout, fees (B26, B28), ledger (D51). One refund step per rail. Partial refunds need split logic.
**Priority:** High. Related: B26, B28, B31.

### B33. Auto-release can pay the seller inside the dispute window
**What:** Release time is payment plus 7 days, and the only other condition is `delivered`. Delivered on day 6 means release on day 7, 24 hours into the 72-hour dispute window. The default escrow rules say a 7-day dispute window, the service hard-codes 72 hours, and governance's `update_dispute_window` is read by nothing.
**Where:** `escrow.service.ts` (lines 151 to 180, 206), `layer2-transaction/types.ts` (line 255), `dispute.service.ts` (line 41).
**Fix:** Release at the later of the hold time and delivery plus the dispute window. One dispute-window setting read by both.
**Decided (Pam, S45, 4 Dec 2026):** the buyer's time to dispute is **7 days** by default, which is what the confirmed architecture already says (`payments_and_fees.md`, "The window after delivery": default 7 days, seller may offer 14 or 30, shown to the buyer before paying and saved on the order, buyer's early confirmation releases at once). The code does not match: the dispute service allows 72 hours, the escrow rules say 7 days from payment. **Parked together with D75**, because release is one function there: the fix is to release at the later of the hold time and delivery plus the order's own window, and to make the dispute service read the same setting. The architecture docs are updated when that code changes, not before: their gap list describes today's code correctly. Note: the USD 5,000 / 24-hour wait in `payments_and_fees.md` applies to arbitration rulings, not to the normal release at the end of the window; no amount threshold for normal release is written anywhere.
**Priority:** Medium-High.

### B34. Disputes needing arbitration cannot be resolved, and the seller deadline is not enforced
**What:** `escalateToArbitration` sets status `arbitration`. `resolveDispute` is called only from auto-resolution, and no route exposes it, so an escalated dispute stays open with the escrow frozen. `vendor_response_due_at` is saved and never read, and no scheduler job checks it.
**Where:** `src/core/layer4-trust/dispute.service.ts`, `src/api/routes/dispute.routes.ts`, `src/api/scheduler.ts`.
**Fix:** An arbitrator route (operator in v1) and a job for the 48-hour deadline. Needs Pam's decisions in `docs/architecture/payments_and_fees.md`.
**Priority:** High.

### B35. Governance actions are records only, and votes are not cryptographically verified
**What:** An emergency pause sets `emergency_pause_enabled` and nothing reads it. Treasury withdrawal records an approved movement and makes no transaction. `update_escrow_duration` and `update_dispute_window` write settings nothing reads (see also B27, B33). A vote's `signature` is stored and never checked. A signer is any logged-in account on the council list, so "2 of 3" means two logged-in accounts.
**Where:** `src/core/layer6-governance/execution.service.ts` (lines 143 to 260), `proposal.service.ts` (`submitApproval`), `multisig.service.ts` (`verifySigner`), `src/api/routes/governance.routes.ts`.
**Fix:** Make each action change real behaviour: pause stops order creation, payouts and releases. Verify a signature per vote. Needed for the protocol freeze model.
**Priority:** Medium-High. High once real funds flow.
**Note (S44):** the council threshold stays 2 of 3, signers not yet named, number may grow later. Needed for D62. Until signers are named, Pam is the interim holder of the emergency pause (single point of control, accepted for now). The pause flag must also be read by the order and payout code, which it is not today.

### B37. One-sided ratings are never revealed
**What:** `autoRevealExpiredRatings` reveals a rating after 7 days when only one party has rated. Nothing calls it and no scheduler job runs it.
**Where:** `rating.service.ts` (line 202), `src/api/scheduler.ts`.
**Fix:** Add a scheduler job.
**Priority:** Medium.

---

## 🟡 Deferred or partial

### B39. `getSuggestions` has no caller
**What:** `SearchService.getSuggestions` (autocomplete) is not called from any route or client. B30 hardened its text handling (same normalisation and LIKE escaping), but it remains unused.
**Where:** `src/core/layer1-catalog/search.service.ts` (line 176).
**Fix:** Wire it to a route with the search work (B29 and D54), or remove it.
**Decided (Pam, S45):** delete the method and the call in `scripts/test-layer1.ts`. Autocomplete is rebuilt with the B29 search work. Pre-approved for stage 2 (Pam, S45).
**Priority:** Low.

### B42. `calculateAverageRating` counts only revealed ratings, so a new rating can write 0
**What:** `calculateAverageRating` (`rating.service.ts:301`) builds its average from `getRatingsForUser`, which filters `.not('revealed_at', 'is', null)`. A rating stays unrevealed until both parties rate or 7 days pass, so the rating just submitted is not counted, and a vendor with no revealed ratings has `metrics.average_rating = 0` written over whatever was there. Found while closing B36; not fixed there, because B36 was limited to the cap.
**Where:** `src/core/layer4-trust/rating.service.ts` (`calculateAverageRating`, `getRatingsForUser`).
**Fix:** Decide whether the average should include unrevealed ratings. If yes, read `ratings` directly instead of going through `getRatingsForUser`, which exists to hide unrevealed ratings from callers.
**Order:** built inside B43, not separately.
**Deploy note:** B41 is fixed, so a rating now writes to a real row. For this item that means a vendor with no revealed ratings gets `metrics.average_rating = 0` written. Nothing reads that key (checked S44: the score formula, `VendorBadge` and the identity routes read the camelCase `averageRating`), so there is no visible effect today. The real effect is B43: the `averageRating` that the badge and the formula read is never updated by a rating.
**Decision (Pam, 25 Nov, S44):** the average counts revealed ratings only. That is correct, not a bug: a rating must stay hidden from the other party until both have rated or 7 days pass, and reputation must not leak it. What remains of this item is the 0 written when nothing is revealed and the unused snake_case key; both go away when the average is computed by the formula path (B43).
**Priority:** Low-Medium.

### B43. The rating path writes `score` directly instead of going through the reputation formula
**What:** `updateReputationFromRating` adds `+1` (rating 4 or 5), `0` (rating 3) or `-2` (rating 1 or 2) to the stored score and writes it, instead of recording a reputation event and recalculating with `calculateReputationScore` (base 50, `+2` per completed transaction to a cap of 200, `averageRating` x 20, dispute penalties, then the identity multiplier). It also leaves `transactionsCompleted`, `totalRatings` and `onTimeDeliveryRate` untouched, all of which the formula reads.
**Would a later recalculation overwrite the rating deltas?** Yes, and it would drop the rating entirely rather than merge it. Recalculation happens only in `ReputationService.updateAfterTransaction`, `recordDispute` and `recordVerificationMilestone`; each computes `calculateReputationScore(metrics, identityType)` from scratch and writes the result through `saveReputation` (`reputation.service.ts:390`), replacing `score` and `metrics` wholesale. None of those three methods has a call site in `src/` today (checked S44: the only `ReputationService` method used from a route is `getReputation`, `identity.routes.ts:402` and `:493`), so today nothing recalculates and the delta is all a rating leaves. The moment one of them is wired up, every `+1` / `-2` the rating path wrote is discarded and replaced by formula output computed from metrics the rating path never updated.
**Does `average_rating` in metrics collide with the keys `reputation.service.ts` writes?** Not a collision: different keys, worse result. `ReputationMetrics` is camelCase (`averageRating`, `transactionsCompleted`, ...; `identity.service.ts:368` seeds a row in that shape), and the rating path writes a separate snake_case `metrics.average_rating`. `calculateReputationScore` reads `metrics.averageRating` (`types.ts:317`), so the key the rating path writes is never read by the formula: it is dead data, and the `averageRating` the formula would use stays where it was (0 for a new identity). Two averages now sit in the same `metrics` object and only one of them means anything to the score.
**Where:** `src/core/layer4-trust/rating.service.ts` (`updateReputationFromRating`), `src/core/layer0-identity/reputation.service.ts` (`updateAfterTransaction`, `saveReputation`), `src/core/layer0-identity/types.ts` (`calculateReputationScore`).
**Fix:** Have the rating path record a reputation event and recalculate, or move the whole thing into `ReputationService` and give that a call site. Settle the metrics key spelling in the same change so one average feeds the formula.
**Order:** after the B47 decision and after B37 (see Plan).
**Note (S44):** `VendorBadge` (`rangkai-marketplace/components/products/VendorBadge.tsx:69`) and `identity.routes.ts:416` show `metrics.averageRating`, which no rating updates. Decide this with B42. **Pam decides**: it changes how reputation is computed.
**Decision (Pam, 25 Nov, S44):** a rating is an input to the reputation formula, not a separate score: it goes through `ReputationService` and the formula. It updates reputation when it is **revealed**, not when it is submitted (so the blind between the two parties holds). A **completed transaction** counts when its order completes, independently of rating. Buyers see reputation first (the score and what it is made of, the identity type beside it, "New" for no ratings) and can then open the individual revealed ratings.
**Plan (proposal, to be split into branches before an agent starts; order matters):**
1. B47 decided first, because the first recalculation changes the number buyers see.
2. B37: wire the 7-day auto-reveal into the scheduler, otherwise one-sided ratings are never revealed and never count.
3. A `ReputationService` method that records a `rating` event for a revealed rating and recalculates with the formula (rating only; it must not change the transaction count). Call it when a rating becomes revealed, from `submitRating` and from the auto-reveal job. One event per rating id, so a retry cannot count twice. Remove the +1 / 0 / -2 shortcut.
4. Split the transaction count out of `updateAfterTransaction` and record it at order completion (depends on B32 and on the order-completion path).
5. One key spelling: `averageRating` only; stop writing `average_rating`.
6. A recompute from the stored ratings, orders and disputes, so a missed update (B45) can be repaired.
7. Display (separate branches): the badge and search show the breakdown, the identity type and "New".
**Priority:** Medium-High.

### B45. A reputation failure after a rating is saved returns an error but keeps the rating
**What:** `submitRating` stores the rating (the insert and update on `ratings`) and only then calls `updateReputationFromRating` (`rating.service.ts:120`). Since B41, that call throws when the reputation select or update fails with anything other than "no row". The route passes the error on (`rating.routes.ts:81`, `next(error)`), so the caller sees a failure, but the rating is already saved, and a retry is refused with "has already rated this order". The user is told it failed when it half worked.
**Where:** `src/core/layer4-trust/rating.service.ts` (`submitRating`, about lines 60 to 120), `src/api/routes/rating.routes.ts` (line 81).
**Fix:** Pam decides the behaviour. Options: catch and log the reputation failure and return the saved rating (reputation is retried later); make the two writes one unit (a database function); or make a retry harmless.
**Decision (Pam, 25 Nov, S44):** log and return. The rating counts and stays saved; reputation is recomputed from stored data, so a missed update is repaired later (B43 plan, step 6). Built together with B43.
**Priority:** Low-Medium. Found while reviewing B41; reported, not fixed.

### B47. Reputation starting scores and the 500 maximum disagree with the formula
**What:** A new identity's reputation row is seeded with the trust score (KYC 75, Nostr 35, anonymous 20: `identity.service.ts:43`, `:74` and `:359`, `DEFAULT_TRUST_SCORES`). The formula gives a blank record (base 50, no transactions, no ratings) times the multiplier: KYC 60, Nostr 50, anonymous 40. So the first recalculation moves a new KYC vendor from 75 to 60 and an anonymous one from 20 to 40. Separately, the formula's best possible score is (50 + 200 + 100) x 1.2 = 420 for KYC, so `maxScore` 500 can never be reached by the formula; only the old rating shortcut could pass 420. `actors_and_trust.md` stated both starting numbers.
**Where:** `layer0-identity/types.ts` (`DEFAULT_TRUST_SCORES`, `DEFAULT_REPUTATION_PARAMS`, `calculateReputationScore`), `layer0-identity/identity.service.ts`.
**Fix:** Pam decides. (a) Seed new rows at the formula's blank-record value and drop the separate trust score; or (b) keep the trust score as its own number used for something else, and say what. And decide whether `maxScore` stays 500 (a ceiling the formula does not reach) or becomes 420. Decide before the B43 recalculation is built.
**Decision (Pam, 26 Nov, S44):** seed new rows at the formula's blank-record value (KYC 60, Nostr 50, anonymous 40) and drop the separate 75 / 35 / 20 trust score. `maxScore` stays 500 as a ceiling the formula does not reach, and the docs say the formula's best is 420 for KYC. Built with the B43 plan (identity seeding is human-decision first). `actors_and_trust.md` still lists the old starting scores until it is built.
**Priority:** Medium. Found S44 while explaining reputation; not fixed.

### B50. SIGTERM and SIGINT each run two handlers, and the second kills the graceful shutdown
**What:** `src/api/index.ts` registers `process.on('SIGTERM')` and `process.on('SIGINT')` at import (lines 171 and 172), both calling `shutdown()`: stop the scheduler, `wsManager.shutdown()`, then `httpServer.close()` and `process.exit(0)` from the close callback. The real entry point, `src/api/server.ts` (`npm run start:api`), registers its own `SIGTERM` and `SIGINT` handlers (lines 27 and 32) that log and call `process.exit(0)` immediately. `server.ts` imports `index.ts` on line 12, before those registrations, so index's handler is registered first and Node runs listeners in registration order: the graceful close starts, and the entry point's handler exits the process before the close callback can run. By reading, the "Server closed" log never prints, in-flight requests are cut and WebSocket clients are closed without waiting. Importing the app also leaves a signal handler that can call `process.exit(0)` in a test worker. Not verified at runtime: doing so means sending a signal to a real process, and `server.ts` calls `startServer()`, which starts the scheduler and its database jobs.
**Where:** `src/api/server.ts` (lines 26 to 34), `src/api/index.ts` (lines 159 to 172).
**Fix:** One handler set, in the entry point or in `index.ts`, with the other removed, and the handler waiting for the HTTP server and the WebSocket manager before exiting.
**Decided (Pam, S45):** `index.ts` owns the signal handlers and the ones in `server.ts` are removed. Shutdown waits for running scheduler jobs, the HTTP server and the WebSocket manager, with a 30 second limit. `scheduler.stop()` today only clears the timers and does not wait for a running job. Not on the agent's list.
**Priority:** Low-Medium for now; **before real funds** it matters more, because the entry point's immediate exit can cut a scheduler job (a payout) in the middle of its run. Found S44 while checking that nothing relies on the heartbeat timer to keep the process alive (B49). Reported, not fixed.

### B53. The Next apps do not install reproducibly from a fresh clone
**What:** Three related facts, found while adding the app test runners (B51, S45). (1) `logistics-marketplace/lib/sdk.ts` imports `@rangkai/sdk`, but that app's `package.json` does not declare it; the import resolves only when a repo-root install happens to have the workspace package above it. (2) `packages/sdk` has `main: dist/index.js`, `dist/` is gitignored, and nothing in an install builds it, so a fresh clone has no resolvable SDK until someone runs `npm run build` in `packages/sdk`. (3) `rangkai-marketplace` is a workspace member of the root and also has its own committed `package-lock.json`, so the root lock and the app lock are two sources of truth: with npm 10, a root `npm ci` and an `npm ci` run inside the app folder both read the root lock, and the app lock is used only when that folder is installed outside the repo. Adding jest to the app's `package.json` broke a root `npm ci` until the root lock was updated too, which is how (3) showed up. (4) The `tsc` baselines for both apps (14 and 8) hold only when `packages/sdk` is built; on a fresh clone without that build they are 62 and 19 (measured S45).
**Where:** `logistics-marketplace/package.json`, `packages/sdk/package.json`, root `package.json` (`workspaces`) and `package-lock.json`, `rangkai-marketplace/package-lock.json`.
**Fix:** Pick one lock source for `rangkai-marketplace` (probably the root, since it is a workspace member) and remove the other; declare `@rangkai/sdk` in `logistics-marketplace`; make a fresh clone build the SDK (a root `postinstall`, or a documented first step). The lock source is Pam's decision.
**Priority:** Medium. It is why the logistics smoke test mocks the SDK singleton, and it would break a standalone deploy of either app.

### B54. Both Next apps run `next@14.2.15`, which npm reports as vulnerable
**What:** `npm install` prints "next@14.2.15: This version has a security vulnerability" and links a Next.js security update of December 2025 (seen S45). Which advisory it is, and whether it applies to these apps, is not yet known: the `next` lines of `npm audit` (names and severity) are needed from Pam. The best-known Next 14 advisory, the middleware authorisation bypass CVE-2025-29927 (fixed in 14.2.25), does not apply: neither app has a `middleware` file (checked S45).
**Where:** `rangkai-marketplace/package.json` and `logistics-marketplace/package.json` (`"next": "14.2.15"`, pinned exactly, with `eslint-config-next` at the same version), their locks and the root lock.
**Fix:** Probably the latest 14.2.x patch, not a jump to 15, with `eslint-config-next` moved to match. Do B53 first: an upgrade needs a single lock source.
**Priority:** Medium, before any public deploy. Found S45.

### B55. About 22 tables have row-level security switched off
**What:** Pam's catalogue query (S45) shows `relrowsecurity = false` for `api_keys`, `arbitrators`, `bitcoin_payment_addresses`, `bitcoin_vendor_payouts`, `dispute_events`, `disputes`, `governance_actions`, `governance_approvals`, `governance_proposals`, `governance_signers`, `historical_rates`, `logistics_providers`, `protocol_parameters`, `provider_favorites`, `ratings`, `sanctions_checks`, `sanctions_list`, `shipments`, `shipping_quotes`, `tax_rates`, `tracking_events` and `treasury_movements`. The full grants output (41 tables, one row each) shows `anon` and `authenticated` hold DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE and UPDATE on every public table, so row-level security is the only barrier. (TRUNCATE is not reachable through Supabase's REST API, only over a direct database connection; reading, inserting, updating and deleting are reachable.) For the 22 tables with security off, anyone holding the anon key can therefore read, insert, change and delete rows through the public API. Two matter most: (1) `api_keys`: `auth.middleware.ts` (lines 87 to 115) authenticates a request by looking up the hash of its key in `api_keys` and then trusts that row's `client_id` and `permissions`, so someone who can insert a row there can mint their own API key; (2) `protocol_parameters`, `governance_*`, `treasury_movements`, `disputes`, `bitcoin_*`: readable and writable the same way. `identities` has security on, but its policy "Public identities are viewable by everyone" is `SELECT true` for role `public`, and the table holds `email`, `password_hash` and KYC data (D58), so the anon key reads all of it. Other open policies (all 29 policies reviewed, S45): `product_inquiries` and `product_views` allow anyone to insert (`true`: spam risk); `reputations`, `reputation_proofs` (non-revoked), `product_index` and `products` (active and public) and `quote_requests` (open) are publicly readable, which may be intended. The remaining policies (orders, escrows, payments, refunds, order_status_log) compare `auth.uid()` with a DID and never match, so they deny everyone, which is safe. The five existing functions (`boost_reputation_score`, `increment_product_stat`, `sync_product_to_index`, `update_api_keys_updated_at`, `update_updated_at_column`) are executable by PUBLIC, anon and authenticated (all security invoker, so row-level security still applies to them). The risk is latent, not active: the backend is not affected either way, because every `createClient` call in `src/` uses the service key (confirmed, role `service_role`), which bypasses row-level security. `SUPABASE_ANON_KEY` is required by `src/api/core/config.ts` but is never used in the code. The policies on the tables that do have security on compare `auth.uid()` (a uuid, and `auth.users` is empty) with `did:rangkai:...` text, so they can never match: the API is the real access control.
**Where:** the database (Supabase), `src/api/core/config.ts`, `.env.example`.
**Fix (go-ahead given by Pam, S45; drafted and tested by Claude on a local Postgres, then run on the real database by Pam (see Status); files `supabase/migrations/0002_lock_down_public_schema.sql`, `supabase/tests/0002_lock_down_public_schema.check.sql` (read-only), `supabase/undo/0002_lock_down_public_schema.undo.sql`):  migration `0002` does this, and Pam runs it: switch row-level security on for every table above with no policy (this denies `anon` and `authenticated` and leaves the backend untouched), or revoke the grants; decide whether to remove the unused anon key from the config and rotate it. Claude drafts the SQL, Pam runs it. Commit it as a migration (D73).
**Status (3 Dec 2026):** migration `0002` was run on the real database by Pam. The read-only check (`supabase/tests/0002_lock_down_public_schema.check.sql`) then showed: no table with row-level security off, no table privileges for `anon` or `authenticated`, no function they can execute, and `service_role` still able to read every table and run every function. The anon key can no longer reach `api_keys`, `identities` or any other table. **Known limit:** the check also showed 24 default privileges owned by Supabase's internal role `supabase_admin` in schema `public` (tables, sequences, functions, for `anon` and `authenticated`). Pam tried to remove them (`alter default privileges for role supabase_admin ...`) and Supabase refused with `42501: permission denied to change default privileges`; nothing changed. Decision: do not grant `supabase_admin` to `postgres` to get round it (that would give the everyday SQL-editor role Supabase's internal admin powers). The defaults only apply to objects that `supabase_admin` itself creates; the dashboard and SQL editor create objects as `postgres`, whose defaults 0002 did lock. The check no longer counts `supabase_admin`. Still open: the policies themselves are unchanged (for example `identities` still has "Public identities are viewable by everyone", and `product_inquiries` and `product_views` allow anyone to insert); with the grants gone they cannot be used through the API, but they should be tightened or dropped in the full cleanup (D72) so that restoring a grant by mistake does not reopen them.
**Rule from now on:** every migration that creates a table ends with `alter table <name> enable row level security;`, and `supabase/tests/0002_lock_down_public_schema.check.sql` is re-run after it. New tables get no anon access by default after 0002, so a forgotten line fails closed. The check cannot see roles other than `postgres`: if it still shows default privileges for `supabase_admin`, that needs a separate look.
**Priority:** High, before any public deploy and before real funds. It does not depend on Pollen's work (the backend uses `service_role`), so it can be done before or after it. The anon key is unused by the code and not shipped by the apps, and an attacker also needs the project URL, so the risk is latent; but a leak of the anon key would hand over the API key table. Fix as migration `0002` once Pam gives the go-ahead. Found S45.
**Status (S46):** the dashboard shows every table with row-level security on (migration `0002` did it). Still open: the existing policies. With no table privileges for `anon` and `authenticated` they are inert, but some are probably the old permissive ones from the first schema scripts. Next step: Pam runs the "policies in full" check (`supabase/introspection/introspection_checks.sql`, SQL 157), Claude lists each policy, and Pam decides per table: drop it or rewrite it. The decision changes nothing today; it matters the day anything beyond `service_role` is allowed to read a table.
**Decided (Pam, S47, 14 Dec 2026): drop all 29 (option A),** with three safeguards: (1) the definitions are saved in the repo first (`supabase/undo/0005_drop_policies.undo.sql`); (2) a read-only check afterwards shows row-level security still on for every table, since dropping a policy is not turning row-level security off (`supabase/tests/0005_drop_policies.check.sql`); (3) Pollen reviews Claude's D72 and D73 work before its next item (D87). Migration `supabase/migrations/0005_drop_policies.sql` is written and tried on a local Postgres; it refuses to run if the live policies differ from the saved ones. **Run by Pam on the live database (S47, 14 Dec 2026):** dry run, then for real. The `0005` check (5 of 5) and the `0002` check (6 of 6) passed: no policies left, row-level security on for every table, nothing granted to `anon` or `authenticated`. B55 closes at the S47 close.

### D5. No HS code on products
**What:** Required for international shipping.
**Fix:** Add `hs_code: string` field. v1: free-text required for international products. v2: auto-suggest from product description.
**Priority:** Medium-High — required for international compliance.
**S43 note:** `products.hs_code` exists and the form has an optional free-text field (L12, S32). It is not required for international products, which is what this item asks for. See R6.

### D6. Currency layer absent
**What:** Cart and quotes use ad-hoc currency fields, mostly default to USD. Real B2B export has sellers in MYR, providers quoting in USD, buyers paying in EUR.
**Fix:** Centralize FX. Lock rate at order confirmation, 24-48h validity. Show currency conversions transparently in cart.
**Priority:** Medium — works for testing, breaks at first non-USD real customer.

### D7. Provider rating field exists but isn't populated
**What:** `LogisticsProvider.average_rating` is in the schema but there's no rating-write path post-delivery.
**Fix:** After buyer confirms delivery, prompt for provider rating. Aggregate into `average_rating`.
**Priority:** Medium — needed before "smart pool" ranking is meaningful.

### D8. Estimated quotes (rate cards) not implemented
**What:** Providers should be able to publish standing rate cards as estimates.
**Fix:** New `provider_rate_card` entity. Surface as estimates on product page when no firm quote exists.
**Priority:** Medium.

### D10. Lightning untested
**What:** Lightning is in the architecture but no flow has been built or tested.
**Update S44:** Lightning goes through BTCPay and needs a node. Parked until Pam's hardware allows.
**Priority:** Low until BTC on-chain is solid. See R9.

### D12. No quote refresh / expiry handling
**What:** Quotes have `valid_until` but there's no notification system for expiring quotes.
**Priority:** Low for v1, becomes important once standing quotes are real.

### D13. BIP84 derivation path uses mainnet coin type on testnet
**What:** Hardcoded `m/84'/0'/0'/0/N` regardless of network. Testnet should use `1'` coin type. Addresses work but seed mnemonic won't be standards-compliant for hardware wallet recovery on testnet.
**Where:** `src/core/layer2-transaction/bitcoin.service.ts` line ~146
**Fix:** `const coinType = this.network === bitcoin.networks.testnet ? "1'" : "0'"` then use in path.
**Priority:** Low — doesn't break testing.

### D14. BitcoinService instantiation pattern is inconsistent
**What:** Routes create `new BitcoinService(req.supabase, ...)` per request. Scheduler injects a single instance. Redundant wallet derivation work, cached BTC price not shared.
**Where (checked S44 at `678e8a6`):** `new BitcoinService(` in `src/api/routes/bitcoin.routes.ts` (lines 79, 139, 238, 328), `src/api/routes/order.routes.ts` (749) and `src/core/layer2-transaction/payment-router.service.ts` (43); the scheduler builds its own instance at `src/api/scheduler.ts:176`. Six sites in all, not three.
**Fix:** Singleton or DI pattern — instantiate once at server startup.
**Priority:** Low — performance/cleanliness, not correctness.

### D15. Trust and compliance: later pieces
**What:** The core is done (S37): sanctions endpoints, seeded sanctions list, automatic screening at KYC registration (full text in the archive). Still open: **D15d** operator dashboard for flagged identities (post-v1), **D15e** compliance events for real-time wiring (v1.5), **D15f** public sanctions-list transparency page (v1.5).
**Where:** `src/api/routes/trust.routes.ts`, `src/core/layer4-trust/compliance.service.ts`, `docs/architecture/layers.md` (Layer 4)
**Priority:** Low until v1 ships.

### D16. v2 search federation needs architectural decision (HIGH PRIORITY)
**What:** Buyers on marketplace-Malaysia must find vendors on marketplace-Germany. This is THE feature that makes Rangkai different from any single-marketplace platform. Three architectural options on the table:

1. **Shared protocol-level search index** — every marketplace pushes products to a central Rangkai search service. Pros: best UX, simplest queries. Cons: defeats decentralization.
2. **Federated search queries (Mastodon-style)** — buyer's marketplace queries peer marketplaces in real-time, aggregates results. Pros: each marketplace stays sovereign. Cons: slow, complex caching.
3. **Nostr-publication + Rangkai-owned index** — vendors publish product events as a custom Nostr kind. Rangkai aggregators index those events. Pros: inherits Nostr's federation. Cons: depends on relay stability, indexing complexity.

**Decision context:**
- Nostr's own search is bad — Pam as 3-year user can't find her own past posts
- Rangkai must own the search index quality regardless of underlying transport
- Search excellence is THE product differentiator, not auth or Bitcoin

**Fix:** Pam leads deep conversation in Session 30+ before any work begins.
**Priority:** v2 (before soft launch). Don't shortcut this conversation.

### D17. v2 public Rangkai channels architecture (HIGH PRIORITY)
**What:** Pam pushed back on dropping public community channels to v3. Wants curated Rangkai channels (not generic Nostr) for seller-to-seller advice, buyer reviews, regional/category groups. Pam: *"if users have to just general nostr than I think it's a downfall. it's too centralised. I have been a nostr user for 3 years and even I get annoyed."*
**Fix:** Pam leads deeper conversation in Session 30+ before any work begins. Moderation model, cross-marketplace vs per-marketplace channels, spam handling all need deciding.
**Priority:** v2 (before soft launch). After search federation is designed (D16 has dependencies here).

### D18. v2 Frostr 2-of-3 multisig auth
**What:** "Three keys, any two can sign in." Browser key + marketplace key + recovery service key. Bitkey-style framing for non-technical users.
**Decision context:** Frostr ecosystem is alpha as of 2025-2026. Schema is already forward-compatible — `signing_strategy` column exists with default `single_key`. v2 migration is additive. Wait for Frostr/Pomegranate to reach production readiness.
**Priority:** v2, DEPENDENT on upstream Frostr stability. May slip to v2.5.

### D20. Nostr data load management
**What:** Nostr clients sync large amounts of historical data by default. Pam: *"nostr has large data all the time. even when i run primal my laptop is noisy."*
**Fix:** Scoped subscriptions only (never the general firehose), filtered relays, server-side aggregation, lightweight kind definitions for any Rangkai-specific Nostr usage.
**Priority:** Cross-cutting design concern. Must inform D16 (search federation) and v2 messaging decisions.

### D23. Seller notification: firm quote expired → auto-converted to estimated, seller bears price risk
**What:** When an accepted firm quote's `valid_until` passes, L14 auto-relabels it "estimated" for buyer display (computed at query time from `valid_until`, no schema change). Per Pam (S33): the seller should also get a notice at that moment — both that the conversion happened, and that they now bear the gap between the stale number shown to the buyer and the real logistics cost at fulfillment. A note may be gentler/sufficient rather than a full notification, per Pam's own framing.
**Where:** TBD — no notification system (email, in-app, or otherwise) has surfaced anywhere in the codebase so far.
**Fix:** Depends on whether a notification system already exists. **Open question for Pam: does one exist that I haven't seen yet?** If not, this needs its own minimal system (even just a `notifications` table + unread badge) before this specific reminder can be built.
**Priority:** Low-Medium. Doesn't block L14's display logic — the risk sits quietly on the seller's side either way — but worth not leaving open long, it's a trust issue.

### D28. `ownLogistics` is one checkbox for the whole cart — breaks with 2+ vendors
**What:** `checkout/page.tsx`'s "I'll arrange my own logistics" checkbox is single, cart-wide state. Checkout creates one order per vendor, so a buyer with 2+ vendors in cart has no way to choose seller-shipping for one and own-logistics for another — it's all-or-nothing across every order the checkout submits.
**Where:** `rangkai-marketplace/app/checkout/page.tsx` (single `ownLogistics` state), `lib/api/cart.ts` (`createOrdersFromCart` passes the same `ownLogistics` value to every vendor's order).
**Fix:** Per-vendor `ownLogistics` state (e.g. a `Record<vendorDid, boolean>` instead of a single boolean), checkbox rendered per vendor group in checkout, passed through individually in `createOrderFromCart()` per vendor.
**Note (S44):** the multi-vendor logistics rule is in `logistics.md`: separate by default; one buyer may ask a provider to consolidate orders at the same port (R2).
**Priority:** Low today (all test data is single-vendor), but will silently misbehave the moment real multi-vendor carts are tested — worth fixing before then.

### D30. Cart items carry a hardcoded "Vendor" placeholder name, never populated
**What:** `addToCart()` in `lib/stores/cart.ts` sets `vendorName: 'Vendor'` literally, with a comment noting it was meant to be populated from real vendor data later — that follow-up never happened. Surfaced clearly S33 during multi-vendor cart testing: both vendors' cart/checkout lines read identically as "Vendor," making them indistinguishable without inspecting DIDs directly.
**Where:** `rangkai-marketplace/lib/stores/cart.ts` `addToCart()`.
**Fix:** Blocked on B17 (`sdk.identity.getIdentity` doesn't exist) — real fix is `addToCart()` fetching the vendor's actual display name via identity lookup when an item is added, which needs B17 resolved first. Short-term workaround shipped S33: fall back to a DID-suffix label when `vendorName === 'Vendor'`, so vendors are at least visually distinguishable in the meantime.
**Priority:** Medium — cosmetic today with 2 test vendors, but genuinely confusing at any real scale.

### D34. Opportunities page "Submit quote" button resets on refresh
**What:** The submitted state is local React state, so after a page refresh a provider can submit again. The backend blocks a duplicate while the earlier quote is still pending, but not once it has been accepted or rejected. (The other half of D34, wrong provider loaded, was fixed S36.)
**Where:** `logistics-marketplace/app/opportunities/page.tsx`, `OpportunityCard`.
**Fix:** On load, fetch the provider's pending quotes (`GET /logistics/providers/:id/quotes?status=pending`) and set `quoted = true` for any card whose `product_id` matches.
**Priority:** Low.

### D35. Abandoned checkout leaves open `quote_requests` rows behind
**What:** (The wrong-price half was fixed S36 with the `context` column.) When a buyer abandons checkout, by removing the item, navigating away or never ordering, their open `quote_requests` row is never closed. On the next visit polling finds the old accepted quote and jumps straight to "Shipping confirmed", possibly with stale pricing.
**Where:** checkout page, cart removal, logout, order placement; `quote_requests.status`.
**Fix:** Set `status = 'closed'` on the buyer's open `quote_requests` for a product when its last item leaves the cart, when an order is placed, and at logout. The column already allows `closed` (schema L3: open, closed, expired).
**Priority:** Medium. Related: B25, D49.

### D38. Supabase SQL editor has accumulated ~116 untitled test queries
**What:** The SQL editor has 116 private untitled queries from testing across
sessions. Most are one-off test queries with no lasting value. Hard to find
useful reference queries among the noise.
**Where:** Supabase dashboard SQL editor, private queries.
**Fix:** Review each query, delete pure test queries (one-off selects, data
cleanup runs). Keep only queries that are genuinely reusable (schema
inspection, data integrity checks, cleanup scripts). The cleanup SQLs from
each session's handover are the ones worth keeping — label them by session.
**Priority:** Low. Cosmetic, doesn't affect anything functional.

### D39. Service-layer errors surface as 500 INTERNAL_ERROR instead of 4xx
**What:** Plain `Error` throws from service classes (e.g. `quote.service.ts` "Provider already has a pending quote", "This product already has a seller estimate") reach the API error handler untyped and return as HTTP 500 `INTERNAL_ERROR`. These are client errors (conflict/validation) and should be 4xx with proper codes. Systemic across services — routes that throw `ApiError` directly are fine; only service-layer throws are affected. Noticed S38 during D24 testing.
**Where:** All `src/core/layer*/**.service.ts` throw sites; `src/api/core/errors.ts` / error-handler middleware.
**Fix:** Either typed error classes in the service layer (e.g. `ConflictError`, `ValidationError` mapped to 409/400) or a mapping layer in the error handler. Decide pattern once, apply incrementally.
**Decided (Pam, S45):** typed error classes thrown by services and mapped by the error handler to 409/400. One service at a time, starting with `quote.service.ts`. Money services stay with Pam. Pre-approved for stage 2 for `quote.service.ts` only (Pam, S45); other services need a new approval.
**Priority:** Low-Medium. Cosmetic for dev, but misleading status codes are real API-quality debt for any future marketplace integrating against the protocol.

### D40. `acceptQuote()` infers context from product-level RFQ history, misclassifying seller standing accepts
**What:** `finalContext` in `acceptQuote()` (and the same inference in its guard and reject-competing-quotes logic) checks whether *any* `quote_requests` row exists for the product from a non-vendor requester — not whether *this specific quote* was submitted in response to an RFQ. Once any buyer has ever RFQ'd a product, every subsequent accept on it is stamped `buyer_rfq`, including a seller accepting a pool standing quote. Confirmed live S38: "custom"'s canonical BitHaul standing quote (`8a54f596`) had been misfiled as `buyer_rfq`, hiding the shipping line from the product page. Repaired by hand; the S37 handover's claim that it was `seller_standing` reflected design intent, not DB state.
**Where:** `src/core/layer3-logistics/quote.service.ts` `acceptQuote()` (three inference sites: guard, finalContext, reject-competing).
**Fix:** Stop inferring. Link quotes to their originating request: add nullable `quote_request_id` to `shipping_quotes`, set at submit time when the quote answers an RFQ. Context at accept time = `buyer_rfq` iff `quote_request_id` points to a buyer-created request, else `seller_standing`. Schema change — batch with next migration round.
**Priority:** Medium-High. Same class of bug as D35 and will keep silently mislabeling quotes (and hiding standing-quote display) any time a product has mixed RFQ history — which is every real product eventually.
**S43 note:** D49 builds on this. `quote_request_id` fixes which RFQ a quote answers; D49 adds the destination it covers.

### D41. Estimate-priced orders: no confirmation step, final payment not updated by a later real quote
**What:** A buyer can check out and pay against a seller estimate (L15a wires the estimated price into the order total). No flow exists for the buyer to request a real quote on an estimate-priced order, for the seller/pool to produce one, or for the final payment to be updated to the real amount — and the product page's "seller will confirm before fulfillment" line refers to a confirmation step that doesn't exist in code. Who bears an estimate-vs-actual difference is undefined behaviour. Design intent (Pam, S39): buyer requests the real shipment quote, seller produces it, and it overwrites the final payment.
**Where:** checkout/order flow (`order.service.ts`, `checkout/page.tsx`), quote flow (`quote.service.ts`), product page copy (`app/products/[id]/page.tsx`).
**Fix:** Design session needed — order state for "paid on estimate, awaiting firm quote", the quote-request trigger, and the payment adjustment mechanics (escrow implications included).
**Priority:** Medium-High. Real-money correctness gap; becomes live the first time a real buyer pays an estimated price.

### D42. Buyer reminder to request a real quote when ordering against a seller estimate
**What:** When a buyer orders (or is about to order) against a seller estimate, they should be nudged to request an actual quote from the pool. Transport idea (Pam, S39): Nostr messaging. Depends on D41's flow existing (something to nudge *into*) and relates to D23 (no notification system exists yet — same missing plumbing).
**Where:** TBD — no notification/messaging layer in the codebase yet (see D23).
**Fix:** After D41 defines the request-real-quote flow, add the nudge at order placement (and possibly in the cart when an estimated price is shown). Decide channel: in-app note vs Nostr DM vs both.
**Priority:** Medium. Pairs with D41; don't build separately.

### D44. Seller-side pool control — browse providers, direct-request, opt out of broadcast
**What:** Auto-broadcast on publish is currently the only route from a seller to the logistics pool. A seller has no way to (a) decline to broadcast at all, (b) browse the pool and choose, or (c) approach a specific provider directly — including one they already work with who has signed up.

Decision taken S40, recorded so it is not re-litigated: **auto-broadcast stays the default**, because logistics deserves the chance to pitch and the seller has final say on who ships. But the seller must have all three controls above. The "for now" in "keep broadcast as default for now" is doing real work — the default should be revisited once the pool has real depth.

Framing correction from the same discussion: auto-fire was already the status quo (S39's ProductForm fired it on every DAP/DDP publish), so "manual-only" would have meant *removing* working L12 behaviour, not declining to add something. Also revised: the empty-pool argument for a manual button is weak — an RFQ into an empty pool costs nothing, it just sits open. The button's real value is control and sequencing: a seller who wants real quotes *before* committing to a price gets to ask without publishing first. That justification survives once the pool fills.
**Where:** `rangkai-marketplace/components/vendor/ProductForm.tsx` (opt-out checkbox, manual request button), new seller-facing pool browse page, `GET /api/v1/logistics/providers` (exists, returns routes/modes/incoterms/door flags/weight bounds/service_regions — everything a filter needs), `quote_requests.target_provider_id` (exists, already renders an amber "direct request" badge on the opportunities page from L15d).
**Fix:** Opt-out as an unpersisted create-mode checkbox is ~10 lines; persisting the preference across edits needs a column on `products` and a migration. Browse is mostly a page plus a button setting `target_provider_id` — **but it must not be built until B22 is resolved**, or the browsable list and the matched list will be built from different vocabularies.
**Priority:** Medium. Blocked on B22 for the browse half.

### D45. Quotes do not snapshot the declared basis they were quoted against
**What:** Carriers re-measure at the sort hub or CFS, not at pickup, and issue post-shipment adjustments where declared and measured differ ("dimensional adjustment", "reweigh charge"). Tolerances exist but are carrier-specific and not consistently published. Accurate declarations mean nothing fires — exposure is proportional to how sloppy the declaration is.

Today a quote stores a price with no record of the weight, dimensions, quantity or chargeable weight it was calculated from, so when an adjustment lands there is no way to attribute the variance.
**Where:** `shipping_quotes` / quote creation path.
**Fix:** Snapshot the declared basis (weight, dims, MOQ, chargeable weight) onto the quote at creation. Same shape as D24's rule that a seller bears the difference when real cost exceeds their estimate.
**Priority:** Medium. Becomes important the first time a real shipment is re-measured.

### D46. RFQ payload is insufficient for a provider to actually quote a shipment
**What:** The broadcast carries `product_id`, `origin_country`, `destination_country` (null for global broadcast), `weight_kg`, `dimensions_cm`, `incoterm`, `hs_code`, `insurance_required`, `target_provider_id`. Missing, in priority order:

1. **MOQ / quantity.** Logistics quotes a shipment, not a unit. `formData.pricing.moq` already exists in the form and is simply not forwarded. A 0.7 kg product at MOQ 35 is a 24.5 kg shipment — different mode, different rate per kg, possibly a different provider.
2. **Carton spec and chargeable weight.** Chargeable weight = max(actual, volumetric). Volumetric = (L×W×H cm) ÷ divisor: 5000 courier express, 6000 air freight (IATA), sea LCL prices 1 CBM ≈ 1000 kg. Worked on the real product row (0.7 kg, 30×20×20 cm, MOQ 35): actual 24.5 kg, volume 0.42 CBM, volumetric at /5000 = **84 kg** — 3.4× actual. We currently broadcast the 0.7 and nothing else, i.e. the one number that most understates the job.
3. **Origin city.** Country alone cannot price door pickup — segment A is unquotable.
4. **Declared value.** Drives insurance and customs.
5. **Plain-language category** (fragile, perishable, battery, hazmat). HS technically encodes it, but no provider wants to decode HS to discover they cannot legally carry the goods.

**Explicitly do not build a packing optimiser.** Bin-packing is genuinely hard and a confident wrong answer is worse than none — the seller packs to our plan, the provider re-measures at the depot, the quote breaks. Instead collect the carton spec every manufacturer with an MOQ already has (units per carton, carton dimensions, carton gross weight) and compute cartons, CBM, actual, volumetric and chargeable weight from it. Arithmetic, not optimisation.
**Where:** `quote_requests` (needs `moq` and carton columns), `POST /logistics/quote-requests`, SDK `requestQuote` type, `ProductForm.tsx` broadcast payload, provider opportunities UI.
**Fix:** MOQ first as a vertical slice — column, route, SDK type, then one line in ProductForm. Note the client edit will not compile until the SDK type lands. Carton spec is a larger form change.
**Priority:** High for MOQ. Providers are currently quoting blind on the single most important variable.

### D47. Logistics capability model gaps: no warehousing, no `updated_at`, and Incoterm asked in the wrong language
**What:** Three small things on `logistics_providers`:
- No warehousing / bonded-storage capability field. Pam's land/port/air/storage distinction is otherwise well covered by `modes`, `door_pickup`, `door_delivery` and `routes`, but storage has no representation.
- No `updated_at`, so there is no way to tell when capability data was last touched — which made it impossible to distinguish "stale row" from "registration never collected this" when diagnosing B21.
- `incoterms_supported` is correct as a capability field and should not be removed. Incoterm defines where the logistics job starts and stops and who clears customs: DDP means the carrier clears import customs and fronts duty; DAP means they stop at the door with duty unpaid; FOB means origin-side only. Same two cities, three different jobs, three prices — and DDP requires an importer-of-record capability many carriers lack in the destination country. What is wrong is the *presentation*: it should be asked in operator language ("can you clear import customs and advance duty?") not as a bare Incoterm multi-select. Fold into B21's registration rework.

Also noted, cosmetic: the codebase uses `logistics_providers`, `provider_id`, `ProviderContext` where principle 7 says "logistics", not "provider". Same class as the `/app/vendor/...` migration already flagged under The Four Types of Users.
**Where:** `logistics_providers` schema, `logistics-marketplace/app/auth/register/page.tsx`.
**Priority:** Low-Medium.

### D48. SDK discards response envelope metadata, so the protocol cannot tell a marketplace anything about a request
**What:** `HttpClient.request()` ends with `return (data.data !== undefined ? data.data : data) as T`. Every endpoint's envelope is unwrapped to its `data` field and everything else is thrown away. A marketplace can receive rows; it cannot receive facts *about* the call.

Surfaced by D43, which returns `reused: true|false` alongside `data` to say whether an RFQ was created or refreshed. Visible to curl, invisible to any SDK consumer. Harmless today because the `ProductForm` call site discards the return value entirely — but D44's manual broadcast button needs exactly this to say "we refreshed your existing request" instead of "sent", and the alternative is folding meta into the row shape, which would leave consumers unable to distinguish row fields from metadata.
**Where:** `packages/sdk/src/client.ts`, `request()` return.
**Fix:** Return the envelope, or add a `requestWithMeta()` that does, so existing call sites keep working. Whichever way, it is a shared SDK change and needs a rebuild plus a check of every consuming call site — not a drive-by.
**Decided (Pam, S45):** add `requestWithMeta()`; `request()` and existing call sites stay unchanged. Pre-approved for stage 2 (Pam, S45).
**Priority:** Medium. Blocks D44's button copy; nothing broken until then.

### D49. Quotes carry no destination, and the buyer pending list is scoped by product only
**What:** `shipping_quotes` has no destination or origin column (checked S43; columns: id, order_id, provider_id, method, estimated_days, insurance_included, price_sats, price_fiat, currency, status, valid_until, created_at, product_id, quote_type, context, is_seller_estimate). Per Pam, a logistics quote only makes sense for a destination. Two consequences:
1. `GET /quote-requests/buyer/pending` fetches pending quotes with `.in('product_id', ...)` and nothing else (~1067), so a buyer can be shown quotes written for another buyer's RFQ or for a different destination. This is from reading the code and has not been reproduced.
2. The accepted standing quote (L14) is shown to every buyer, whatever their country.
D40 (link a quote to the RFQ it answers with `quote_request_id`) fixes the first consequence. D49 adds the destination.
**Where:** `shipping_quotes` schema; `src/api/routes/logistics.routes.ts` (~1061–1075 pending, and the `/quotes` submit schema); `quote.service.ts`; product-page quote display (`getAcceptedQuoteForProduct`).
**Fix:** Reproduce first with two buyers on one product. Then add `destination_country` to quotes (required on submit, or inherited from the RFQ it answers), scope the buyer pending query by RFQ (D40), and show a standing quote only to buyers whose country it covers. Seller-set destination lists (R25) depend on this.
**Priority:** High.

### D50. Marketplace registry
**What:** No table records each marketplace with its fee, cap and free-period end date. Needed for B28. Proposed minimum registry fields are in `docs/architecture/actors_and_trust.md`, "Registering a marketplace" (public registry only; legal documents stay with the entrepreneur). Decided (Pam, S44, 20 Nov): public track record only, no bond; anonymous and Nostr operators may open marketplaces, shown by operator type; the registry holds no legal details.
**Fix:** A registry table and API. Decided (Pam, S44): default marketplace fee 2%, limit stays 0 to 5% as in code. Proposal, not agreed: free for the first few months, as a per-marketplace end date. The 8% cap idea is withdrawn.
**Priority:** High.

### D51. Fee ledger and live protocol statistics
**What:** Protocol fee income is not recorded. On Bitcoin it stays in the escrow address. Decision (S44): track income, and how many orders, sellers, buyers and marketplaces the protocol serves, in real time.
**Where:** `bitcoin.service.ts`, new ledger table, existing WebSocket server on `/ws`.
**Fix:** A ledger row for every fee taken (protocol and marketplace, per order, per rail). Live counts pushed over the WebSocket. Each marketplace gets the same live view of its own income and orders (Pam, S44). Sweep fee income out of escrow addresses.
**Priority:** High.

### D52. Search: "ships to" country and Incoterm filter
**What:** Only origin country can be filtered. No filter by delivery country or Incoterm.
**Where:** `search.service.ts` (line 227), `product_index`.
**Priority:** High, part of the launch search.

### D53. Stripe Connect not set up, so card payouts are not live
**What:** The adapter's transfer uses the seller's DID where a Stripe Connect account ID belongs. Failures fall back to a manual payout flag. Also check whether Stripe offers Cash App Pay on the account.
**Where:** `stripe.adapter.ts` (lines 139 to 213).
**Priority:** Medium-High.

### D54. Search: later steps
**What:** Typo tolerance (`pg_trgm`). Multilingual or semantic matching, possibly Supabase `pgvector` with an open-source multilingual model, after a short evaluation of free options. Wire in the Redis cache (`search-cache.service.ts` is written, nothing imports it) if load needs it.
**Priority:** Medium. Real cross-deployment federation stays under D16.

### D55. Anonymous users are not blocked from the logistics pool, and no prohibited-goods list exists
**What:** Rules (S44): logistics is KYC only, and anonymous users arrange their own. Anonymous users follow a published list of dos and don'ts. The code enforces neither.
**Where:** `src/core/layer3-logistics`, `src/api/routes/logistics.routes.ts`, `layer0-identity`.
**Fix:** Check identity type at pool entry. Publish the list and show it at sign-up.
**Priority:** Medium-High.

### D56. A buyer cannot dispute an order that never arrives
**What:** `openDispute` requires status `delivered`. The state machine allows disputes from `confirmed`, `shipped` and others. Non-receipt disputes are therefore only possible on orders marked delivered.
**Where:** `dispute.service.ts` (line 34), `VALID_STATE_TRANSITIONS`.
**Also (S47, D87):** automatic release requires `delivered` too, so an order that is paid and never shipped keeps its escrow held with no date that ends it, and nothing reports an escrow past its release date. Decide both with the path above.
**Fix:** Pam to decide the pre-delivery path and the window after delivery.
**Priority:** Medium-High.

### D58. Identity has drifted from Principle 3
**What:** `operations.md` Principle 3 says identity is cryptographic (secp256k1) and the protocol never holds passwords. The code stores a bcrypt hash of each KYC user's password, identities are UUID-based DIDs, and a Nostr identity cannot authenticate with its key. KYC identities also store personal data in the protocol database (business name, registration number, owner name, address, phone, email, tax ID, document references), which conflicts with "the protocol never holds KYC documents" and with the position that courts deal with the marketplace.
**Where:** `layer0-identity/identity.service.ts` (lines 45 to 70, 235), `src/api/routes/identity.routes.ts`.
**Decision (Pam, S44):** the protocol should not store KYC personal data or password hashes. This is what the Session 28 design intended (marketplace stores the hash and verified business info and calls the protocol with the DID); the code put it in the protocol as a v1 shortcut because there is one marketplace.
**Fix:** The marketplace verifies the password and its own KYC, then signs a short attestation or token. The protocol stores the DID, identity type, public key and a signed "verified by marketplace X" flag. Remove `password_hash` and the KYC personal fields from `identities` (migrate the existing rows to the marketplace). Login for Nostr and anonymous users by key signature (R26). Until then v1 keeps the shortcut, documented. Provider business profiles (address, contacts, insurance) stay, because quotes need them.
**Before v1:** Pam, S44 (20 Nov): the password and KYC storage in the protocol database is a shortcut and must be corrected before v1. A v1 release is blocked until this is done.
**Priority:** Medium, and required before v1.

### D59. KYC verification is a stub
**What:** `verification.service.ts` is empty. `POST /identity/:did/verify` returns "initiated" and changes nothing. Marketplaces have no way to mark an identity verified, though they do KYC under their own country's rules.
**Where:** `layer0-identity/verification.service.ts`, `src/api/routes/identity.routes.ts` (line 433).
**Fix:** An endpoint a marketplace calls to set a verification status and level. Decided (Pam, S44, 20 Nov): until there are about five marketplaces, the people running the protocol check each marketplace owner by hand (onboard, verify, mark verified). Signed attestations between established marketplaces can take over after that.
**Priority:** Medium-High.

### D60. Rebuild disputes to the confirmed model
**What:** Build the dispute model in `docs/architecture/payments_and_fees.md` (confirmed S44): a closed list of grounds (not shipped, not delivered, not as agreed, wrong quantity, damaged in transit); a seller-chosen window of 7, 14 or 30 days after delivery (default 7) saved on the order at checkout; objective grounds decided automatically from tracking; subjective grounds ruled by the marketplace; a 5-day seller response time; a marketplace may not rule on its own orders; each ruling saved with its reason; automatic payout (split, fees taken) after a 24-hour hold (a setting); a public ruling log and a track record per marketplace.
**Where:** `src/core/layer4-trust/dispute.service.ts`, `src/api/routes/dispute.routes.ts`, `escrow.service.ts`, `layer2-transaction/types.ts`, `src/api/scheduler.ts`.
**Fix:** In stages after B31 to B34, which it builds on. It includes D56 (disputes before delivery for non-performance). Also decided (S44): rulings that are large (order of USD 5,000 or more, a governance setting) or overridden by the protocol wait 24 hours before payout, smaller ones release at once; the grace period for "not shipped" and "not delivered" is automatic 3 days, and the seller can request an extension that the buyer must approve extensions are capped at 30 days in total. Anonymous parties: automatic rules only, no person rules. Long-term aim: 99% of disputes automatic, with rules extended from recorded rulings and changed only through governance. **Note after D70 (S45):** the resolve function settles the escrow in the same transaction as the ruling, so the 24-hour wait has no gap to sit in. It needs either a deferred-settlement mode in the SQL function or a scheduler that calls resolve 24 hours later. Decide that inside D60; D70 deliberately left it out.
**Priority:** High.

### D61. Sample approval record linked to bulk orders
**What:** `OrderType` has `sample` and products have a sample option, but nothing links an approved sample to a later bulk order. Decision (S44): keep a record of the approved sample (photos, specification, date) as the benchmark for "not as agreed" disputes.
**Where:** `layer2-transaction/types.ts` (`OrderType`), `layer1-catalog/types.ts` (sample pricing), order and dispute services.
**Priority:** Medium-High. Pam to decide whether v1 or later.

### D62. Freeze model
**What:** Funds can be frozen by the dispute itself (automatic), by a marketplace on its own orders (reason recorded, time-limited), and by the protocol, which may also override a marketplace. The protocol may act only for five justifications: sanctions match, payment fraud, technical emergency (council pause), a marketplace that has not ruled within about 30 days, and a ruling that breaks the rules. Court orders are deliberately not a justification (Pam, S44). A freeze never moves money to the protocol or a third party. Every freeze goes in a public log.
**Where:** `escrow.service.ts`, `dispute.service.ts`, `layer6-governance`, `layer4-trust/compliance.service.ts`.
**Fix:** Justifications 1, 2, 4 and 5 must be automatic rules (the protocol has no people behind it). Needs B35 first.
**Priority:** Medium-High.

### D63. Seller-set advance (deposit)
**What:** A seller-set advance of up to about 30%, released when the seller confirms the order, and only for sellers above a reputation threshold. Confirmed S44 as later, and kept simple.
**Fix:** Needs B42 and B43 first, because the threshold uses the reputation score and the rating path can still write the wrong value: it can overwrite the average with 0 (B42) and it bypasses the formula (B43). B41 (the write reaching no row) is fixed in S44, so the write does land now. Order: B42, then B43.
**Priority:** Low. Later.

### D64. Product visibility states differ from the spec
**What:** The Layer 1 spec has four states (public, restricted, private, paused). The code has `ProductVisibility = 'public' | 'private' | 'unlisted'`, and the index trigger copies only `public` products. Decide the states, then match code, trigger and docs.
**Where:** `layer1-catalog/types.ts`, trigger `trigger_sync_product_to_index`.
**Priority:** Low-Medium.

### D65. Reference client: clean-up and marketplace-entrepreneur tools
**What:** `docs/architecture/ref_client.md` lists the gaps. Marketplace entrepreneurs have no screens for dispute rulings, fee income or categories. The client has dead files (`bitcoin-payment-route.ts`, `bitcoin-status-route.ts`), two API URL variables (`NEXT_PUBLIC_API_URL` and `NEXT_PUBLIC_PROTOCOL_URL`), and a Supabase key in `.env.local.example` that a marketplace should not need. Sign-up must be simple, phone-first and light (Pam, S44).
**Where:** `rangkai-marketplace/app/api/orders/[id]/`, `.env.local.example`, `app/auth/register/page.tsx`.
**Fix:** Remove the dead files, use one variable, simplify sign-up, then add the entrepreneur screens after D50, D51 and D60.
**Priority:** Medium.

---

## 🟢 Roadmap, not v1

### R1. Provider pitches sellers (Scenario 4)
Anti-spam-throttled outreach: providers express interest on listings, seller invites them to quote. Rate-limited direct messages. Unthrottled provider outreach destroys marketplaces (Alibaba's lesson).

### R2. Multi-vendor logistics consolidation
A buyer ordering from 3 sellers in the same origin region — one shipment. Architectural complexity: shipment lifecycle no longer 1:1 with order.

### R3. Reverse logistics financial flow
Returns, damaged shipments, rejected at customs. Who pays the return leg? Touches Layer 4 (disputes) heavily.

### R4. Landed cost API integration
Real-time duty/tax estimates via DHL, FedEx, or Easyship API. Becomes critical once real cross-border buyers complain about surprise duties.

### R5. Commercial invoice auto-generation
For international shipments, formatted per destination country requirements.

### R6. HS code auto-suggest
From product description. ML or rule-based. Becomes important at scale. 
**S40 note:** HS entry is currently unassisted free text on the product form and optional, so the two most recent broadcasts carry `hs_code: null` while older ones carry `6403.99`. Providers are receiving RFQs with no customs classification at all. Pam flagged customs as a genuine pain point for both sides. Interim step short of the ML/rule-based auto-suggest: a category-driven shortlist (footwear → 6403.x) with the full code editable.

### R9. Lightning Network as a payment rail
**What:** BTC on-chain must be solid first (confirmed S29). Lightning solves on-chain's two problems for Rangkai — slow confirmations, high fees on small transactions.

**Original framing (superseded — see below):** Hardware-dependent, requires Pi 4/5 + 1TB SSD + Umbrel/Start9, ~USD 150-220. This was the consumer self-hosted-node framing and isn't the right shape for a hosted protocol backend.

**Researched S35 — LDK (Lightning Dev Kit):** Rust-based modular Lightning library (Rust/Swift/Java-Kotlin/JS-TS-WASM bindings), maintained by the Lightning Dev Kit org (Spiral/Block). Reportedly carries ~25% of Lightning Network volume as of mid-2026 (Cash App, Lightspark, Bitkit, Mutiny, Alby Hub). Not a full node like LND/Core Lightning — you own persistence, chain-data source, and key management; LDK handles the protocol state machine, routing, and on-chain punishment logic correctly underneath.

**Relevant new component — LDK Server:** headless Lightning node daemon (built on LDK-Node + a BDK on-chain wallet) exposing a gRPC API, announced by Spiral at Bitcoin 2026. Designed to run in a containerized backend environment, not a dedicated home appliance — a better architectural fit for Rangkai's hosted Node/TS stack than the Pi/Umbrel plan, since the Node backend could call it via gRPC without embedding Rust directly. **Caveat, straight from the project's own repo:** "APIs are under development, expect breaking changes, not tested for production use" — not something to build against yet.

**Relation to R11:** Lightspark (already under consideration for R11, confirmed Malaysia-viable) is itself built on LDK. So the real decision isn't "LDK vs Lightspark" — it's sovereignty vs convenience at the same architectural layer: Lightspark = managed service, less engineering, vendor dependency; self-run LDK Server = full control, more engineering, fits the "protocol never wants to be the government's chopping board" privacy stance more literally, since no third party ever sees routing.

**Fix / next step:** No action needed now — still not blocking v1. When R9 is actually scheduled, check LDK Server's production-readiness status first; if still pre-production, either wait or fall back to the managed-Lightspark path under R11 rather than the original Pi/Umbrel hardware plan.

**Priority:** v1.5/v2, dependent on B1 shipping first (unchanged). Re-evaluate LDK Server maturity when scheduled — don't build against it today.

### R10. BTCPay Server integration
**Priority upgrade — S29:** Replace Blockstream polling with server-side BTCPay Server webhooks. Code already exists (`btcpay.adapter.ts`, `btcpay.routes.ts`) but not wired in. Blockstream rate limiting blocked Stage 6 during S29 burn scan (~526 requests in minutes hit the 700/hour free tier limit). At production volume (100 active orders polling every 60s = 6,000 req/hour), Blockstream's free tier is completely inadequate. BTCPay webhooks eliminate polling entirely and solve this permanently.

**Was:** Roadmap. **Now:** Target v1.5, immediately after v1 ships and before real payment volume. Do not wait for v2.

**Setup when ready:** Run BTCPay Server (Docker or hosted via Voltage/nodl.it). Create Store, generate API key, add webhook for `InvoiceSettled`/`InvoiceExpired`/`InvoiceInvalid`. Add `BTCPAY_URL`, `BTCPAY_API_KEY`, `BTCPAY_STORE_ID`, `BTCPAY_WEBHOOK_SECRET` to `.env`. Mount `btcpay.routes.ts` in `routes/index.ts`.

### R11. Currency abstraction with Bitcoin settlement ("invisible Bitcoin")
**What:** User sees local currency throughout. Bitcoin settles in background. Buyer pays MYR → BTC → seller receives MYR. Pattern: Strike, CashApp, Bitkey, Block/Lightspark Grid.
**Architecture confirmed S30:** This is the right long-term design. Lightspark Grid runs on Lightning (not yet built — R9). Strike API is a simpler alternative. **Pam checked offline:** Strike does NOT support MYR payout in Malaysia. Lightspark Grid does support Malaysia (confirmed: https://www.lightspark.com/knowledge/instant-payments-malaysia). R11 is v1.5 priority.
**Current state:** v1 escrow holds BTC (on-chain) or USD (Stripe). Seller and logistics receive BTC directly for Bitcoin orders. Currency conversion is manual for v1. This is an explicit known limitation, not an oversight.
**Priority:** v1.5 if Strike/Lightspark supports Malaysia. v2 otherwise. Do not block B1 on this.

### R12. Insurance marketplace
Real insurance with caps, deductibles, exclusions, claims processes.

### R13. Customs broker integration
For non-DDP shipments where buyer needs help with import clearance.

### R14. ESG / sustainability metadata
Carbon footprint per shipping mode, offset options, certifications.

### R15. EU IOSS support for VAT collection
For EU-bound B2C shipments under €150.

### R16. US de minimis policy changes
US eliminating $800 de minimis for some corridors. Surface "expect duties" warnings on US-bound shipments.

### R18. Naming/branding decision: rangkai.store
**What:** Pam owns `rangkai.store`. Four options: (A) protocol=Rangkai + marketplace=Rangkai, rangkai.store = marketplace; (B) marketplace gets a Malay name (Lapak/Pasar/etc.), rangkai.store = protocol docs; (C) subdomains; (D) Bitcoin-themed protocol rename (Aksara, Lintas).
**Fix:** Pam's call. Not blocking technical work. Must resolve before any external launch or public announcement.
**Priority:** Pre-launch only.

### R19. UX channel decision per user type
**What:** Web, native app, PWA, or mix. Marketplace entrepreneurs → desktop web. Buyers → web + PWA. Sellers → PWA (installable, offline). Logistics → native mobile (driver/courier UX).
**Priority:** v2/v3 design consideration. Not blocking v1.

### R21. Two-door shipping-price UI (what is left of the publish gate)
**What:** The incoterm-aware publish gate is done (S39): a KYC seller selling DAP/DDP cannot activate a product without an accepted `seller_standing` quote; EXW/FOB and anonymous sellers are exempt; `require_logistics_quote` is derived from the incoterm. Left to build: an explicit "Request quotes from the logistics pool" button next to the estimate fields; both doors available when creating and when editing a draft (the estimate field is create-only today, which dead-ends a returning drafter); an interim estimate while waiting on pool quotes; gate-message copy that points to both doors; the DAP dropdown note "(most common, what buyers usually expect)"; shorter estimate copy. Drafted S39, never applied or tested. Auto-broadcast stays the default (D44).
**Where:** `rangkai-marketplace/components/vendor/ProductForm.tsx`
**Priority:** Medium. Build order against B21 and D46 is Pam's call.

### R22. Buyer product-detail page "Add to Cart" button is a non-functional placeholder
**What:** Hardcoded `Add to Cart (Coming Soon)` with no click handler on `app/products/[id]/page.tsx`. The listing page's Add to Cart buttons are a separate, working code path. Surfaced S33 during L14 testing — not caused by tonight's work.
**Where:** `rangkai-marketplace/app/products/[id]/page.tsx`
**Fix:** TBD whether L15 (checkout) implicitly covers this or it needs its own pass — check when L15 is scoped.
**Priority:** Not yet triaged — revisit at L15 scoping.

### R23. Consolidated order-level RFQ for multi-product carts (bulk logistics quote)
**What:** When a buyer's cart has 2+ products from the same vendor, each with its own accepted product-level quote (summed as "estimated" per L15 v1), the buyer can opt to request one consolidated quote for the whole bundle instead. Deliberately not a centralized consolidation-warehouse model — stays inside the decentralized logistics pool, broadcasting a bundled RFQ the same way L12 broadcasts single-product RFQs, just scoped to multiple products/one order.

**Algorithm (Pam, S33):**
1. Adding products to cart never silently invalidates an already-accepted per-product quote — it stays intact and usable as-is.
2. At 2+ products from one vendor, show a note offering to request a bulk quote. Opt-in only.
3. Once requested, the existing individual quote(s) are **blocked from completing purchase** — this is a one-way, deliberate action with a real consequence, not a free preview. Checkout stays blocked until a bulk quote comes back and is accepted.
4. UI copy must make the lockout consequence clear before the buyer confirms the request, so no one gets stuck waiting by accident.

**Where:** New backend — order/cart-level RFQ broadcast (variant of L12's `POST /logistics/quote-requests`, currently product-scoped only, needs a bundle-scoped sibling). New frontend — checkout note, request action, purchase-block state tied to request status.
**Priority:** Deferred. Real second feature, scope properly after L15 v1 ships.

### R24. Buyer picks from multiple shipping quotes (sea/air, price vs speed)
**What:** Per Pam (S39): instead of one accepted quote per product, show buyers up to ~5 accepted logistics options (e.g. sea freight cheap/slow vs air fast/expensive) to pick from at product/cart level. Directly conflicts with the current single-accepted-standing-quote model — D29's partial unique index enforces exactly one by design, and product page/cart display assume one. Real architecture change: quote display model, checkout selection, D29 index rescope, provider competition dynamics.
**Fix:** Own design session with Pam before any code. Relates to D35 (context model), D40 (quote_request linkage), and the mode/routes fields on logistics_providers (D2/L4).
**Priority:** v1.5/v2. Genuinely valuable — do not bolt onto v1.

### R25. Destination and provider choice are single-valued where the flow needs several
**What:** Per Pam (S43). Seller side: set a few destinations, or go global and let logistics respond for the destinations they serve (today: one destination or null). Buyer side: pick a fresh logistics quote when the place is covered, or ask the seller for a quote (nothing exists for this), or find their own logistics: aim at one provider, a few, or broadcast (`target_provider_id` takes one today).
**Fix:** Own design session after D49. Pam narrates the buyer flow first.
**Priority:** Roadmap.

### R26. Nostr communications build
**What:** Pam, S44: yes, we build this. Reference: Buzz (`block/buzz`), Apache-2.0. Take: a centralised relay, group rooms for orders and disputes, media storage, search over messages that respects who may read them, a hash-chained audit log for dispute evidence. Buzz has no commerce events, so Rangkai defines its own event kinds for orders, quotes and disputes. Postgres stays the source of truth for v1; Nostr carries identity and communication.
**Where:** `docs/architecture/comms_and_nostr.md` (the S29 rationale is merged into it). Nothing in `src` uses Nostr beyond the identity type.
**Fix:** Break into sub-items after the comms doc is written. Constraints: D17 (public channels), D20 (data load). Decided (Pam, S44, 20 Nov): the protocol runs the relay for now; marketplaces may later run their own small relays.
**Priority:** Roadmap.

### R27. Returns: replacement, credit, partial refund, optional physical return
**What:** B2B norm is replacement, credit or partial refund, with a physical return only for higher-value goods and with the seller's agreement. A ruling should be able to order any of these. See `docs/architecture/logistics.md` (Returns). Criteria decided in outline (Pam, S44, 20 Nov): confirm it is a real problem, find whose fault, the party at fault bears the cost (carrier for shipment faults, seller for seller faults, buyer for buyer faults). See `docs/architecture/payments_and_fees.md`, "Returns and who pays". Open: recovering money from a carrier already paid.
**Where:** Not built. Part of D60.
**Priority:** Roadmap.

### R28. Rating average for small counts
**What:** The formula uses the raw average, so a single 5-star rating gives the full 100-point rating bonus. Later: smooth small counts (for example, count the average only from 3 ratings, or pull it toward a prior).
**Priority:** Roadmap. Found S44.

### D75. Completing an order and releasing its escrow are two separate steps
**What:** `POST /api/v1/orders/:id/complete` calls `completeOrder` (which sets the order `completed` and its `escrow_status` to `released`) and then, in a second call, `EscrowService.releaseEscrow`. If the second call fails, the order says the escrow is released while the escrow row is still `held`. Same pattern as D71 and D70. **The automatic path has the mirror problem:** `EscrowService.processAutoReleases` (run by the scheduler) releases only the escrow row when the hold has ended and the order is `delivered`; the order stays `delivered` with `escrow_status = held` and is never completed, so the two records disagree in the other direction. It also stops at the first failing release and skips the rest. Found S45 by reading the code; not observed in data.
**Where:** `src/api/routes/order.routes.ts` (`POST /:id/complete`), `src/core/layer2-transaction/order.service.ts` (`completeOrder`), `escrow.service.ts` (`releaseEscrow`, `processAutoReleases`), `src/api/scheduler.ts` (line 129).
**Fix (proposed):** a third kind of database function in the same style as D71 and D70 (one transaction: order, escrow, `escrow_log`, `order_status_log`), called with `supabase.rpc`, used by both the buyer's completion and the automatic release. Needs Pam's decision first because it is the normal release path and B33 (when the hold ends) sits next to it. Not on the agent's list.
**Priority:** Medium-High, before real funds. Related: D71, D70, B33.

### D76. `addProofOfDelivery` takes no caller
**What:** `ShipmentService.addProofOfDelivery` also reaches `handleDelivery`, and after D74 that walks a `paid` order three steps. It takes no caller, so B56's provider check does not cover it. No route calls it today (only `scripts/test-layer3.ts:377` and the D68/D74 test), so it is not reachable over HTTP. Found by the agent in S45, accepted by Claude.
**Where:** `src/core/layer3-logistics/tracking.service.ts` (`addProofOfDelivery`), `scripts/test-layer3.ts`.
**Fix:** `addProofOfDelivery(id, proof, actor: ShipmentActor)` with the same `assertProviderMayUpdate` call as `updateStatus`; update the three call sites; tests like B56's. Normal stage-2 work for the agent, and it must be done before anyone adds a proof-of-delivery route.
**Priority:** Medium.

### D77. Status changes lose timestamp microseconds
**What:** `OrderService.updateStatus` reads each timestamp (`paid_at`, `shipped_at` and so on) as a JS `Date` and writes it back, so a value stored with microseconds loses them on any status change. Reasoned from the code, not seen in data. D74 is the first path where a paid order goes through it three times. Only matters if something compares those timestamps exactly (for example escrow release times against `paid_at`).
**Where:** `src/core/layer2-transaction/order.service.ts` (`updateStatus`, `updateOrderInDb`).
**Fix:** write only the columns that change. Look at it together with D70 and D75, which touch the same code.
**Priority:** Low.

### D78. The delivery scan is not atomic
**What:** since D74, `handleDelivery` moves a `paid` order through three `updateStatus` calls, each its own write. If step 2 or 3 fails, the order stays at `confirmed` or `shipped` with a delivered shipment, and a rescan then continues from there (the loop starts from the current status), so it self-heals on the next scan. Same pattern as D70 and D75; the stub has no transactions, so the race with a vendor's own status change is only reasoned about.
**Where:** `src/core/layer3-logistics/tracking.service.ts` (`handleDelivery`).
**Fix:** park it. If it matters, a fourth database function in the style of 0001, 0003 and 0004 (Pam's decision, one item at a time).
**Priority:** Low-Medium.

### D79. Vendor response and escalation are still separate writes
**What:** left as they were by D70. `submitVendorResponse` writes the response, then the `vendor_responded` event, then runs auto-resolution: three steps, so a failure part-way leaves a stored response without its event or without a resolution. `escalateToArbitration` updates the dispute row to `arbitration` and ignores that update's error, so the `escalated` event is the reliable record and the row may not agree. D70 covers opening and resolving only.
**Where:** `src/core/layer4-trust/dispute.service.ts` (`submitVendorResponse`, `escalateToArbitration`).
**Fix:** at least check the update error in `escalateToArbitration` (class A, small). Make the vendor response one database function in the style of 0001, 0003 and 0004 if Pam wants it; fold it into D60 if D60 rebuilds the flow first.
**Priority:** Medium.

### D81. Finish B58: script tokens, the last inline lookup, and the `sub` fallback
**What:** B58 (S46) puts `did` in every token and makes `getUserDid` fall back to `sub` for older tokens. Three things remain. (1) 17 `TokenManager.generateToken` calls in eight `scripts/` files (`diagnose-websocket.ts`, `test-catalog-routes.ts`, `test-governance-routes.ts`, `test-identity-routes.ts`, `test-logistics-routes.ts`, `test-order-routes.ts`, `test-trust-routes.ts`, `test-websocket.ts`) sign only `sub`; they work only because of the fallback (`as any` hides most from the compiler), so they must sign `did` before the fallback goes. (2) `order.routes.ts` line 147 still has its own inline lookup, `(req.user as any)?.did || req.user!.sub`; it should call `getUserDid`. (3) When every token issued before the B58 deploy has expired (the access token lives `JWT_EXPIRY`, 24h in `.env.example`; the refresh token lives `JWT_REFRESH_EXPIRY`, check the deployed value), remove the `sub` fallback in `getUserDid` and in the refresh route (`payload.did ?? payload.sub`). `sub` itself stays: catalog and identity routes compare `req.user?.sub` directly.
**Where:** `scripts/` (eight files), `src/api/routes/order.routes.ts`, `src/api/core/utils.ts`, `src/api/routes/identity.routes.ts`.
**Fix:** parts 1 and 2 now (class A, small); part 3 after the refresh lifetime has passed, with the B58 test that pins the fallback changed to pin the refusal.
**Priority:** Low.

### D82. `scripts/test-new-endpoints.ps1` holds a hardcoded login token
**What:** line 4 of `scripts/test-new-endpoints.ps1` hardcodes a JWT for a KYC identity (`did:rangkai:aeb78760-25ae-4b31-bc87-99e6ec2a5bb7`), issued 2025-12-12 and expired on 2026-01-12 (decoded: iat 2025-12-13T04:23Z, exp 2026-01-12T04:23Z), signed with the local dev secret. It sits in the repo, so the CI secret scan added by D80 has to exclude that one file; every other file is scanned, and the reason is written in the workflow. Found while building D80 and not fixed there, because it is a separate change.
**Where:** `scripts/test-new-endpoints.ps1` line 4; the exclusion in `.github/workflows/ci.yml`.
**Fix:** delete the literal and have the script sign its own token the way the other `scripts/` files do (D81 gives them the `did` claim), then remove the exclusion from the workflow. The token is already dead: every request the script sends carries it as a `Bearer` header and is rejected with 401 today, so the literal has to be replaced before the workflow exclusion can go.
**Priority:** Low.

### D83. `products` takes 13 MB for 8 rows
**What:** the dashboard lists `products` at about 13 MB (estimated) for 8 rows, and `product_index` at 224 kB for 6. A row that size means something large is stored inside it, most likely product images as base64 text in a `jsonb` column (`basic`, `advanced` or `logistics`). Not yet confirmed. Found S46.
**Why it matters:** every product list or search that reads whole rows moves megabytes per product, the database grows fast (the free plan has a size limit), and the backup copies grow with it. It does not break anything today.
**Where:** `products` (database); the code that saves product images (`src/core/layer1-catalog/product.service.ts` is the place to start).
**Pam's note (12 Dec):** products need images (a quote request depends on them), which is probably why the rows are big. **Fix (to decide, Pam):** first confirm with a read-only size query (in `46.md`). Then, in order of effort: (1) limit the file size per image at upload (reject or ask the seller to shrink it); (2) resize and compress images on upload, so the stored copy has a fixed maximum size; (3) store images in Supabase Storage and keep only their URLs in the row, migrating existing rows once. (1) and (2) are code changes the agent can do; (3) is a code and database change that needs a design decision first.
**Priority:** Medium, before real use.

### D84. Test fixtures left in setup tables
**What:** three things were kept on purpose during D72 because tests use them, and must be cleaned or replaced before real funds: (1) `sanctions_list` holds two fake entries, "Specially Designated Nationals Test Entity" (OFAC) and "Test Sanctioned Person" (OFAC); (2) `api_keys` holds one active key, `Test API Key` (prefix `rk_test_abc`, client `test-client-001`); (3) `governance_signers` holds three placeholder signers (`founder`, `tech_lead`, `treasury_manager`) with no linked identity and no public key. Found S46.
**Why it matters:** (1) a real sanctions list should not mix fake and real names (an audit would ask which is which); the effect today is nil. (2) A key with a guessable prefix and a known client id is an open door if its full value is weak; what the key is allowed to do is not yet checked. (3) Multisig approval protects nothing while the signers are names and not real keys: treasury withdrawals and fee changes could be "approved" by anyone who can write a row.
**Fix:** before real funds: remove or flag the two sanctions entries (and make the tests that use them use their own fixtures); delete or rotate the test API key; register the real signers with identity and public key. Check first what `Test API Key` can do (`permissions`, `is_sandbox`).
**Priority:** High, before real funds.

### B57. The logistics portal gate checks `type`, not `verification_status`
**What:** B56 lets a provider act when its identity `type` is `kyc`. A live read on 5 Dec 2026 shows both provider identities are `kyc` with `verification_status = pending`. So "KYC" currently means the identity chose the KYC route, not that it passed. Does the portal need `verified`? Not asked of the agent; it is Pam's call because it can lock real providers out.
**Where:** `src/core/layer3-logistics/tracking.service.ts` (`assertProviderMayUpdate`), the token's `type`, `identities.verification_status`.
**Fix (after Pam decides):** either leave it (type only, as decided for B56) or also require `verified`, with the providers verified first. Test data stays usable if the answer is "type only".
**Direction (Pam, 8 Dec 2026): a manual individual check now, automated step by step later; use every simple automatic check that exists to help the person doing the manual one.** **Checklist accepted for now by Pam (8 Dec 2026);** also study how Shopify, Alibaba and similar global marketplaces onboard companies and logistics providers, and reuse what fits: *every provider:* legal name, government ID with a matching selfie, date of birth, country and address, email and phone confirmed by a code, sanctions and blacklist screening (the compliance service in `layer4-trust` and the `sanctions_checks` table already exist; check what lists it uses). *A company adds:* registration number and certificate checked against the country's company register (for example an open-data lookup), registered address, directors and owners, tax number checked where a public service exists, the company's website and proof the applicant controls it (a code in a DNS record or an email at the company domain, plus the domain's age). *Logistics adds:* insurance certificate and the licences for what it carries (freight forwarder, customs broker, air or sea). Each check is stored as one row in `verification_records` (it already has status, verified by, notes) and a person sets `verification_status = verified` when the list is complete; later each check can be replaced by an automatic one without changing the gate. This is a compliance question: before real funds, a compliance adviser should confirm what each country requires. Claude is not a lawyer.
**Priority:** Medium, before real funds.

### B59. The SDK's `getProvider` returns a wrapper, not the provider
**What:** `GET /api/v1/logistics/providers/:id` answers with `getProviderStats`: `{ provider, active_shipments, completed_shipments, pending_quotes }`. The SDK's `getProvider` declares that it returns a `LogisticsProvider`, so its caller reads `business_name`, `average_rating` and `total_deliveries` one level too high and gets nothing. In the shipping quote selector every quote would show as "Logistics Provider" with no delivery count. Found S47 reviewing D85 by reading the code; not seen running.
**Where:** `packages/sdk/src/modules/logistics.ts` (`getProvider`), `src/api/routes/logistics.routes.ts` (`GET /providers/:id`), `rangkai-marketplace/components/logistics/LogisticsProviderSelector.tsx`.
**Fix:** Make `getProvider` return `.provider`, so it matches its declared type, and leave the endpoint as it is (public API). Add an SDK test with the real response shape. Check that no other caller reads the counts through `getProvider`.
**Priority:** Low-Medium. A buyer choosing a quote cannot tell the providers apart by name.

### D72. Full Supabase database cleanup: test data, hardening and baseline, before real funds
**What:** All current data is assumed to be test data. Pam confirms before anything is deleted. It includes the test order `f0215cb7-3349-40c2-aab8-1631ef0a4e25` and its empty-amount escrow row (B52), which stays until B52 and D71 are fixed and the D71 function has been tested on it. The statistics Pam pasted (`pg_stat_user_tables.n_live_tup`) show 0 rows for every table, yet `escrows` has a row: those numbers are stale, so the inventory must use exact `count(*)`. **Exact counts (Pam, 3 Dec 2026):** api_keys 1, arbitrators 0, bitcoin_payment_addresses 1, bitcoin_vendor_payouts 0, dispute_events 0, disputes 0, escrow_log 0, escrows 1, fee_distributions 0, governance_actions 12, governance_approvals 35, governance_proposals 23, governance_signers 3, historical_rates 3, identities 5, identity_status_log 0, logistics_performance 0, logistics_providers 2, milestones 0, order_status_log 9, orders 9, payments 0, product_index 6, product_inquiries 0, product_views 0, products 8, protocol_parameters 7, provider_favorites 0, quote_requests 12, ratings 0, refunds 0, reputation_proofs 0, reputations 5, sanctions_checks 3, sanctions_list 9, shipments 0, shipping_quotes 10, tax_rates 1, tracking_events 0, treasury_movements 6, verification_records 0. **Open for Pam:** the keep-list per table group. Likely keep (reference data or access): api_keys, protocol_parameters, sanctions_list, tax_rates, historical_rates, logistics_providers, governance_signers.
**Where:** the database (Supabase, run in its SQL editor). Found S45.
**Scope (Pam, S45):** a full cleanup of the Supabase database, not only deleting test rows. It covers the test data below, B55 (row-level security and grants), D73 (schema baseline in the repo), and a review of unused tables and indexes. Timing: after Pollen's current batch (D71/B52, D68, D69) is merged. The introspection queries are kept as a file in the repo (`supabase/introspection/`) rather than as dashboard snippets; Claude writes the file.
**Fix (decided, Pam, S45):** (1) Inventory, read-only: exact row counts per table, `created_at` ranges, identities by type. (2) Keep-list from Pam: any rows she wants to keep, such as her own accounts and reference data (categories, HS codes, logistics providers). (3) Backup first: `create schema backup_2026_12;` then `create table backup_2026_12.<table> as select * from public.<table>;` for every table to be touched, or a dashboard export if backups are available. (4) Delete script drafted by Claude in foreign-key order from the constraint output, inside `begin; ... ; select <counts>;`; Pam reads the counts and runs `commit` or `rollback`. No `truncate ... cascade`. Schema, indexes and functions are never touched. Note for the script: the Supabase SQL editor shows at most 100 rows, and the constraints output was cut off at that limit, so an earlier version of this item wrongly said `disputes` and `dispute_events` have no primary key. They do (`disputes_pkey`, `dispute_events_pkey` appear in the indexes output). The foreign keys are now known (40, S45): `disputes.order_id` and `ratings.order_id` reference `orders` with RESTRICT, so orders cannot be deleted while a dispute or rating points at them; `orders.buyer_did` and `vendor_did` reference `identities` with RESTRICT; `shipping_quotes.provider_id`, `shipments.provider_id` and `shipments.quote_id` are RESTRICT; `governance_actions.proposal_id` is RESTRICT; `orders.logistics_quote_id`, `treasury_movements.proposal_id` and `sanctions_checks.matched_entity_id` have no delete rule (they block). Orders and shipping quotes also point at each other. Draft order of deletes: set `orders.logistics_quote_id` to null; `ratings`, `disputes` (cascades `dispute_events`); `bitcoin_vendor_payouts`, `bitcoin_payment_addresses` (no foreign key, so they are never cascaded); `shipments` (cascades `tracking_events`); `orders` (cascades `order_status_log`, `payments`, `escrows` and `escrow_log`, `refunds`, `fee_distributions`, `milestones`, and the order's quotes); remaining `shipping_quotes`, `quote_requests`, `provider_favorites`; `products` (cascades `product_index`, views, inquiries); `governance_actions`, `treasury_movements`, then `governance_proposals` (cascades approvals); `sanctions_checks` before any `sanctions_list` delete; `identities` last (cascades reputations, proofs, verification records, status log, logistics performance). Tables with no foreign key (`api_keys`, `arbitrators`, `historical_rates`, `protocol_parameters`, `tax_rates`, and others) are deleted explicitly if at all. The script is written after Pam's keep-list. (5) Afterwards: re-run the counts and record the date and state here. Separately, Pam cleans up the untitled SQL queries in the Supabase dashboard (D38).
**Priority:** High, before real funds.
**Inventory (S45, 8 Dec 2026):** Pam exported every SQL snippet she has run in the dashboard (170 snippets, 7,291 lines) and pushed it as `supabase/inventory/sql_snippets_raw.md` (`c6783b2`). It is raw: the export escaped underscores and added `&#x20;` codes, it holds the original schema scripts (SQL 1 to 6, 15), ad-hoc queries, destructive snippets (truncate and purge: never run), and copies of migrations 0001 to 0004. **Plan for S46:** (1) clean the formatting with a script; (2) label each of the 170 as keep (becomes a schema or introspection file), add (missing from the repo: D73), or remove (one-off); (3) Pam reviews the labels and gives the keep-list for the test data; (4) backup; (5) delete script in foreign-key order; (6) policies tightened. Nothing is deleted or run before Pam has seen the labels. The test emails in the inventory are development accounts and are also in the architecture docs (Pam, 8 Dec).
**Label format and rules for the cleanup (Pam, 9 Dec 2026):** Claude cannot run anything on Supabase; Pam runs every query in the SQL editor and pastes the output. Every snippet in the inventory gets this header, and the same header goes on every SQL file that is kept:
```
-- Title:    <short name>
-- Purpose:  <one line: what it does and why it exists>
-- Origin:   <session it was written in, for example S45, or "unknown">
-- In repo:  <path in GitHub, or "no">
-- Kind:     schema | migration | test | read-only check | one-off | destructive
-- Verdict:  keep | add to repo | remove
```
Destructive snippets also carry `-- DO NOT RUN without a backup`. **Test-data keep-list:** Claude proposes it and Pam corrects it. Default proposal: keep Pam's test accounts (the buyer and vendor logins, and the BitHaul logistics account) with their products and provider rows; keep test order `f0215cb7-3349-40c2-aab8-1631ef0a4e25` because the manual tests for functions 2 and 3 copy it; keep every setup table whole (rates, protocol parameters, arbitrators, governance signers); delete the rest (other orders, payments, escrows, disputes, shipments, bitcoin addresses, old test identities). The row counts per table come from read-only queries Pam runs.
**Status (S46, 11 to 12 Dec 2026):** the inventory was cleaned, labelled (every snippet) and shown to Pam before anything ran: 23 kept, 19 moved into the repo, 128 removed (`b8d0fe0`; `supabase/README.md` records the revisions and where every old "SQL n" went, `951453b`). Keep-list agreed by Pam: the four working test accounts (the SatsFleet Express test account was deleted: no email, unused), all 8 products, the two paid test orders `f0215cb7` and `e1016ba3` with their escrows, BitHaul's and the seller-estimate standing quotes (5), and every setup table. The four empty tables `arbitrators`, `milestones`, `product_inquiries` and `product_views` are kept (Pam; the repo code never names them, so this is a later decision). Pam ran, in the SQL editor as the `postgres` role: `supabase/cleanup/d72_01_backup.sql` (15 tables copied into schema `backup_2026_12`; live and backup counts matched on every table), then `d72_02_delete_test_data.sql` and `d72_03_sanctions_remove_two.sql`, each as a dry run first and then for real. Claude tested the scripts on a local Postgres loaded with the live schema and Pam's row counts before Pam saw them. The dry run of step 2 reported: 0 bitcoin addresses, 7 order-status-log rows, 0 escrows, 7 orders, 5 shipping quotes, 12 quote requests, 35 governance approvals, 12 actions, 6 treasury movements, 23 proposals, 1 provider, 1 reputation, 1 identity. Step 3 removed Islamic State of Iraq and Muammar Gaddafi Estate from `sanctions_list` (leaving 7). The real runs returned "Success" with no errors. **Checked (12 Dec 2026):** Pam re-ran the exact-count query and every table matches what was expected: orders 2, escrows 2, order_status_log 3, shipping_quotes 5, quote_requests 0, all governance test tables 0, governance_signers 3, protocol_parameters 7, sanctions_list 7, identities 4, reputations 4, logistics_providers 1, products 8, product_index 6, api_keys 1, tax_rates 1, historical_rates 3, bitcoin_payment_addresses 1 (belongs to a kept order). **Still open:** drop the backup schema `backup_2026_12` on or after **12 Jan 2027** (Pam's date, a month after the cleanup; it holds copies of the identity rows, including password hashes), policies (B55), the schema baseline (D73), D83, D84, and the later decision on the four empty tables.

### D73. The database schema is not in the repo
**What:** The repo has no SQL files. The schema, including the functions `boost_reputation_score`, `increment_product_stat`, `sync_product_to_index`, `update_api_keys_updated_at` and `update_updated_at_column`, exists only in Supabase. Nobody can rebuild the database from the repo, review a schema change in a patch, or tell what changed. Found S45.
**Where:** the whole database; the repo has no `supabase/` folder.
**Fix (decided, Pam, S45):** every function and schema change from now on is committed as `supabase/migrations/NNNN_name.sql` (the first is `0001_mark_order_paid_with_escrow.sql`; the Supabase command line expects timestamped names, so rename if it is ever adopted). Also a baseline schema: `supabase db dump` if Docker is installed, otherwise reconstructed from introspection output and labelled "reconstructed". So far Pam has pasted columns for six tables, constraints for all, triggers, security flags, policies, function names and row estimates; the baseline also needs columns for every table, indexes, grants and function definitions. **Limit:** the Supabase SQL editor returns at most 100 rows, which truncated the constraints, grants and indexes outputs. Baseline queries must be split (by table, by constraint type) or aggregated to one row per table.
**Priority:** Medium-High.
**Progress (S46):** the 170-snippet inventory is cleaned and mapped (`supabase/README.md`); `supabase/introspection/introspection_checks.sql` holds 17 read-only checks; `supabase/baseline/schema_export_2026-12-12.sql` holds the tables as Supabase reports them (not runnable). Pam also pasted the function list, the trigger list and the index list from the dashboard: **8 functions** (only `mark_order_paid_with_escrow`, `open_dispute_with_escrow` and `resolve_dispute_with_escrow` are in the repo; `boost_reputation_score`, `increment_product_stat`, `sync_product_to_index`, `update_api_keys_updated_at` and `update_updated_at_column` are not), **5 triggers** (`api_keys_updated_at_trigger`, `trigger_sync_product_to_index` on products after insert and update, and three `updated_at` triggers on identities, orders and products), and the full index list, including `one_accepted_standing_quote_per_product`. **Still needed:** the definitions of those five functions and five triggers, the policies and the grants, as read-only output from Pam (queries are in `46.md`); then Claude writes the baseline files marked "reconstructed".
**Status (S47, 13 Dec 2026):** done once committed. Pam ran the nine queries and `supabase/baseline/0000_reconstructed_baseline.sql` was built from them and tried on a local Postgres (see Rev 3 in `supabase/README.md`, including what it leaves out). From here on, every schema change is a numbered migration. Move to the archive at the S47 close.

### D85. No logistics provider DID reaches the order timeline
**What:** D66 names a status change by comparing `changed_by` with the order's buyer, vendor and `logisticsProviderId`. For an order placed in the app the third comparison never matches, and no logistics provider's DID can reach `order_status_log` today: `orders.logistics_provider_id` is written only by `markAsShipped`, and both app callers pass a tracking number and nothing else (`components/orders/OrderActions.tsx:69`, `app/vendor/orders/page.tsx:105`), so the column stays null for every app order; and the one route that would log a provider's own DID, `POST /orders/:id/deliver`, allows the provider branch only when `logistics_provider_id` equals the caller's DID (`src/api/routes/order.routes.ts:461`), which a null column never satisfies. So the timeline will say "Logistics provider" only if something else fills that column, and a provider whose delivery did land in the log would show as a shortened DID. Found while fixing D66, S47.
**Where:** `rangkai-marketplace/lib/utils/order-actor.ts` and `app/orders/[id]/page.tsx` (the comparison), `orders.logistics_provider_id` written in `src/core/layer2-transaction/order.service.ts` (`markAsShipped`), read in `src/api/routes/order.routes.ts`.
**Fix:** Give the page the provider's DID when it has the shipment: it already calls `sdk.logistics.getShipmentByOrder`, and the provider's row carries `identity_did`, so the comparison can add that DID with no protocol change. Note that `sdk.logistics.getProvider` does not return the row itself: the endpoint answers `{ provider, active_shipments, ... }`, so the DID is at `.provider.identity_did` until B59 is fixed. At the source, the vendor's ship action should send the accepted quote's provider DID so `logistics_provider_id` is filled when the column is meant to hold it, which is also what the deliver route's provider branch reads. Not done under D66, whose decision names the three order fields only.
**Priority:** Low. Cosmetic; it decides one label.

### D86. Eleven indexes duplicate a unique index
**What:** These plain indexes cover the same single column as a unique constraint's index, so they cost writes and space and add nothing: `idx_api_keys_key_hash`, `idx_bitcoin_addresses_order`, `idx_escrows_order_id`, `idx_fee_distributions_order_id`, `idx_identities_did`, `idx_orders_order_number`, `idx_parameters_name`, `idx_ratings_order`, `idx_reputations_vendor_did`, `idx_shipments_order`, `idx_shipments_tracking`. Found in the D73 query results, S47.
**Where:** the live database; `supabase/baseline/0000_reconstructed_baseline.sql` reproduces them.
**Fix:** A migration that drops the eleven. Re-check each pair just before writing it.
**Priority:** Low. Nothing is wrong at today's size.

### B60. The marketplace ID is taken from the request, not from the API key
**What:** an API key records its marketplace (`api_keys.client_id`), and `authenticateApiKey` puts it on `req.clientId`, but no route reads it. The `clientId` on sign-up, product and order is whatever the request body says, so any caller can label a row as any marketplace's. Fees are attributed by that ID (`fee.service.ts`, today only a log line). Found S47.
**Where:** `src/api/middleware/auth.middleware.ts`, `identity.routes.ts` (register, and the tokens it signs), `catalog.routes.ts` and `order.routes.ts` (create).
**Fix (Pam, S47):** read `req.clientId` and reject a body whose `clientId` differs, with a test that sends a different `clientId` and expects the request to fail. It touches sign-up, product and order routes and the auth path, so it is treated like B58: named exception, and the second reviewer reads every line.
**Open, to settle before building (Claude, S47):** the check above acts only on requests made with an API key, and today none of the three writes is made that way. Sign-up has no authentication at all, the apps send a login token and no key, and product and order creation need a logged-in user, so a key alone is refused. The login token's `clientId` comes from the sign-up body. So the design has to say how sign-up proves which marketplace it came from (most likely: the marketplace's server sends its key), and have product and order take the ID from the token. No code issues API keys yet; that belongs with the registry (D50).
**Priority:** High. Before marketplace fees are collected (D50, D51) and before any real marketplace gets an API key.

### B61. A Nostr identity is marked verified without proof of the key
**What:** registration accepts the Nostr data as given and sets the status to `verified`; no signature is checked. Found by Pollen, confirmed by Claude, S47.
**Where:** `identity.routes.ts` (register), `identity.service.ts` (`getInitialVerificationStatus`).
**Fix:** require a signed challenge before marking the identity verified. Related: D58.
**Priority:** High, before any public deploy.

### B62. New identities can sell and order at once
**What:** anonymous and Nostr registration is open and returns permission to list products and place orders, with no value or volume limit by identity type. The order routes check only that there is a login, not the order permission. Found by Pollen, confirmed by Claude, S47.
**Where:** `identity.routes.ts`, `order.routes.ts`.
**Fix:** Pam to decide what an unproven identity may do (for example buy but not sell, or limits), then enforce it. Related: D55.
**Priority:** Medium-High.

### B63. One request limit for every route, and no proxy setting
**What:** a single limiter (default 100 requests an hour) covers the whole API; the stricter and looser limiters are unused. `trust proxy` is not set, so behind a proxy all callers share one allowance. Found by Pollen, confirmed by Claude, S47.
**Where:** `src/api/index.ts`, `ratelimit.middleware.ts`.
**Fix:** set `trust proxy` for the real hosting, and give the money and sign-up routes their own limits.
**Priority:** High, before any public deploy.

### B64. Order completion accepts a user ID that is a plain word
**What:** the route that completes an order lets through a caller whose ID is the word used for automatic actions. Registration cannot produce such an ID, but the check does not belong in a public route. Found by Pollen, confirmed by Claude, S47.
**Where:** `order.routes.ts` (`POST /:id/complete`).
**Fix:** remove the exception; automatic release calls the service directly. Do with D75.
**Priority:** Low-Medium.

### D88. The `payments` table is never written
**What:** the only code that writes `payments` has no caller, so the table stays empty for every order and cannot be used to reconcile money. `executeVendorPayout` writes to `vendor_payouts`, which does not exist (the table is `bitcoin_vendor_payouts`); it has no caller either. Found by Pollen, confirmed by Claude, S47.
**Where:** `payment.service.ts`, `payment-router.service.ts`.
**Fix:** decide whether payments are recorded (then write the row in the same database step as the escrow) or remove the table and the dead code.
**Priority:** Medium, before real funds.

### D89. The database tests cannot be repeated from the repo alone
**What:** the function tests copy one live test order, so on a database built from the baseline they stop at "test order not found", and the results of the nine D73 queries are not in the repo. Found by Pollen, S47.
**Where:** `supabase/tests/`, `supabase/introspection/`.
**Fix:** add a small test fixture script, and commit the query results (definitions only, no rows) if Pam agrees.
**Priority:** Low-Medium.

### D87. Pollen second-reviews Claude's D72 and D73 work
**What:** the D72 cleanup scripts and the D73 baseline were written by Claude and run or committed by Pam without a second reader. Pam (S47): Pollen reviews them before it continues with its other items.
**Where:** `supabase/cleanup/d72_01..03`, `supabase/README.md` (revisions), `supabase/baseline/0000_reconstructed_baseline.sql`, `supabase/introspection/d73_*.sql`, and the B55 files `supabase/migrations/0005_drop_policies.sql`, `undo/0005_drop_policies.undo.sql`, `tests/0005_drop_policies.check.sql`.
**Fix:** a written report, no patch. No access to the live database and no service key; anything that needs the live database is written as a read-only query for Pam. To check: build the baseline on a local Postgres with stand-ins for Supabase's roles and `auth` functions; compare it with `baseline/schema_export_2026-12-12.sql`, which came from the dashboard independently; say what the baseline and the nine queries leave out; try `0005`, its check and its undo there; read the D72 scripts for anything the backup missed or a delete that reached further than intended (they have already run); and check the counts in the README against the scripts.
**Priority:** Next for Pollen, before D76, D79 and D82.
**Result (S47, 14 Dec 2026):** report delivered and read by Claude. The baseline builds and matches the dashboard export; the saved policies match the live ones; `0005`, its check and its undo behaved. Live is PostgreSQL 17.6 and `service_role` bypasses row-level security (Pam's queries), now part of the `0005` check. The D72 delete script did not back up or count every table a cascade could reach (Claude's miss); Pam's exact counts of 3 Dec show 0 rows in `payments`, `refunds`, `fee_distributions`, `milestones`, `shipments` and `tracking_events`, so nothing was lost there. The June test order has no `paid` history row because the B52 route wrote the order directly. No database change needed for the `pg_stat_statements` views in schema `extensions`: PostgreSQL hides other users' SQL text from a role without `pg_read_all_stats`. The `supabase_admin` defaults are the known limit (`troubleshooting.md`). Follow-ups: B61 to B64, D88, D89, and a note on D56.

**END OF OPEN TECH DEBT**