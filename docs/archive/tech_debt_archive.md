# Tech Debt Archive

**Closed and superseded items, moved here in S43. Never edited, never deleted.**
Open items live in `TECH_DEBT.md`. When an item is fixed, copy its block here, add `✅ Fixed S<N>`, and remove it from `TECH_DEBT.md`.

Three parts: (1) items that are fully closed or rejected; (2) the pre-S43 original text of items that stay open in `TECH_DEBT.md` in a shorter, current form; (3) the old Process notes.

---

## Part 1: Closed items, original text

### B2. Login flow is missing
**Status:** ✅ Fixed S29. Real login page built. `POST /api/v1/identity/login` endpoint added. bcrypt password verification working. Vendors persist across sessions. 33-ghost-vendor problem resolved.

### B3. Sessions expire on server restart
**What:** Tokens are in localStorage but there's no refresh logic on the rangkai-marketplace side. The logistics-marketplace `ProviderContext` does have refresh — that's the pattern to copy.
**Where:** `rangkai-marketplace/lib/contexts/AuthContext.tsx`
**Fix:** Mirror `logistics-marketplace/lib/contexts/ProviderContext.tsx` — JWT-aware refresh scheduling, refresh-token storage, automatic re-auth on 401.
**Priority:** High. Annoying during dev, broken in production.
**Status:** ✅ Fixed S37. `scheduleTokenRefresh()` in `AuthContext.tsx` now decodes JWT `exp` claim to calculate actual time remaining, matching the pattern in `ProviderContext.tsx`. Confirmed: API server restart no longer kicks logged-in users out on page refresh.

### B5. Dashboard data fails to load on fresh provider account
**What:** "Failed to load dashboard data" banner on `logistics-marketplace/app/dashboard/page.tsx` for a brand-new provider with no quotes/shipments.
**Where:** `logistics-marketplace/app/dashboard/page.tsx` `loadDashboardData()`
**Fix:** Check API server logs for failing endpoint. Likely empty-array vs null vs error response mismatch.
**Priority:** Low.
**Status:** ✅ Fixed S34. Root cause: `searchProviders({ identity_did: did })` — `identity_did` is not a supported filter in the backend schema, so it was silently ignored and `providers[0]` returned SatsFleet. Fixed by client-side `.find(p => p.identity_did === did)` after fetching all providers. Real fix (GET /logistics/providers/me endpoint) tracked as D34.

### B6. Two leftover register-page artifacts
**Status:** ✅ Fixed S28. Logistics provider register page no longer bypasses `ProviderContext.login()`.

### B7. `/register` vs `/auth/register` redirects
**Status:** ✅ Fixed S28. Four files updated to correct path.

### B8. ProviderHeader visible only on /dashboard
**Status:** ✅ Fixed S28. `ConditionalHeader` added to root layout.

### B9. Four route files exist but aren't mounted in routes/index.ts
**What:** `bitcoin.routes.ts`, `btcpay.routes.ts`, `stripe.routes.ts`, and `trust.routes.ts` existed as files but were not mounted. Bitcoin route added S28. Stripe and BTCPay are mounted directly in `server.ts` as webhooks (correct — webhooks need raw body parsing). Trust is the only legitimate gap, deferred as D15.
**Status:** ✅ Fully resolved S37. Bitcoin mounted S28. Stripe/BTCPay confirmed correct in server.ts S28. Trust routes built and mounted S37 (see D15a) — all four route files now accounted for.

### B10. Bitcoin auto-confirms on burned derivation indexes
**Status:** ✅ Fixed S29. `getNextDerivationIndex()` now scans for burned addresses via Blockstream before assigning. `isAddressBurned()` and `storeBurnedPlaceholder()` added. Fresh mnemonic generated — `abandon abandon...` replaced. `BITCOIN_START_INDEX=0`. Confirmed working in Stage 6 end-to-end test S29.

### B11. Marketplace register page collected passwords but threw them away
**Status:** ✅ Fixed S29. `auth.ts` now sends `email` and `password` as top-level fields. `identity.routes.ts` Zod schema updated to accept them. `identity.service.ts` bcrypt-hashes password and stores in `password_hash` column.

### B12. Blockstream 429 not handled gracefully
**What:** When Blockstream returns HTTP 429 (Too Many Requests), `checkPaymentStatus()` in `bitcoin.service.ts` throws an unhandled error that propagates as a 500. During Stage 6 testing in S29, the burn scan made ~526 requests and hit Blockstream's 700 req/hour limit, causing all subsequent payment checks to 500 until the rate limit reset. The rate limit eventually cleared and Stage 6 completed successfully, but the 500 errors are noisy and confusing.
**Where:** `src/core/layer2-transaction/bitcoin.service.ts` — `checkPaymentStatus()` catch block.
**Fix:** Catch 429 specifically, return a "not yet confirmed" result, and let the scheduler retry on the next poll cycle:
```typescript
} catch (error: any) {
  if (error?.response?.status === 429) {
    console.warn('[Bitcoin] Blockstream rate limited (429). Will retry next poll cycle.');
    return {
      address,
      confirmed: false,
      confirmations: 0,
      amountReceived: 0
    };
  }
  console.error('Error checking Bitcoin payment:', error);
  throw new Error('Failed to check payment status');
}
```
**Priority:** High. Small fix (~15 min). Do at start of Session 30 before B1 work begins.
**Note:** This makes the symptom graceful but doesn't fix the underlying dependency on Blockstream's free tier. See R10 (BTCPay Server) for the real fix at production volume.
**Status:** ✅ Fixed S30. Catch block updated to return graceful "not yet confirmed" result on 429. Committed and pushed to GitHub.

### B13. Logistics marketplace registration has no email/password fields
**What:** `logistics-marketplace/app/auth/register` has no email or password fields. Logistics providers register via Nostr/anon key only and cannot log back in after session ends.
**Where:** `logistics-marketplace/app/auth/register/page.tsx` (or equivalent)
**Fix:** Add email and password fields matching seller register pattern (B11, fixed S29). Wire to `POST /api/v1/identity/register` with `clientId: 'logistics-marketplace'`.
**Priority:** High — blocks real logistics providers from returning. Fix start of S31.
**Status:** ✅ Fixed S31. Email/password added to registration form. Login page created. Logout now redirects to `/auth/login`. BitHaul (`BitHaul@123.com`) confirmed working.

### B14. Logistics-required error message shows product ID, not name
**Status:** ✅ Fixed S32. Confirmed `products.basic` is JSONB with a `name` field. `order.service.ts` now reads `blockingProduct.basic?.name`, falls back to `blockingProduct.id` only if `basic.name` is somehow missing.

### B15. Logistics-marketplace opportunities page crashes on real data
**What:** `localhost:3002/opportunities` throws `TypeError: Cannot read properties of undefined (reading 'length_cm')` and fails to render. The page's `Opportunity` interface expects `dimensions.length_cm/width_cm/height_cm` and an always-present flat `destination_country`. The actual `/opportunities` endpoint (rewritten in S30 for L6) returns `dimensions_cm: {length, width, height}` — different key names entirely — and as of S32, `destination_country` can legitimately be `null` (global RFQ broadcasts with no pinned destination — see L12). This page was never updated to match either shape.
**Where:** `logistics-marketplace/app/opportunities/page.tsx`
**Fix:** Full rewrite as part of L16 (opportunities dashboard reads `quote_requests`) — not a standalone patch, since L16 already covers rebuilding this page's data model end to end.
**Priority:** Bundled into L16. Discovered S32 while testing L12's destination-optional fix; not caused by L12, but is why L12's opportunities-matching step could only be logic-verified rather than confirmed live (see note below).

### B16. Buyer nav shows vendor-only items; no buyer purchase-history page
**What:** Marketplace header nav (`Dashboard`, `My Products`) renders for all logged-in users, including buyers — these are vendor-facing. Buyers also have no page listing past purchases; an individual order detail page exists (B4, `app/orders/[id]/page.tsx`) but nothing lists or links to a buyer's order history.
**Where:** Header/nav component (not yet identified), plus a new buyer order-history list page.
**Fix:** (1) Role-based conditional rendering on nav items. (2) Build buyer order-history list, backed by whatever order-listing endpoint exists or needs adding.
**Priority:** Medium. Buyer-facing usability gap, not blocking L14–L16.
**Status:** ✅ Fixed S37. `Header.tsx` now renders "My Orders" for `businessType: 'buyer'` and "Dashboard" + "My Products" for all other types. `AccountMenu.tsx` matches the same logic. `app/orders/page.tsx` already handled buyer order history — no new page needed, it auto-detects role. Confirmed live: Bitty Buy sees buyer nav, Bitshop sees seller nav.

### B18. `packages` build has been failing on pre-existing errors, silently stranding consuming apps on stale SDK code
**What:** `npm run build` in `packages/` fails with 12 TypeScript errors across `identity.service.ts`, `quote.service.ts`, `dispute.service.ts`, and `stripe.adapter.ts` — none related to any session's active work, all pre-existing type drift. Because the build never completes, `dist/` never regenerates, so `rangkai-marketplace` (and likely `logistics-marketplace`) run against a stale compiled SDK. This is almost certainly why tonight's new `getAcceptedQuoteForProduct` method (confirmed present in source) doesn't exist at runtime.
**Where:** `src/core/layer0-identity/identity.service.ts`, `src/core/layer3-logistics/quote.service.ts`, `src/core/layer4-trust/dispute.service.ts`, `src/infrastructure/payment/stripe.adapter.ts`.
**Fix:** ✅ Fixed S33. Three narrow, non-behavioral type patches (`identity.service.ts`, `quote.service.ts`, `dispute.service.ts`). `stripe.adapter.ts` fixed by pinning `stripe` to exact version `18.1.0` (matches the adapter's `apiVersion` string) rather than editing the adapter itself — safer for payment code. `npm run build` in `packages/` now completes clean.
**Priority:** Was Highest, retroactively — this may have been silently capping every SDK-consuming feature since whenever these 12 errors were introduced. Resolved. Worth a `postinstall`/CI check going forward so this can't silently recur (not yet set up — consider logging as its own low-priority roadmap item if it matters enough to you).

### B19. Cart not cleared on logout
**What:** Logging out of rangkai-marketplace does not clear the cart.
Items persist in localStorage and appear on next login (even as a
different user).
**Where:** Logout handler in `rangkai-marketplace` (AuthContext or logout
button component — not yet traced).
**Fix:** Call `clearCart()` from `lib/stores/cart.ts` in the logout handler
before redirecting.
**Priority:** Medium. Real data hygiene issue — one buyer's cart visible to
the next.
**Status:** ✅ Fixed S36. `logout()` in `AuthContext.tsx` now calls `clearCart()` before clearing auth storage.

### D1. Logistics quote schema is order-tied only
**What:** `shipping_quotes` table has `order_id` but no `product_id`. Cannot represent product-level standing quotes (the core feature of Path A in `LOGISTICS_ARCHITECTURE.md` section 8).
**Fix:** Add `product_id` (nullable) and `quote_type` discriminator. Either set, never both. Update SDK methods and routes accordingly.
**Priority:** High — blocks the v1 logistics slice (B1).
**Status:** ✅ Fixed S30. `product_id` (nullable) and `quote_type ('product'|'order')` added to `shipping_quotes`. Index added on `product_id`. See B1 L1.

### D2. Provider profile fields are too coarse
**What:** Provider declares `service_regions`, `shipping_methods`, `insurance_available` but doesn't capture routes, modes, Incoterms supported, HS categories, weight brackets, insurance caps.
**Fix:** Add new columns/tables. Migrate existing providers with sensible defaults. Update registration UI.
**Priority:** Medium — works for now, blocks the "smart pool" matching.
**Status:** ✅ Fixed S30 (schema layer). `routes`, `modes`, `incoterms_supported`, `door_pickup`, `door_delivery`, `weight_min_kg`, `weight_max_kg` added to `logistics_providers`. Old `service_regions` and `shipping_methods` fields kept for backwards compatibility, now deprecated. Registration UI update and buyer-language translation layer (Tier 3) still needed — see B1 L14. Registration UI update still outstanding as of S40 — now tracked as its own item, B21, because the behavioural consequence (B20: blank profiles match every RFQ) is more serious than a pending UI change.

### D3. Opportunities surface raw orders
**What:** `getOpportunities()` returns raw orders. Should return RFQs filtered by logistics profile.
**Fix:** `quote_requests` table now exists (L3 ✅). Rewrite `getOpportunities()` to read from it filtered by logistics `routes`/`modes`/`incoterms_supported`. See B1 L6.
**Note:** Table was specced as `logistics_rfq` in older docs. Canonical name is `quote_requests` per part-3 spec and architecture doc addition 1.
**Status:** ✅ Fixed S30. `getOpportunities()` rewritten to read `quote_requests` table, filtered by logistics provider's routes/incoterms/weight. See B1 L6.

### D4. No Incoterm on products
**What:** Products have origin country, weight, dimensions, but no Incoterm. Required for any international B2B sale.
**Fix:** Add `incoterm: 'EXW' | 'FOB' | 'DAP' | 'DDP'` to product schema. UI: dropdown on product create/edit.
**Priority:** Medium-High — needed for real international orders.
**Status:** ✅ Fixed S30. `incoterm` column added to `products` with CHECK constraint `('EXW'|'FOB'|'DAP'|'DDP')`, default DAP. UI (product creation step) still needed — see B1 L12.

### D9. Bitcoin on-chain payment flow
**Status:** ✅ Complete S29. Stage 6 fully confirmed. tBTC sent via coinfaucet, detected by scheduler, 3 confirmations reached, order `ORD-2026-280506-D4O` flipped to `paid`, vendor dashboard (Bitshop) showed order as paid. Full end-to-end Bitcoin payment rail confirmed working.

### D11. Service fee not displayed at checkout
**What:** 0.5% protocol fee should appear as a "Service fee" line on checkout.
**Fix:** Roll into B1 fix. When implementing unified checkout, include service fee line.
**Priority:** Bundled with B1.
**Status:** ✅ Resolved by design decision S30. Fee model confirmed: buyer pays product + logistics only. 0.5% deducted from seller payout, 0.5% deducted from logistics payout at escrow release. No "service fee" line added to buyer's total. Checkout shows product + logistics lines only. `LOGISTICS_ARCHITECTURE.md` section 13 corrected accordingly (L17).

### D19. Country field is free text, but downstream validation expects ISO codes
**What:** `ProductForm.tsx`'s Origin Country field is a plain text input (placeholder "Malaysia"). But `logistics.routes.ts`'s RFQ broadcast schema requires `origin_country` to be 2-3 characters (an ISO country code like "MY"), and `catalog.routes.ts`'s product schema requires `logistics.originCountry` to be exactly 2 characters. A seller typing "Malaysia" instead of "MY" will fail RFQ broadcast silently (caught in the try/catch, logged to console, doesn't block publish) or fail product creation outright depending on which validator catches it first. Noticed during L12 (S32) but pre-existing — not a new bug introduced by L12.
**Fix:** Replace the free-text input with an autocomplete/typeahead backed by a small prefilled country name→ISO code list (e.g., "Malaysia" shown to the user, "MY" stored). This is likely the easier fix vs. asking sellers to know their own country's ISO code. Apply to both the base product logistics section and any future destination-country fields (L13/L14).
**Priority:** Medium — real but not blocking, since KYC test sellers so far have been typing valid-length strings by chance. Will start silently failing for any real seller who doesn't know to type "MY" instead of "Malaysia."
**Status:** ✅ Fixed S36. Created `rangkai-marketplace/components/ui/CountryCombobox.tsx` — autocomplete with 37 trading countries, shows full name, stores ISO code. Applied to checkout country field and `ProductForm.tsx` origin country field. Confirmed live: typing "Sing" shows Singapore/SG, selecting stores "SG".

### D21. L12's opportunities-matching (null destination) not empirically confirmed
**What:** The destination-optional RFQ fix (L12, S32) was verified by tracing the matching logic against known data (BitHaul's route MY→SG, a null-destination quote_request from MY, confirming origin-only matching should apply) rather than by observing it live in the UI — the opportunities page crash (see B[above]) blocked direct visual confirmation, and BitHaul's auth token couldn't be located to test the endpoint directly via curl.
**Fix:** Once L16 rebuilds the opportunities page, confirm as a first sanity check that a null-destination quote_request actually appears for a provider whose routes specify a different destination than the request. If it doesn't, the bug is in the matching logic added this session (`src/api/routes/logistics.routes.ts`, the `/opportunities` route handler), not in the L16 rebuild itself.
**Priority:** ✅ Confirmed S34 during L16 testing. Null-destination quote_requests (Bitshop's L12 global broadcasts) appeared correctly for BitHaul alongside destination-specific requests. L15c end-to-end also confirmed same session. Both items closed. 
**✅ Reopening withdrawn S42 — the S34 confirmation was valid.** The S40 reopening claimed BitHaul had empty `routes` and `incoterms_supported`. That was wrong, and this entry's own first line says so: it records BitHaul's route as MY→SG. A query on 2026-10-21 confirms `routes` = [MY→SG] and `incoterms_supported` = [DAP, DDP]. The S34 test was therefore the correct one — a null-destination RFQ from MY reaching a provider whose only route is MY→SG. Re-verified S42: of 8 open RFQs BitHaul saw 6; `c5d3f94c` (MY→MY) and `d4cc2d30` (MY→DE) were correctly withheld. Origin-only matching for null-destination broadcasts and exact matching for destination-specific ones both work. **Still unknown:** when BitHaul's routes were set — D47's missing `updated_at` makes that unanswerable. **Lesson:** S40 reopened this entry without re-reading it and without querying the provider row. **Original S40 reasoning, now withdrawn:** BitHaul saw the null-destination broadcasts because it has empty `routes` and `incoterms_supported`, which the `/opportunities` handler treats as "skip this filter" (see B20). The test confirmed that a blank provider sees everything, not that origin-only matching works. Re-confirm against a provider with populated routes — SatsFleet is the only one, and it is API-only (no `password_hash`), so this must be tested via curl rather than the UI.

### D22. SDK has two differently-named methods for "get one product" — one didn't exist
**What:** `getById(productId)` is the real method on `CatalogModule` (`packages/sdk/src/modules/catalog.ts`). `getProduct(id)`, called from `rangkai-marketplace/lib/api/products.ts`, did not exist on the module at all — not an alias, a broken call. Confirmed live S33: buyer (Bitty Bit) hit `TypeError: sdk.catalog.getProduct is not a function` on every product-detail load, blocking checkout entirely.
**Where:** `rangkai-marketplace/lib/api/products.ts` `getProduct()`.
**Fix:** ✅ Fixed S33 — call site changed to `sdk.catalog.getById(id)`.
**Priority:** Was Highest (blocking). Resolved.

### D24. Seller self-declared "estimated" shipping quote at product upload
**What:** S30 rules allow satisfying the mandatory pre-publish quote requirement with either a firm provider quote or a self-declared estimate. No mechanism exists for a seller to enter their own number — `submitQuote()` in `quote.service.ts` requires a real, registered `provider_id`, verified against `logistics_providers`. Per Pam (S33): this path should exist (gives sellers breathing room before they've gotten a real quote, or if they've simply forgotten to refresh one) but shouldn't be encouraged as the default, since a made-up number can be wrong in either direction — pair with a reminder nudge (see D23) rather than leaving it as a silent fallback.
**Where:** `quote.service.ts` `submitQuote()`, product creation flow (`ProductForm.tsx`, per L12 notes).
**Fix:** Needs a schema decision — likely nullable `provider_id` + an `is_seller_estimate` flag — plus a UI field on product creation, and copy that nudges toward getting a real quote rather than relying on the self-declared one.
**Priority:** Medium. The mandatory-quote publish rule technically can't be satisfied by "estimated" in practice yet — only firm quotes exist as a real path. Worth resolving before R21 (hard-block publish) is revisited.
**Status:** ✅ Fixed S38. Schema: `provider_id` nullable, `is_seller_estimate` flag, CHECK constraint (`provider_id IS NOT NULL OR is_seller_estimate = true`). Backend: `submitSellerEstimate()` in `quote.service.ts` inserts straight to `accepted`/`seller_standing`; `acceptQuote()` auto-supersedes a seller estimate (marks it `rejected`) when a real provider quote is accepted. Route: `POST /logistics/quotes/seller-estimate`, product-owner only. SDK: `sdk.logistics.submitSellerEstimate()`, `ShippingQuote` type updated to real table shape. UI: estimate field on `ProductForm.tsx` (create mode, KYC sellers only) with copy nudging toward a real quote; product page shows "Seller's estimate" and always "(estimated)", never "firm". Tested end-to-end: create, duplicate-block, ownership 403, buyer display, supersede.

### D25. `@rangkai/sdk` is installed as a physical copy, not a live link — `file:` dependency silently goes stale
**What:** `rangkai-marketplace/package.json` declares `"@rangkai/sdk": "file:../packages/sdk"`, which is meant to behave like a live link (similar to `npm link`) so local SDK edits are picked up on rebuild. On this Windows setup, npm instead copied the package into `node_modules/@rangkai/sdk` as a real, physical directory (confirmed via `dir` showing `<DIR>` rather than `<SYMLINKD>`/`<JUNCTION>`). Every SDK edit since initial install (14/11/2025) was invisible to `rangkai-marketplace` — cost significant time S33 chasing what looked like a build failure but was actually a stale dependency snapshot.
**Where:** `rangkai-marketplace/node_modules/@rangkai/sdk`, `rangkai-marketplace/package.json`.
**Fix:** Short-term (done S33): delete the stale copy, `npm install` to force a fresh copy after any SDK change. Real fix: convert the repo to npm workspaces (root `package.json` with a `workspaces` field listing `packages/sdk`, `rangkai-marketplace`, `logistics-marketplace`) so npm creates a proper symlink and this class of bug can't recur. `logistics-marketplace` almost certainly has the identical issue — worth checking its `node_modules/@rangkai/sdk` the same way once this is confirmed fixed.
**Priority:** Medium-High. Not urgent standalone, but every future SDK change will silently fail to reach the frontend the same way until this is fixed properly — worth doing before L15/L16 add more SDK methods.
**Status:** ✅ Fixed S37. Root `package.json` now declares `workspaces: ["packages/sdk", "rangkai-marketplace"]`. `rangkai-marketplace/package.json` changed from `"file:../packages/sdk"` to `"*"`. npm creates a `<JUNCTION>` at `node_modules\@rangkai\sdk` pointing to `packages\sdk`. Verified: `cd packages\sdk && npm run build` immediately updates what `rangkai-marketplace` sees — no delete/reinstall needed.

### D29. No DB-level constraint preventing multiple `accepted` quotes per product
**What:** The app's own `acceptQuote()` flow enforces at most one accepted quote per product (checks for an existing accepted row before allowing a new accept), but nothing at the schema level stops a raw SQL insert — or any future code path that bypasses `acceptQuote()` — from violating that invariant. Hit live S33: a duplicate manual test-data insert produced 3 accepted rows for one product, causing `getAcceptedQuoteForProduct()`'s `.maybeSingle()` to throw a 500 (`"JSON object requested, multiple (or no) rows returned"`). Worked around same session with `.order().limit(1)` (use newest), which prevents the crash but doesn't prevent the underlying bad state from existing.
**Where:** `shipping_quotes` table schema.
**Fix:** `CREATE UNIQUE INDEX ON shipping_quotes (product_id) WHERE status = 'accepted';` — a partial unique index makes the multi-accepted state impossible to create at all, even by hand, rather than just handling it gracefully after the fact.
**Priority:** Low-Medium. App-level code already prevents this in normal operation; only bites on manual/raw test-data manipulation. Worth doing as a real migration when schema changes are next batched, not urgent enough for its own session.
**Status:** ✅ Fixed S38. `CREATE UNIQUE INDEX one_accepted_standing_quote_per_product ON shipping_quotes (product_id) WHERE status = 'accepted' AND context = 'seller_standing'` — batched with D24's migration. Scoped to `seller_standing` (per D35's context model, buyer RFQ accepts legitimately coexist). Duplicate check run pre-migration: clean.

### D31. "I'll arrange my own logistics" doesn't gate by buyer KYC status — should route KYC buyers into the pool, not let them bypass it
**What:** L11 (S32) shipped the checkbox as a flat opt-out for any buyer. Per Pam (S33): only non-KYC buyers should be able to fully self-arrange outside the pool — all logistics providers in the pool are KYC, and a KYC buyer wanting to arrange their own logistics should still be routed through it (via an "opportunity" broadcast or direct provider outreach — see L15c/L15d), not bypass it entirely. Mirrors the existing seller-side rule (S30: anon sellers manage their own logistics, KYC sellers must use the pool). Routing KYC buyers into the pool is also a real sales opportunity for small logistics businesses, not just a compliance nicety.
**Where:** `checkout/page.tsx` (`ownLogistics` checkbox has no KYC check), `order.service.ts` (`own_logistics` gate doesn't distinguish buyer identity type).
**Fix:** Gate the true "fully self-arranged, no pool" option to non-KYC buyers only. For KYC buyers, the checkbox's role changes — it should launch the L15c/L15d pool flow instead of just setting a flag with nothing behind it.
**Priority:** Medium-High. Shipped gap since S32, only caught during L15c scoping (S33). Worth fixing before real KYC buyers hit this path in practice.
**Status:** ✅ Fixed S34. Checkbox now shown to all buyers. Non-KYC: checkbox ends the flow. KYC: ticking the checkbox reveals the per-vendor pool request UI beneath it. `kycLogisticsReady()` gates the submit button correctly for each case.

### D36. Order detail page doesn't show logistics cost as a line item
**What:** `app/orders/[id]/page.tsx` shows subtotal ($10) and total ($27) but no
logistics line between them. Data is correct in DB (logistics_cost: 17.00).
Pure display gap.
**Where:** `rangkai-marketplace/app/orders/[id]/page.tsx`
**Fix:** Add a "Shipping" line item between subtotal and total, reading
`order.logistics_cost` when present.
**Priority:** Medium. Data is correct, display is misleading.
**Status:** ✅ Fixed S36. Added "Logistics" line item between Subtotal and Total in `orders/[id]/page.tsx`. Reads `(order as any).logisticsCost` — present at runtime via `mapDatabaseToOrder` but not yet on the SDK `Order` type. Only renders when `logisticsCost > 0`.

### D37. Checkout error state not cleared when pool flow resets to idle
**What:** If a direct quote request fails (e.g. country field typed as
"Singapore" instead of "SG"), the error banner persists even after the
buyer corrects the country and the browse panel resets. On the next
attempt the stale error is visible alongside a successful flow.
**Where:** `rangkai-marketplace/app/checkout/page.tsx` `handleDirectRequest()`
**Fix:** Call `setErrors([])` at the start of `handleDirectRequest()` and
`handleRequestPoolQuotes()`, same as `handleSubmit()` does.
**Priority:** Low. UX polish, doesn't block anything.
**Status:** ✅ Fixed S36. `setErrors([])` added at the top of both `handleDirectRequest()` and `handleRequestPoolQuotes()` in `checkout/page.tsx`.

### D43. No dedup on RFQ broadcasts — repeated publishes or pool-button presses create duplicate quote_requests
**What:** `POST /logistics/quote-requests` creates a new open row every call. The ProductForm fires it on every publish of a DAP/DDP product, and R21's "Request quotes from the logistics pool" button fires it on demand — so re-publishing or re-pressing creates duplicate open RFQs for the same product, which show as duplicate opportunities to providers.
**Where:** `src/api/routes/logistics.routes.ts` (quote-requests creation), `ProductForm.tsx` (both call sites).
**Fix:** Before insert, check for an existing open `quote_requests` row for the same product + requester (and no target provider) — reuse/refresh it instead of inserting.
**Priority:** Low-Medium. Noise for providers, no data corruption.
**Status S41 — ✅ Fixed S41 (`1b247e6`).** Both quote-request paths now reuse and refresh the open request; see `session-handovers/41.md`. Original S40 findings follow. Product `bad3b0e0-5b97-413a-8c5c-cfd3812a51bd` (Bitshop's `custom`, DDP, active, created 2026-07-06 10:23) has four broadcast RFQs, two still open, at 07-06 11:05, 07-06 11:25, 07-09 02:45, 07-09 07:21, plus two targeted rows. **None coincides with product creation** — all four postdate it by 40+ minutes, the signature of edit-and-republish rather than repeated creation. The client-side source was closed S40 (edits now only re-broadcast when a logistics-material field changed); the protocol-level fix is still open.

**Refined fix:** on finding an existing open row, **UPDATE the payload fields** (`weight_kg`, `dimensions_cm`, `incoterm`, `hs_code`, `origin_country`, and `moq` once D46 lands) **and** refresh `expires_at`, then return that row — not merely refresh the expiry. A seller who corrects weight from 0.7 to 2.4 kg must not leave providers quoting the old figure.

Two things this buys beyond dedup: the D44 manual button becomes idempotent, so mashing it is harmless and no defensive UI state is needed; and pressing the button then later publishing with an interim estimate refreshes one RFQ rather than creating a second — the returning-drafter journey.

**Also check the buyer path** at `logistics.routes.ts` 861 (`POST /quote-requests/buyer`). There are two insert paths into `quote_requests` and the buyer path scopes `requester_did` differently (a buyer requesting quotes on someone else's product), so the uniqueness key may need to differ. Read it before writing the check.

Re-verify duplicates with:
​```sql
SELECT product_id, count(*) AS rfq_count,
       count(*) FILTER (WHERE status = 'open') AS open_count,
       min(created_at) AS first, max(created_at) AS last
FROM quote_requests
WHERE target_provider_id IS NULL
GROUP BY product_id
HAVING count(*) > 1;
​```

### R7. Two-tier provider system
Considered and rejected for v1. Single KYC-mandatory tier with 0.5% fee. Documented here so we don't re-derive.

### R8. Marketplace federation
**CLARIFICATION (see R20):** This is not a roadmap item — it's the goal of the entire project. R8 described federation as a feature to be added later. That framing is wrong. Every v1 design decision must preserve the federation path. The specific federation protocol still needs design (tied to D16).

### R17. Light-tier providers (rejected, see R7)
Originally proposed S28. Rejected in favour of single KYC-mandatory tier. Documented here so we don't re-derive.

### R20. Clarification: marketplace federation is the goal, not a roadmap item
**What:** R8 misframes federation as a feature to be added. It is the reason the protocol exists. Every design decision must preserve the federation path. v1 is "one marketplace done well, designed to federate" — not "one marketplace, federation later."
**Specifically, the following v1 decisions are already federation-compatible:**
- Identity layer is DID-based ✓
- Logistics pool is shared across marketplaces ✓
- Payment rails are universal (Stripe per-marketplace, BTC universal) ✓
- Trust/sanctions screening is per-protocol — when D15 is built ✓
- Search v1 is centralised within one marketplace, BUT schema and API must extend to federation in v2 — this is D16
**Priority:** Architectural principle, always-on.

### B58. A login token carries no `did`, so `getUserDid` refuses it (folds in B46)
**What:** the login route signs access and refresh tokens with `sub` (the identity's DID), `type`, `clientId`, `tokenType` and `permissions`, and no `did`. The shared helper `getUserDid` (`src/api/core/utils.ts`) reads only `req.user.did`, so a real token gets 401 "User DID not found" on every route that uses it: disputes, governance and ratings. Orders, logistics and bitcoin have their own copies that read `did || sub`, so they work. The route test scripts sign a `did` claim themselves, which hid it. `JwtPayload.did` is declared but nothing sets it (that was B46). Found by the agent in D70, S45; a test pins the 401.
**Where:** `src/api/routes/identity.routes.ts` (the five `jwt.sign` calls, refresh path included), `src/api/core/utils.ts` (`getUserDid`), `src/api/core/auth.ts`, the three local `getUserDid` copies.
**Decided (Pam, S45, 5 Dec 2026): the permanent fix.** The login adds a `did` claim (the identity's DID, which it already has when it signs) at every sign site, so `JwtPayload.did` becomes real. `getUserDid` reads `did` and, for tokens issued before the change (access tokens are short-lived), falls back to `sub`; the fallback is removed once old tokens have expired. The three local copies are replaced by the shared helper. Tests: a token with `did` is accepted; one with only `sub` is accepted during the transition; one with neither is refused; the refresh path issues a token with `did`.
**Class:** touches login, which the brief keeps from the agent. **Named exception granted by Pam, 8 Dec 2026:** the agent does it, Claude reads every line, Pam approves the merge. Its own commit, not folded into another item.
**Priority:** High, before real users.

**Status:** ✅ Fixed S46. `did` is signed at all five `jwt.sign` sites in `identity.routes.ts`: register access and refresh, login access and refresh, and the refresh route, which signs `did: payload.did ?? payload.sub` so a refresh token issued before the change still yields an access token that carries `did`. `getUserDid` in `src/api/core/utils.ts` returns `req.user?.did ?? req.user?.sub` and still throws `UnauthorizedError` when neither claim is present; the three private copies in `order.routes.ts`, `logistics.routes.ts` and `bitcoin.routes.ts` are deleted and those files import the shared helper. `JwtPayload.did` keeps its declaration, now with a comment saying what sets it. One behaviour change, approved by Pam before delivery: the private copies returned `undefined` for a token with neither claim (a 500 or a database error downstream), the shared helper throws, so that case is a 401; every route using it sits behind `authenticate()`, so such a token cannot be genuine. Tests: `identity-token-did.test.ts` (10: the four helper cases, the five sign sites checked statically, the refresh re-sign, the three removed copies, one definition) and `identity-routes-did.test.ts` (16: login and refresh driven end to end through the real routers over an in-memory `identities` table modelled from Pam's `information_schema` read-back of 9 Dec 2026, plus six checks that the fixture enforces the real NOT NULL, unique, check and column rules); the D70 test in `dispute-errors.test.ts` that pinned the 401 now pins that the pre-B58 token shape is accepted. Against the pre-B58 source, 6 of the 10 and 3 of the 16 fail. `npm test` 12 suites / 143 to 14 / 169, root `tsc` 0. Not verified: the live database, a real login round trip against Supabase, the register route's two sign sites at runtime (driving them needs the `reputations` table, which has no read-back; their claims are pinned statically), and refresh tokens already issued in production.
**What went live with this change (Claude's review, S46):** real login tokens now reach the dispute, rating and governance routes, which refused them before (they are checked for buyer, vendor or active signer, and those checks work). Reaching them exposes problems already on record: a dispute that escalates to arbitration cannot be resolved and its escrow stays frozen (B34, D79); ratings change reputation with the faults in B37, B42, B43 and B45; governance votes are not signature-verified (B35). Acceptable on test data; fix before real users.
**Deploy note:** 17 `TokenManager.generateToken` calls in eight `scripts/` files sign only `sub` and rely on the fallback; `order.routes.ts` line 147 keeps one inline lookup. Both, and the removal of the fallback, are D81. Access tokens issued before this deploy keep working through the fallback; the refresh route re-signs `did` from `sub`.
**Live check (Pam, 9 Dec 2026):** a login as `testBit2@test.com` and `GET /api/v1/disputes/order/f0215cb7-3349-40c2-aab8-1631ef0a4e25` with that token returned 200 `{"success":true,"data":[]}`; before B58 the token was refused with 401.
**Review (Claude, S46):** applied on `4ed4203`, tree `bab0bb900c09a459c5715c499a8f915f3ca466bb` as delivered; root `tsc` 0; 14 suites / 169 tests; 9 of the 26 new tests fail on the old code; deliberate breakages in login, the refresh fallback and the helper were each caught. One gap: a wrong value in `did` at the two register sites passes all 169 tests; the real register route was run with a throwaway stub and signs the right DID (not committed). Merged as `9b30592`. Done by the Pollen agent on Buzz, reviewed by Claude, merged by Pam.

### B46. `JwtPayload.did` is declared but no signing code sets it
**What:** The `clientId` half is fixed (S44, this branch): `JwtPayload` now declares `clientId?: string` (`src/api/core/auth.ts:19`), which every signed token already carried (`identity.routes.ts:154`, `:171`, `:233`, `:245`, `:305`), so `req.user?.clientId` typechecks. What is left is the opposite mismatch: `JwtPayload.did` is declared (`auth.ts:17`), and `express.d.ts:14` intersects it in "for convenience", but no `jwt.sign` call sets `did`; the three helpers that prefer it (`bitcoin.routes.ts:17`, `logistics.routes.ts:27`, `order.routes.ts:27`) always fall through to `sub`.
**Where:** `src/api/core/auth.ts` (`JwtPayload.did`, line 17), `src/api/types/express.d.ts` (line 14), the `jwt.sign` calls in `src/api/routes/identity.routes.ts`.
**Fix:** Pam decides: drop `did` from `JwtPayload` (and the intersection, and the three prefer-`did` helpers), or set `did` at each sign site so the field is real. Type-only either way, but it changes what `req.user` advertises. Do not decide it in the same branch as the `clientId` declaration.
**Decided (S45): set `did` at each sign site. Folded into B58, which closes this item.**
**Priority:** Low. Found while fixing B40; the `clientId` half was fixed S44.

**Status:** ✅ Fixed S46, with B58. `did` is set at every `jwt.sign` site in `identity.routes.ts`, so `JwtPayload.did` is a real field rather than a declaration nobody fills; `express.d.ts` and `JwtPayload` already declared it and are unchanged. See B58 above for the tests and what is not verified.

---

## Part 2: Original text of items that remain open (pre-S43)

Kept for history. The current version of each is in `TECH_DEBT.md`.

### B1. Logistics is not paid for
**What:** Buyer pays product subtotal only at checkout. Logistics provider submits quote post-payment, no money moves for logistics.
**Where:** `rangkai-marketplace/app/checkout/page.tsx`, `rangkai-marketplace/lib/api/cart.ts`, `marketplace-protocol/src/api/routes/logistics.routes.ts`
**Status:** 🔄 In progress S31. Tier 1 schema ✅. Tier 2 backend ✅ (L5–L10 all complete). Tier 3 frontend next in S32 (L11–L16).

**Fee model confirmed S30:** Buyer pays product + logistics only. Protocol skims 0.5% from seller payout and 0.5% from logistics payout on escrow release. Fee is NOT added to buyer's total. `LOGISTICS_ARCHITECTURE.md` section 13 formula corrected accordingly.

**Terminology confirmed S30:** seller (not vendor), buyer, logistics (not provider/courier). Use consistently in all new code and docs.

**Full job list (L-series):**

TIER 1 — Schema (✅ Complete S30)
- L1. ✅ Added `product_id` (nullable) and `quote_type ('product'|'order')` to `shipping_quotes`
- L2. ✅ Added `incoterm ('EXW'|'FOB'|'DAP'|'DDP')` to `products`, default DAP
- L3. ✅ Created `quote_requests` table with RLS enabled. Columns: `id`, `requester_did`, `product_id`, `origin_country`, `destination_country`, `weight_kg`, `dimensions_cm` (JSONB), `incoterm`, `hs_code`, `insurance_required`, `status ('open'|'closed'|'expired')`, `created_at`, `expires_at`
- L4. ✅ Added `routes` (JSONB), `modes` (TEXT[]), `incoterms_supported` (TEXT[]), `door_pickup` (BOOL), `door_delivery` (BOOL), `weight_min_kg`, `weight_max_kg` to `logistics_providers`

TIER 2 — Backend API (✅ Complete S31)
- L5. ✅ S30. Seller RFQ broadcast endpoint: `POST /api/v1/logistics/quote-requests` — creates `quote_requests` row, filters matching logistics by routes/incoterms
- L6. ✅ S30. Rewrite `getOpportunities()` — reads `quote_requests` filtered by logistics profile, not raw orders
- L7. ✅ S30. Extend quote submission — `POST /api/v1/logistics/quotes` accepts `product_id` + `quote_type: 'product'`
- L8. ✅ S30. Verify `POST /api/v1/logistics/quotes/:id/accept` works for `quote_type: 'product'` quotes
- L9. Unified checkout: order creation accepts `selected_quote_id`...
  **Status:** ✅ S31. Orders table has logistics_quote_id and logistics_cost. Total = subtotal + logistics_cost. Fee bug (3%) corrected to 0.
- L10. ✅ S31. `executeSplitPayoutBTC()` added to `bitcoin.service.ts`. `POST /api/v1/bitcoin/split-payout` route added. Untested e2e — needs delivered order with confirmed BTC.
- L11. ✅ S32. Path B2 implemented. `products.require_logistics_quote` (boolean, default false) and `orders.own_logistics` (boolean, default false) added via migration. `order.service.ts` `createOrder()` blocks order creation if any cart item's product requires a quote and neither `logisticsQuoteId` nor `ownLogistics` is set. Checkout has "I'll arrange my own logistics" checkbox wired through `createOrdersFromCart()` → `createOrderFromCart()` → SDK → API → service. Tested S32: gate blocks with correct product name in error, opt-out checkbox correctly sets own_logistics=true, regression checkout (no gate) unaffected.

TIER 3 — Frontend (✅ Complete — L12–L16 and L15d all done)
- L12. ✅ S32. Done, tested, pushed. `incoterm`, `hsCode`, `requireLogisticsQuote` added end-to-end: SDK types (`packages/sdk/src/types.ts`, `catalog.ts`), core types (`src/core/layer1-catalog/types.ts`), backend persistence (`product.service.ts`, `catalog.routes.ts` Zod schemas — this was the actual root cause of non-persistence, Zod was silently stripping the fields), `ProductForm.tsx` UI, migration (`products.hs_code`). RFQ auto-broadcast on publish wired via new `sdk.logistics.requestQuote()`, fires for KYC sellers only. Destination-country made optional on the RFQ broadcast (global "any destination" broadcast, matching Shopify-style shipping profiles rather than requiring a pinned destination at publish time) — required a DB-level constraint fix too (`quote_requests.destination_country` had `NOT NULL` even after the Zod schema was relaxed). All 7 test steps passed; opportunities-matching specifically logic-verified only, not empirically confirmed live (see D21).
- L13. ✅ S32. Done, tested, pushed. Seller-facing quote review page at `app/vendor/products/[id]/quotes/page.tsx` — lists pending/accepted quotes with provider name, rating, price, days, insurance; Accept button calls `acceptQuote()`. Backend: new `GET /logistics/quotes/product/:productId` endpoint + `getQuotesWithProvidersForProduct()` service method; closed the pre-existing `// TODO: Add ownership check` gap on `POST /quotes/:id/accept` — now verifies the accepting user owns the product (product quotes) or is buyer/vendor on the order (order quotes) before allowing accept. Tested via direct SQL-inserted quote (BitHaul → "custom" product, $15 USD) since the logistics-marketplace's own quote-submission UI is blocked by pre-existing bugs (B5, B15) — accept correctly moved the quote to accepted status in the DB and the UI.
- L14. ✅ S33. Done, tested, pushed. Product page: buyer sees the accepted shipping quote as a line item — provider name, price, days, firm/estimated computed from `valid_until`. Two prerequisite bugs fixed en route: D22 (`sdk.catalog.getProduct` didn't exist — was blocking every buyer product-page load) and B18 (stale `packages` build silently stranding the frontend on old SDK code). Tested live as buyer Bitty Bit against BitHaul's real accepted quote on "custom" ($15 USD, firm).
- L15. Checkout: product subtotal + chosen logistics line. "I'll arrange my own logistics" option (Path B2). Total = product + logistics only, no added fee line.
  - **L15a — ✅ done, tested S33.** Per-vendor shipping display (firm/estimated), total calculation, `ownLogistics` suppresses shipping cost in `CartSummary`. Confirmed working on the actual `/checkout` page (not just `/cart`) after a hard-refresh cleared a stale render. **Known gap, deferred on purpose:** `createOrderFromCart()` still doesn't pass `logisticsQuoteId`/`logisticsCost` — real orders total product-only regardless of what checkout previews. Next step, not yet built.
  - **L15b — ✅ done, tested S33.** 2+-products-per-vendor summing verified with real data (Bitshop: $15+$20 → $35 estimated) and real multi-vendor data (Bitshop + new seller Hash Heel). Surfaced and fixed two bugs along the way: D29 (duplicate-accepted-quote crash) and D30 (hardcoded "Vendor" placeholder name — `CartSummary` restructured to group vendor/items/shipping together per Pam's request).
  - **L15c — ✅ done, tested S34.** Buyer-initiated RFQ broadcast at checkout. KYC buyer ticks "I'll arrange my own logistics" → pool UI appears per vendor group → "Request shipping quotes" broadcasts `POST /logistics/quote-requests/buyer` (new endpoint, reads product logistics server-side, destination from buyer's shipping address) → checkout polls `GET /logistics/quote-requests/buyer/pending` every 10s → buyer accepts an incoming quote → `logisticsQuoteId`/`logisticsCost` wired through `createOrdersFromCart()` into order creation (closing the L15a known gap). D31 (KYC gate) fixed in the same change: non-KYC buyers see the checkbox only; KYC buyers who tick it enter the pool flow instead of bypassing it. Confirmed live: DB shows `quote_requests` row with `requester_did` = Bitty Buy, `destination_country = SG`, correct weight/incoterm read from product. Full end-to-end confirmed S34 via L16 testing: buyer broadcasts RFQ → BitHaul sees in opportunities → submits quote → Bitty Buy accepts in checkout → "Shipping confirmed" state reached. Order placement with logistics cost confirmed in CartSummary ($8 showing correctly). quote.service.ts acceptQuote() guard updated to allow buyer RFQ accepts alongside seller standing accepted quotes.
 - **L15d — ✅ done, tested S35.** Direct pool browsing at checkout. KYC buyer ticks "I'll arrange my own logistics" → two options appear: broadcast (L15c) or browse providers (L15d) → buyer browses provider list (favourites float to top, modes/incoterms shown) → clicks "Request quote" next to a specific provider → targeted `quote_requests` row created with `target_provider_id` set → polling flow same as L15c → buyer accepts → "Shipping confirmed". Provider sees amber "direct request" badge on opportunities page alongside blue "global broadcast" badge. Confirmed live S35: BitHaul saw direct request, submitted $17 quote, Bitty Buy accepted, order `ORD-2026-205695-FXK` placed with `logistics_cost: 17.00`.Confirmed quote from either L15c or L15d gets attached to cart, buyer proceeds to pay/ship normally. In-system conversations/calls between buyer and provider are an explicit later feature, not part of L15c/d.
  - **Both L15c and L15d are gated by D31** — the KYC-buyer routing fix needs to land alongside them, since the current "I'll arrange my own logistics" checkbox incorrectly lets any buyer (KYC or not) skip the pool entirely.
- L16. ✅ Done, tested S34. Logistics-marketplace opportunities dashboard rebuilt: correct data shape (dimensions_cm not dimensions.length_cm), null destination_country handled (global broadcasts show "global broadcast" badge), inline quote submission modal (no separate page), destination filter, timeAgo() showing minutes not just hours. B5 fixed (wrong provider loaded — SatsFleet showing for BitHaul). D21 confirmed: null-destination requests appear correctly. L15c end-to-end confirmed live.

TIER 4 — Spec corrections (🟡 Partially reopened S32)
- L17. 🟡 S32: Section 13 fee formula fix applied (confirmed in file). Section 3 still describes the 0.5% as a visible checkout line item — contradicts the corrected model, not yet fixed. The "Architecture doc additions" block at the bottom of the file (quote_requests rename, Section 9.1 Vendor Favorites, Section 8 quote-expiry cron table) was drafted but never merged into the doc body — not yet fixed. Both deferred to after L16 by agreement with Pam. Do not mark this fully complete until both are also applied and the doc is reviewed end to end.
- L18. Tech debt updated (this entry).

**Rules confirmed S30:**
- KYC sellers: mandatory minimum of one logistics quote (firm or estimated) before product can be published
- Anon sellers: manage own logistics, cannot access logistics pool
- Multiple quotes per product allowed (competitive — multiple logistics providers can quote same product)
- Currency for v1: USD. D6 (currency layer) stays deferred. Bitcoin escrow splits into two BTC transactions. Lightspark/Strike (R11) investigated offline by Pam — check Malaysia availability before Session 31.

**Priority:** Highest. L11–L15b all done and tested (L14, L15a, L15b shipped S33). Next: L15c/L15d (buyer-initiated logistics-pool paths, gated by D31), then L16.

### B20. RFQ matcher penalises providers who declare their capabilities — blank profiles match everything
**⚠️ Corrected S42 — read before the text below.** The claims below that "every real provider is blank" and that BitHaul bypasses the filter are **wrong for BitHaul**. A query on 2026-10-21 shows BitHaul has `routes` = MY→SG and `incoterms_supported` = DAP, DDP (`modes` empty, weight bounds null, door flags false), and the filter demonstrably works on it: of 8 open RFQs it was shown 6 and correctly denied `c5d3f94c` (MY→MY) and `d4cc2d30` (MY→DE), because a request that names a destination needs an exact origin+destination route match. BitHaul's capability data was added by hand after registration — registration writes only five fields (see B21). **What remains true:** a provider with *empty* `routes` / `incoterms_supported` skips those filters entirely, the weight bounds have no guard, and every provider onboarded through the UI starts fully blank. The defect is narrower than first written: it bites providers who register and are never configured, which today is every provider except the two hand-edited fixtures.
**What:** The `/logistics/opportunities` handler computes `hasRoutes` and `hasIncoterms` as graceful-degradation guards: a provider with empty `routes` or `incoterms_supported` has that filter skipped entirely and sees every open RFQ. Combined with B21 (registration never collects those fields), this means every real provider is blank, every blank provider matches everything, and **the filter is inert in production**. Worse, the incentive is inverted — a provider who takes the trouble to declare capabilities becomes the only kind that can be filtered *out*. SatsFleet, the only properly configured provider in the system, is the only one that can miss an opportunity.

Weight has no degradation guard at all: `weight_min_kg` / `weight_max_kg` apply unconditionally whenever non-null. SatsFleet's 0.1 kg floor silently drops any RFQ where weight arrived as 0 — which is exactly what the unit-conversion bug (fixed S40) and the missing-MOQ gap (D46) were producing.

**[WITHDRAWN S42 — wrong for BitHaul; see the correction above and D21] This invalidates D21's S34 confirmation.** D21 was closed on the basis that BitHaul saw Bitshop's null-destination broadcasts. BitHaul saw them because it has no capability data and bypasses the filter — not because origin-only matching works. The test confirmed nothing about the matching logic. See D21.
**Where:** `src/api/routes/logistics.routes.ts` ~641–700 (the `/opportunities` handler).
**Fix:** Decide the intended semantics for a blank profile — "match nothing until you declare" is the honest reading, but it strands existing providers, so it has to land together with B21. Add a degradation guard for weight, or make the bounds NOT NULL with sensible defaults at registration. Then re-run D21's confirmation against a provider that actually has routes.
**Priority:** High, but narrower than first logged (S42). The pool filters correctly for providers that have capability data (BitHaul, SatsFleet) and not at all for freshly registered ones — so behaviour differs by provider, which is harder to diagnose than uniformly broken.

### B21. Provider registration collects no canonical capability fields
**What:** The registration Zod schema requires `service_regions` and `shipping_methods` with `.min(1)` and does not collect `routes`, `modes`, `incoterms_supported`, `door_pickup`, `door_delivery`, `weight_min_kg` or `weight_max_kg` at all. Every provider who self-registers is capability-blank. **(Corrected S42: BitHaul is not capability-blank.** Its MY→SG route and DAP/DDP incoterms were added by hand after registration — registration writes only `business_name`, `identity_did`, `service_regions`, `shipping_methods` and `insurance_available`, the form has no capability inputs, and nothing in the routes file ever writes `routes` or `incoterms_supported`. What registration produces today is a *fully* blank provider.) SatsFleet only has capability data because S30 hand-wrote an UPDATE for it in SQL.

This is the residual of D2, which fixed the schema layer in S30 and explicitly noted "Registration UI update ... still needed." Logged as its own item because the behavioural consequence (B20) is more serious than "UI not updated yet" suggests.
**Where:** `src/api/routes/logistics.routes.ts` 37–38 (registration schema), `src/core/layer3-logistics/provider.service.ts` ~38–54, `logistics-marketplace/app/auth/register/page.tsx`.
**Fix:** Collect the canonical fields at registration, in operator language rather than jargon — "which countries do you collect from and deliver to?", "can you clear import customs and advance duty?" (that last one is what `incoterms_supported` actually means, see note in D47). Backfill existing providers.
**Priority:** High. Blocks B20 and any capability-filtered browse page (D44).

### B23. `rangkai-marketplace` has never typechecked clean — 15 errors, build only green because Next skips typecheck
**What:** `npx tsc --noEmit` in `rangkai-marketplace` reports 15 errors. Three are in `ProductForm.tsx` (144, 145, 161) — pre-existing S38-era mismatches between the SDK `Product` type and the local `FormData` type: `Category` not assignable to the inline category shape, `basic` having optional `shortDescription`/`sku`/`brand` where `FormData` requires them, `ProductStatus` wider than `'draft' | 'active' | 'inactive'`. The other 12 are elsewhere in the app.

Discovered because S39 left a reference to a `formData.requireLogisticsQuote` field that does not exist on the type (removed S40). That line could only have survived a commit because Next dev transpiles via SWC without typechecking.

Distinct from B18, which was the same class of problem in `packages/` and was fixed S33. B18's own closing note flagged that a `postinstall`/CI check was never set up — this is the consequence.
**Where:** `rangkai-marketplace/components/vendor/ProductForm.tsx` 144, 145, 161, plus 12 others (run `npx tsc --noEmit > tsc.txt 2>&1` for the full list).
**Fix:** Clear the 15, then add `tsc --noEmit` to a pre-commit or CI step across all three packages so it cannot silently recur.
**Priority:** Medium. Nothing is broken at runtime today, but a project that does not typecheck cannot tell you when you have broken it.

### B24. Buyer RFQ path converts weight units but not dimensions, and fabricates missing values
**What:** `POST /logistics/quote-requests/buyer` derives shipment data server-side from the product row. It handles weight units correctly (kg/lb/g branches), but reads dimensions raw with no unit check at all — `logistics.dimensions?.length || 1`. Products store the seller's chosen display unit, so a seller who entered inches has those numbers filed as centimetres. A 12×8×6 in carton becomes 12×8×6 cm: an 84 kg volumetric shipment quoted as 0.1 kg.

Same block fabricates data rather than failing: `|| 1` on each dimension and `|| 1` on weight mean a product with missing logistics data silently produces a 1 kg 1×1×1 cm RFQ. A provider cannot tell that apart from a real tiny parcel.

This is the latent half of the S40 unit-conversion fix. S40 fixed the seller broadcast path in `ProductForm.tsx` with `toKg()`/`toCm()` helpers and flagged the buyer path as the likely second site. Confirmed by reading the code in S41. **Not yet observed in data** — the one product tested (`6652da96`) stores `unit: cm`, so the bug did not fire. It needs a product saved in inches to demonstrate.

Interacts with B20: weight bounds are the one matcher filter with no graceful-degradation guard, so a fabricated or mis-scaled weight silently drops RFQs out of providers' pools with no error anywhere.
**Where:** `src/api/routes/logistics.routes.ts` ~899–903 (dimensions), ~890–897 (weight fallback).
**Fix:** Port the `toKg()`/`toCm()` conversion server-side and share it between both paths — the conversion belongs at the protocol, not in each marketplace's form (principle 9). Replace the `|| 1` fallbacks with an explicit error when a product has no usable logistics data.
**Priority:** High. Silent wrong numbers reaching providers is worse than a visible failure.

### B25. `expires_at` is written on every RFQ and never enforced anywhere
**What:** Both quote-request paths set a 30-day `expires_at`. Nothing reads it. The opportunities matcher filters on `status` and `target_provider_id` only, so an expired RFQ stays visible to providers indefinitely and no job ever moves `status` off `open`.

Live example: `d4cc2d30` on *handmade leather boots* expired **2026-08-01** and was still being served on 2026-08-14. It also still carries `weight_kg: 1.50` while the product now says 0.5 kg — a stale row quoting a stale weight.

Two consequences worth separating. Providers see dead requests as live ones, which degrades pool quality as volume grows. And D43's expiry refresh is currently a no-op in terms of what providers actually see — correct to do, but it buys nothing until expiry is enforced.
**Where:** `src/api/routes/logistics.routes.ts` ~650–659 (`/opportunities` query).
**Fix:** Add `.gt('expires_at', new Date().toISOString())` to the opportunities query. Separately decide whether a scheduled job should transition expired rows to a terminal status, or whether filtering at read time is enough — read-time filtering is simpler and has no job to fail silently.
**Priority:** Medium. Not wrong today at test volume; becomes wrong as the pool fills.
**Status S42 — ✅ Fixed S42** for the provider-facing opportunities query: expired RFQs are filtered in the query, so they cannot crowd live rows out of the 50-row limit. Verified as BitHaul: 6 expired rows before, 1 live row after a D43 refresh. Read-time filtering was chosen over a scheduled job, which has nothing to fail silently.
**Still open:** the buyer pending endpoint (`/quote-requests/buyer/pending`, ~line 1042) still shows a buyer their expired RFQs in checkout. Left alone deliberately, because filtering it could strand a buyer mid-checkout. It needs a decision on what a buyer sees when their RFQ has expired.

### D15. Trust & compliance routes not exposed (HIGH PRIORITY)
**What:** `compliance.service.ts` is fully implemented (~300 lines) with sanctions screening, multi-factor confidence scoring, audit trail logging, and tax rate calculation. `trust.routes.ts` exists as a 0-byte file — the HTTP layer was never written. Empty file caused API boot failure S28; removed from mounts to unblock S29.

**Why this matters:** Trust is the highest-leverage feature for the platform. Small B2B exporters trading across borders have no in-person signals. Sanctions screening at KYC onboarding is the single biggest credibility lever the protocol can offer to marketplaces.

**Where:**
- `src/api/routes/trust.routes.ts` (empty, needs implementation)
- `src/api/routes/index.ts` (re-mount once routes built)
- `src/core/layer4-trust/compliance.service.ts` (already complete)
- `docs/specs/LAYER4_TRUST_AND_COMPLIANCE.md` (spec is thorough)

**Sub-items:**
- **D15a.** ✅ Fixed S37. `trust.routes.ts` built and mounted. All 8 endpoints live: `POST /trust/sanctions-check`, `GET /trust/sanctions-history/:did`, `POST /trust/sanctions-list`, `POST /trust/sanctions-list/bulk-update`, `GET /trust/stats`, `GET /trust/tax-rates`, `POST /trust/tax-rates`, `POST /trust/tax-calculation`. Confirmed working via curl.
- **D15b.** ✅ Fixed S37. `sanctions_list` seeded with 8 real entries from OFAC, UN, and EU lists (Kim Jong Un, Al-Qaida, ISIS, Viktor Bout, Aum Shinrikyo, Hamas, Gaddafi Estate, plus one inactive test entry).
- **D15c.** ✅ Fixed S37. `POST /identity/register` now runs `checkSanctions()` automatically for KYC registrations. Blocked identities get 403 and are deleted. Flagged identities are logged for review but registration proceeds. Confirmed: sanctions check auto-logged on new KYC registration.
- **D15d.** Marketplace operator dashboard for flagged identities — deferred, post-v1.
- **D15e.** Compliance events for real-time wiring — v1.5, low priority.
- **D15f.** Public sanctions-list transparency page — v1.5.

**Priority:** HIGH. Sprint after B1 (logistics payment) completes. D15a–c are the meaningful trust delivery. D15d–f can follow.

### D34. Two logistics-marketplace issues bundled (ProviderContext identity + opportunities submit state)

**What (part 1):** `ProviderContext` calls `sdk.logistics.searchProviders()` with an `identity_did` filter that the backend doesn't support — the filter is silently ignored and the first provider returned is used, causing wrong provider to load when multiple providers exist (surfaced S34: BitHaul logged in but saw SatsFleet Express data). Workaround shipped S34: client-side `.find()` by `identity_did` after fetching all providers.
**Where:** `logistics-marketplace/lib/contexts/ProviderContext.tsx` `loadProvider()` and `login()`.
**Fix:** Add `GET /api/v1/logistics/providers/me` backend endpoint — looks up provider by authenticated user's DID, returns single result. Then update `ProviderContext` to call that instead of `searchProviders()`.
**Priority:** Medium. Workaround is correct for small provider counts but becomes a full-table scan at scale.
**Status (part 1):** ✅ Fixed S36. `GET /api/v1/logistics/providers/me` added to `logistics.routes.ts` (registered before `/:id` to avoid route shadowing). `ProviderContext` `loadProvider()` and `login()` now fetch this endpoint directly with Bearer token instead of `searchProviders()` + client-side find.

**What (part 2):** Opportunities page "Submit quote" button resets to enabled on page refresh — submitted state is session-local React state only. A provider can submit multiple quotes for the same request across page loads (the backend `submitQuote()` service blocks duplicate pending quotes from the same provider, but only if the previous one is still pending — if it was accepted/rejected, a new one can be created).
**Where:** `logistics-marketplace/app/opportunities/page.tsx` `OpportunityCard` component.
**Fix:** On page load, fetch this provider's existing pending quotes (`GET /logistics/providers/:id/quotes?status=pending`), extract their `product_id`s, and pre-set `quoted=true` for any `OpportunityCard` whose `product_id` matches.
**Priority:** Low. Backend already blocks the most problematic case (duplicate pending from same provider). Cosmetic issue only in normal operation.

### D35. Buyer RFQ quotes and seller standing quotes share the same accepted status on a product — no schema-level distinction

**What:** When a buyer accepts an RFQ quote (L15c), `shipping_quotes` now has two accepted rows for the same product: the seller's standing accepted quote (from L13) and the buyer's chosen logistics quote. `getAcceptedShippingQuote()` in `products.ts` uses `.order().limit(1)` (newest-first, D29 workaround) and picks the buyer's quote, so the cart summary shows the buyer's $8 instead of the seller's $15. CartSummary and product page (L14) then show the wrong price for new buyers who haven't arranged their own logistics.

**Also:** When a buyer abandons checkout mid-flow (removes item from cart, navigates away, or doesn't place the order), the open `quote_requests` row is never cleaned up. On next visit, the polling finds the old accepted quote and skips straight to "Shipping confirmed" state without the buyer re-requesting, which can be confusing or show stale pricing.

**Where:** `quote.service.ts` `acceptQuote()`, `rangkai-marketplace/lib/api/products.ts` `getAcceptedShippingQuote()`, `rangkai-marketplace/lib/api/cart.ts` `getShippingSummaryByVendor()`.

**Fix:** Two parts. (1) Schema: add a `context` column to `shipping_quotes` — `'seller_standing' | 'buyer_rfq'` — set at insert time. `getAcceptedShippingQuote()` then filters to `context = 'seller_standing'` for cart/product display; buyer RFQ accepts only look at `context = 'buyer_rfq'`. (2) Cleanup: when a buyer removes all items of a product from cart, or when an order is placed, close open `quote_requests` rows for that product/buyer (`status = 'closed'`). Also close them on session logout.

**Priority:** Medium-High. Causes incorrect pricing display for other buyers as soon as one buyer has completed an RFQ accept on a product. Needs schema migration — batch with next schema changes.
**Status:** ✅ Fixed S36. Added `context` column (`text NOT NULL DEFAULT 'seller_standing' CHECK IN ('seller_standing', 'buyer_rfq')`) to `shipping_quotes` via Supabase SQL editor. `submitQuote()` sets `context: 'seller_standing'` on insert. `acceptQuote()` computes `finalContext` at accept time by checking for a buyer `quote_requests` row. `getAcceptedQuoteForProduct()` filters to `.eq('context', 'seller_standing')` so product page and cart are never affected by buyer RFQ accepts. Note: the abandoned-checkout cleanup (part 2 of the original fix description) is not yet done — open quote_requests rows are still not closed on cart removal or logout.

### R21. L12 Option B — hard-block publish until a real quote exists
**What:** S32 chose Option A for L12 (collect Incoterm/HS code, seller manually toggles `requireLogisticsQuote`). Option B is stricter: KYC sellers genuinely cannot publish until at least one quote (firm or estimated) exists for the product — turning "Publish" into a multi-step flow (draft → request quotes → wait/select → goes active). Deferred because it depends on L13 (quote review UI) existing first; building the hard gate before there's a UI to review quotes would strand sellers with drafts they can't act on.
**Fix:** Revisit once L13 ships. Decide then whether to enforce.
**Priority:** v1.1, after L13.
**Status:** ✅ Core fixed S39. Gate is Incoterm-aware: KYC seller + DAP/DDP → server refuses draft→active without an accepted seller_standing quote (provider firm or seller estimate); EXW/FOB and anon sellers exempt. Enforced in catalog.routes.ts PUT at status transition only (grandfathered actives untouched). `require_logistics_quote` now derived from incoterm (DAP/DDP→true), toggle removed from form and API schemas; migration applied. ProductForm: draft-first publish (create draft → estimate → gated activate), estimate block DAP/DDP-only, EXW/FOB "buyer arranges freight" note, client-side pre-check, eye-icon toggle surfaces the server's gate message. Tested e2e S39 (curl T1–T5 + UI tests 1–4). **Remaining, designed S39 for S40 (edits drafted in-session, not applied, not tested):** two-door shipping-price UI — explicit "Request quotes from the logistics pool" button (saves draft, broadcasts RFQ, lands on the product's Quotes page) alongside the estimate fields; both doors shown in create mode AND when editing a draft (today the estimate field is create-only, dead-ending returning drafters); seller waiting on pool quotes can interim-add an estimate and publish; block-message copy points to both doors; DAP dropdown annotation gains "(most common — what buyers usually expect)"; shortened estimate copy "Shown to buyers as an estimate — final shipping is confirmed by a real provider quote". Open debate for S40: pool broadcast manual-only (button) vs auto-fire on estimate-publish — Pam leaning automate.

---

## Part 3: Old Process notes (pre-S43)

Bitcoin mnemonic rotation and burned-placeholder cleanup now live, condensed, in `OPERATIONS.md`.

## Process notes

### Test user naming convention
Use thematic names tied to what's being tested. Examples: "Bit*" for Bitcoin payment tests (testBit2, Bitshop, Bitty Buy), "Logi*" for logistics flow tests. Makes ghost data and old test artifacts identifiable in DB queries.

### Bitcoin mnemonic rotation procedure
When a mnemonic needs to be replaced (burned wallet, mainnet launch, security rotation):

1. Generate a fresh 24-word mnemonic on your local machine:
   ```
   node -e "const bip39 = require('bip39'); console.log(bip39.generateMnemonic(256));"
   ```
2. Store the new mnemonic in `.env` as `BITCOIN_MNEMONIC="word1 word2 ... word24"`
3. Set `BITCOIN_START_INDEX=0` in `.env` to start fresh from index 0
4. Restart the API server — `getNextDerivationIndex()` will automatically scan and skip any burned addresses on the new wallet
5. The burn scan writes placeholder rows to `bitcoin_payment_addresses` for each skipped index — these are harmless (the logic correctly skips them) but are noise in queries. Clean them up with:
   ```sql
   DELETE FROM bitcoin_payment_addresses WHERE order_id LIKE 'burned-placeholder-%';
   ```
6. Never reuse a mnemonic from documentation, tutorials, or examples — they are all burned by the developer community worldwide. The `abandon abandon abandon...` mnemonic is BIP39's "test vector zero" — every address derived from it has prior blockchain history.

**Mnemonic storage:**
- **Development/testnet:** `.env` file on local machine is acceptable
- **Production/mainnet:** `.env` on server is NOT sufficient. Mnemonic must also be stored offline — written on paper and kept physically secure, or in a hardware wallet seed phrase backup, or in a password manager with offline export. Never in plain text in version control, cloud notes, or email. A lost production mnemonic = lost vendor funds with no recovery.

**Current state (S29):** Fresh testnet mnemonic generated on Pam's machine, stored in `.env`. The old `abandon abandon...` mnemonic was replaced after its addresses (indexes 0–500+) were all found burned. A separate production mainnet mnemonic exists (referenced in Session 26 handover) stored in password manager — do not use for testnet development.

### Burned placeholder database hygiene
When `getNextDerivationIndex()` scans and skips burned indexes, it writes rows to `bitcoin_payment_addresses` with `order_id` values like `burned-placeholder-0`, `burned-placeholder-1`, etc. These rows are functional (they prevent index reuse) but they pollute queries that aggregate payment data.

After any mnemonic rotation or fresh database setup, clean them up:
```sql
DELETE FROM bitcoin_payment_addresses WHERE order_id LIKE 'burned-placeholder-%';
```

This is safe to run at any time — it only removes placeholder rows, never real order payment rows. Real order rows have UUID `order_id` values (e.g. `f0215cb7-3349-40c2-aab8-1631ef0a4e25`).

### Adding to this doc

```
### XN. Short title
**What:** One sentence describing the issue.
**Where:** File path(s) if known, otherwise "TBD".
**Fix:** What needs to happen.
**Priority:** Low / Medium / Medium-High / High / Highest.
```

### Reviewing this doc

Once a month, or at the start of any session planning a sprint:
1. Re-read 🔴 Broken — fix one if you can
2. Re-read 🟡 Deferred — promote to in-progress if it blocks something
3. Skim 🟢 Roadmap — kill anything no longer relevant

### When something is fixed

Move it under the same number with `**Status:** ✅ Fixed S<session number>.` and a one-line summary. Don't delete — the history is useful.

### D27. Master architecture docs are ~10 months stale, predate the Nostr decision
**What:** `docs/ARCHITECTURE.md`, `docs/whitepaper/WHITEPAPER.md`, and the `docs/specs/LAYER0–6` files haven't been updated in ~10 months — since before the decision to use Nostr as transport (see `docs/NOSTR_ARCHITECTURE_RATIONALE.md`, which *is* current, S29). They don't reflect the actual current schema, terminology (still say "vendor" in places, not "seller"), fee model, or any of L1–L16's real implementation. Pam: "we get smarter as we go" — these docs describe an earlier, less-informed version of the design.
**Where:** `docs/ARCHITECTURE.md`, `docs/whitepaper/WHITEPAPER.md`, `docs/specs/LAYER0_IDENTITY_AND_REPUTATION.md` through `LAYER6_GOVERNANCE.md`, `docs/specs/REF_CLIENT.md`, `docs/PROJECT_STRUCTURE.md`, `docs/diagrams/protocol-architecture.mmd`, `docs/diagrams/transaction-flow.mmd`.
**Status:** ✅ Fixed S44. Replaced by `docs/architecture/` (README, LAYERS, PAYMENTS_AND_FEES, ACTORS_AND_TRUST, LOGISTICS, COMMS_AND_NOSTR, REF_CLIENT, diagrams), a redrafted `docs/whitepaper/WHITEPAPER.md` and a rewritten `PROJECT_STRUCTURE.md`. The old `ARCHITECTURE.md`, `NOSTR_ARCHITECTURE_RATIONALE.md`, `diagrams/*.mmd` and `specs/` were removed or superseded.
**Fix:** Not yet scoped — open question whether this becomes one consolidated whitepaper + architecture doc (specs folded in) or stays as separate whitepaper/architecture/specs. Deliberately not decided tonight, per Pam (S33), to avoid scope creep mid-L15. Revisit as its own session once L15/L16 ship — same "explicitly deferred" pattern as L17's `LOGISTICS_ARCHITECTURE.md` consolidation was for L16.
**Priority:** Medium. Not blocking any current build work, but the drift is compounding — every session since S29 has been adding real decisions (fee model, terminology, Nostr rationale, this session's consolidation-vs-hub principle) that these master docs don't capture.

### B30. Search text is placed directly in the filter string
**What:** `.or('name.ilike.%${query}%, ...')` puts user input in the filter. A comma or bracket may break or alter it. Not tested.
**Where:** `search.service.ts` (line 211), and `getSuggestions`.
**Fix:** Escape, or replace with the database function from B29. Test with commas and brackets first.
**Status:** ✅ Fixed S44. Found larger than described: on the live `product_index`, searches such as `toys, games`, `red, green` and `24" ruler` made PostgREST refuse the query, a 500 on the public search endpoint. `buildTextSearchFilter()` now normalises the text, quotes and escapes it for the filter grammar and escapes LIKE wildcards. 17 unit tests, and live read-only checks on four hostile and three ordinary searches after the fix. Commit `d6a0fc5` (the fix) and `6104ea4` (a root `jest.config.js` so the tests can run). B29 replaces the whole text match and supersedes this. Done by the Pollen agent on Buzz, reviewed by Claude, merged by Pam.
**Priority:** Medium-High.

### B36. A rating caps the reputation score at 100, though the maximum is 500
**What:** `updateReputationFromRating` adds or subtracts a few points and then clamps to 0 to 100. The reputation formula has a maximum of 500. A seller at 300 falls to about 100 after one rating. It also writes the score directly, bypassing the formula (B43), and it looked the row up by `did`, a column the table does not have (B41).
**Where:** `src/core/layer4-trust/rating.service.ts` (lines 250 to 290), `layer0-identity/types.ts` (`DEFAULT_REPUTATION_PARAMS`).
**Fix:** Record the rating as a reputation event and recalculate with the formula. Check the column name.
**Status:** ✅ Fixed in code S44, but not yet reachable. The 0-100 clamp is gone: the cap is now `DEFAULT_REPUTATION_PARAMS.maxScore` (500), and the formula in `calculateReputationScore` is untouched; only the cap changed, per Pam. This does not mean ratings now move reputation: the same function looks the row up by `did`, and Pam confirmed in S44 that `reputations` has no `did` column, so the select fails, its error is discarded and the function returns before it ever reaches the cap. A rating currently writes nothing at all (B41). The score is still written directly rather than recalculated (B43), and the average-rating write in this path can store 0 (B42). 7 unit tests, 3 of which fail against the old clamp; they pass because the stub row carries both `did` and `vendor_did`, which is exactly what B41 must put a stop to. Done by the Pollen agent on Buzz, reviewed by Claude, merged by Pam.
**Priority:** Medium-High.

### B41. The rating path looks up `reputations` by `did`, so a rating writes nothing
**What:** `RatingService.updateReputationFromRating` selects the reputation row with `.eq('did', userDid)` (`rating.service.ts:261`) and updates it with `.eq('did', userDid)` (`:295`), but `reputations` has no `did` column. Pam ran the query in S44; the columns are `id`, `vendor_did`, `score`, `metrics`, `history`, `recent_events_hash`, `last_updated`. Every other place that touches `reputations` uses `vendor_did`: `reputation.service.ts:35` and `:400`, `proof.service.ts:339`, `search.service.ts:374`, and the row is created with `vendor_did: did` (`identity.service.ts:362`). So the select fails, and its error is discarded (`const { data: reputation } = ...`: no `error` is read), `reputation` is null and the function returns before it reaches the score. **A rating currently writes nothing at all**: no score, no metrics. The B36 cap is real code but unreachable on a real record, and the old symptom (300 falling to 100) never happened live. The update's `.eq('did', ...)` is wrong the same way and would still match nothing if only the select were fixed.
**Where:** `src/core/layer4-trust/rating.service.ts` (lines 253 to 297).
**Fix:** Use `vendor_did` in both queries, and read the select's `error` instead of dropping it, so a wrong column fails loudly next time.
**Status:** ✅ Fixed S44. Both queries now filter on `vendor_did`, the column the table has (Pam confirmed the columns in S44: `id`, `vendor_did`, `score`, `metrics`, `history`, `recent_events_hash`, `last_updated`), and the select's and the update's errors are read, so a bad column fails the rating loudly instead of writing nothing — `PGRST116` (no reputation row yet) still returns quietly, because that is a normal case. The B36 stub now models the real table: the row holds `vendor_did` only, and a filter on a column the table does not have is rejected, so putting `.eq('did', ...)` back fails a test. 11 tests in that file, 9 of which fail on the old code. This makes the rating write reach a real row for the first time, which is why B42 and B43 stay open and come next. Done by the Pollen agent on Buzz, reviewed by Claude, merged by Pam.
**Priority:** High. Moved up from the B36 report: on a real record a rating changed nothing at all.

### B40. `JwtPayload.type` uses the wrong vocabulary, one `tsc` error at the root
**What:** `JwtPayload.type` was `'user' | 'client' | 'service'`, but every token is signed with `type: identity.type` (`'kyc' | 'nostr' | 'anonymous'`). `catalog.routes.ts:305` compares `req.user?.type` with `'kyc'`, which was the only `tsc` error at the root. It worked at runtime; only the type was wrong.
**Where:** `src/api/core/auth.ts` (`JwtPayload` line 17, `TokenManager.generateToken` line 43), `src/api/routes/catalog.routes.ts` (line 305), and 17 `TokenManager.generateToken` call sites in eight files under `scripts/`: `diagnose-websocket.ts` (1), `test-catalog-routes.ts` (2), `test-governance-routes.ts` (4), `test-identity-routes.ts` (1), `test-logistics-routes.ts` (2), `test-order-routes.ts` (3), `test-trust-routes.ts` (2), `test-websocket.ts` (2).
**Fix:** Make the union say what tokens really carry.
**Status:** ✅ Fixed S44. The five `jwt.sign` sites (`identity.routes.ts:150`, `:167`, `:229`, `:241`, `:301`) sign `identity.type`, or a value carried over from a refresh token that was signed the same way. The second signing path, `TokenManager.generateToken` (`auth.ts:43`), is called by 17 sites in eight `scripts/` files, and every one of them passed `type: 'user'`. Nothing signs or passes `'user'`, `'client'` or `'service'` now, so the union is `IdentityType` (`'kyc' | 'nostr' | 'anonymous'`, imported type-only from `layer0-identity/types`) and `catalog.routes.ts:305` typechecks as written with no other comparison changed. In `src/` this is type only: no signing, verification, secret, expiry or runtime change. In `scripts/` the payload value is now `'anonymous'` instead of `'user'`, which behaves identically, because the only code that reads `type` is the `=== 'kyc'` publish gate (`catalog.routes.ts:305`) and the refresh route, and these are access tokens for neither. The root `tsc` baseline is now 0 errors, down from 1, but `scripts/` is not in the root `tsconfig.json` (`include: ["src/**/*"]`), so that 0 never covered it: a throwaway tsconfig including `scripts/**/*` reported 2 errors on `main` (the root B40 error and one unrelated pre-existing `'shipment' is possibly null`), 6 on this branch before the script fix (those 2 plus five `TS2322 Type '"user"' is not assignable to type 'IdentityType'`) and 1 after it (the unrelated one, `test-logistics-routes.ts:382`). Only 5 of the 17 sites produced a compile error, because the other twelve cast the payload `as any` at the call site, so the compiler never checked their value. Corrected S44 after review: the first version of this entry said the helper had no callers, having searched only `src/`. Done by the Pollen agent on Buzz, reviewed by Claude, merged by Pam.
**Priority:** Low-Medium.

### B38. `npm test`: the API health test cannot load without test environment variables
**What:** B30 (commit `6104ea4`) added a root `jest.config.js` (ts-jest, node, tests under `src`), so `npm test` now runs TypeScript tests. `src/api/__tests__/health.test.ts` fails to load: it imports the whole API, and the `Config` constructor validates required environment variables at import (`src/api/core/config.ts:60`, reached from `src/api/index.ts:15`). Before B30 no test under `src` ran at all.
**Where:** `src/api/__tests__/health.test.ts`, `src/api/core/config.ts`, `jest.config.js`.
**Fix:** Supply test-only environment values (a jest setup file or `.env.test` with fake values; never real keys), or stop the test importing the whole API. Decide which.
**Status:** ✅ Fixed S44. A root `jest.setup-env.js`, registered in `jest.config.js` under `setupFiles`, now supplies the seven variables `envSchema` requires before a test file imports the app: `NODE_ENV=test`, `SUPABASE_URL=http://localhost:54321`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_KEY`, `JWT_SECRET`, `API_KEY_SALT` and `PROOF_SIGNING_KEY`, all obviously fake `test-only-...` values long enough for the schema's minimums. The values are assigned unconditionally, never "set if missing", so a shell that happens to hold real credentials cannot point the tests at the real database. Nothing else changed: the schema, the app and `health.test.ts` are untouched, and the health test still imports the real app. The suite now loads and runs 8 tests, 7 of which pass; the eighth is the CORS expectation, which the app does not meet because the expectation is stale, and it is now B48. Importing the app makes no network call (the Supabase client is created lazily and no query runs) and does not start the scheduler, which lives inside `startServer()`; it does start a 30-second WebSocket heartbeat that keeps the process alive, now B49. On this branch `npm test` is 2 suites passed, `health.test.ts` loading and running rather than failing to load, 35 tests passed of 36. Done by the Pollen agent on Buzz, reviewed by Claude, merged by Pam.
**Priority:** Low-Medium.

### B48. The health suite's CORS test expects a header the `cors` package never sends
**What:** The health suite asserted `access-control-allow-origin` on a `GET /health` that carried no `Origin` header. `src/api/index.ts` configures `cors({ origin: config.corsOrigins })`, and `corsOrigins` is `CORS_ORIGINS` split on commas (`config.ts`), defaulting to `['http://localhost:3001']`. The `cors` package echoes back only an `Origin` that is in the allowed array, and sets no `Access-Control-Allow-Origin` at all when the request carries no `Origin` header; supertest sends none, and a browser never sends a cross-origin CORS request without one. The expectation was stale, the middleware correct.
**Where:** `src/api/__tests__/health.test.ts` (the CORS block), `jest.setup-env.js`; `src/api/index.ts` and `src/api/core/config.ts` were read and left unchanged.
**Fix:** Decide whether the test or the middleware is wrong.
**Status:** ✅ Fixed S44. The test now sends an allowed `Origin` and keeps its assertion, and a second case shows a foreign `Origin` gets no header. The allow-list is read from the same `CORS_ORIGINS` variable the app reads, stated explicitly in `jest.setup-env.js` as one fake host (`http://test-only-allowed-origin.example`), so the cases do not rest on the schema's default. The middleware is unchanged, not relaxed. `npm test` is 3 suites, 37 passed, none failing; with a throwaway `origin: true` (not committed) the foreign-origin case fails with `Received: "https://test-only-foreign-origin.example"`. Done by the Pollen agent on Buzz, reviewed by Claude, merged by Pam.
**Priority:** Low.

### B49. Importing `src/api/index.ts` starts a WebSocket heartbeat timer that outlives the caller
**What:** The module called `initializeWebSocket(httpServer)` at import, which constructs `WebSocketManager`, and its constructor called `startHeartbeat()`, a 30-second `setInterval` that was never `unref()`ed. Consequences in tests: `npm test` ended with `A worker process has failed to exit gracefully and has been force exited`, and a run of a single test file without `--forceExit` never exited at all. `--detectOpenHandles` reported exactly one handle, that interval. It was not a network call: the HTTP server was created but never listened, no client ever connected, and the interval's body iterated an empty client set. The scheduler is not started at import either: `initializeScheduler` is only called inside `startServer()`.
**Where:** `src/api/index.ts` (import-time `initializeWebSocket`, line 129), `src/api/websocket/server.ts` (`startHeartbeat`, and the interval on line 313).
**Fix:** `unref()` the heartbeat interval, so the timer alone keeps nothing alive.
**Status:** ✅ Fixed S44. `startHeartbeat` now calls `this.heartbeatInterval.unref()` straight after creating the interval; `shutdown()` still clears it. In production the listening HTTP server holds the process open, so nothing changes there. Checked twice with a throwaway script (deleted, never committed) that imports the app and listens on an ephemeral local port without calling `startServer()`: listening and closing immediately, the process exits on its own in 1s; the same script left listening with no timer is still running at 15s, so it is the server, not the heartbeat, that holds a serving process open. A new test, `src/api/__tests__/websocket-heartbeat.test.ts`, asserts `heartbeatInterval.hasRef()` is false; on the unfixed code it fails with `Expected: false, Received: true`, and a run of it without `--forceExit` was still running at 60s. After the fix that run exits on its own in about 5s, a `health.test.ts` run without `--forceExit` exits in 7s, and `npm test` no longer prints the force-exit warning: 4 suites, 38 passed. Reported, not fixed: the duplicate SIGTERM/SIGINT handlers, now B50. Done by the Pollen agent on Buzz, reviewed by Claude, merged by Pam.
**Priority:** Low.

### B17. Buyer product page silently swallows a broken `sdk.identity.getIdentity` call
**What:** `getVendorIdentity()` in `products.ts` try/catches `sdk.identity.getIdentity()`, returning null on failure — which is why the page never visibly broke from this before. **Confirmed S33, post-B18-fix:** the error persisted even after `packages` build was cleaned, `packages/sdk` rebuilt, and the stale `node_modules` copy force-reinstalled (D25's workaround). Same shape as D22 — this is a real missing/misnamed method on `IdentityModule`, not a stale-build symptom.
**Where:** `rangkai-marketplace/lib/api/products.ts` `getVendorIdentity()`; `packages/sdk/src/modules/identity.ts` (not yet viewed — need to see it to confirm the correct method name, same way D22 was resolved by viewing `catalog.ts`).
**Fix:** View `packages/sdk/src/modules/identity.ts`, find the real method name (or confirm it needs adding), fix the call site.
**Priority:** Low — degrades gracefully (D30's cart-vendor-name issue is the visible symptom that made this worth fixing sooner rather than later, but nothing crashes).
**Status:** ✅ Fixed S44. `getVendorIdentity()` now calls `sdk.identity.getByDid`, the method that exists in `packages/sdk/src/modules/identity.ts` (`GET /identity/:did`). One line in `rangkai-marketplace/lib/api/products.ts:155`; `rangkai-marketplace` `tsc` went from 15 to 14 errors. Commit `678e8a6`. The route returns public fields only unless the caller is the owner or holds `identity:read`, which default login tokens do not, so the vendor name comes from the public profile only. Done by the Pollen agent on Buzz, reviewed by Claude, merged by Pam.
**Priority:** Low.

### D26. Backend package's `tsc` output lands at repo root, not inside `packages/`
**What:** `packages/`'s `tsconfig.json` has `outDir` configured such that `npm run build` writes compiled output to `C:\Users\chris\marketplace-protocol\dist\` (repo root) rather than `packages/dist/`. Only noticed S33 because this was the first time that build succeeded all session (see B18) — first time `tsc` actually wrote anything. Purely a build-output location surprise, not a functional bug.
**Where:** `packages/tsconfig.json` (`outDir` / `rootDir` settings — not yet viewed to confirm the exact misconfiguration).
**Fix:** Set `outDir` to a path scoped inside `packages/` (e.g. `packages/dist`) so build artifacts don't leak into the repo root, where they could accidentally get committed or confused with `packages/sdk`'s separate `dist/`.
**Priority:** Low. Cosmetic/organizational, not causing any functional issue currently.
**Status:** ✅ Closed S44, misdiagnosed. There is no `packages/tsconfig.json`; `packages/` holds only `sdk`. The root `tsconfig.json` `outDir` is the backend build, so root `dist/` is correct by design. Checked by the Pollen agent in the S44 triage, confirmed by Claude, approved by Pam.

### D33. `dist/` folder at repo root is stale backend build output
**What:** `C:\Users\chris\marketplace-protocol\dist\` appeared after B18 was fixed in S33 and the backend `packages/` build ran successfully for the first time. This is the D26 symptom — `packages/tsconfig.json` writes output to repo root instead of inside `packages/`. Correctly covered by `dist/` in `.gitignore`, so it won't be committed.
**Where:** `C:\Users\chris\marketplace-protocol\dist\`, `packages/tsconfig.json`.
**Fix:** Fix `outDir` in `packages/tsconfig.json` to write inside `packages/` (see D26). Then delete the root `dist/` folder. Safe to delete now — it's just compiled output, always regenerable with `npm run build`.
**Priority:** Low. Cosmetic, not causing any functional issue. Bundle with D26 when that gets scheduled.
**Status:** ✅ Closed S44, misdiagnosed with D26. Root `dist/` is the backend build output, gitignored (`.gitignore:5`) and regenerable with the build. Nothing to patch; delete it locally if you want it gone.

### D32. `keys/` folder at repo root contains generated PEM key pair from early identity setup
**What:** `C:\Users\chris\marketplace-protocol\keys\` contains `private.pem` and `public.pem` generated 19/10/2025. Not committed (correctly covered by `keys/` and `*.pem` in `.gitignore`), but the folder is sitting in the working tree with no cleanup plan.
**Where:** `C:\Users\chris\marketplace-protocol\keys\`
**Fix:** Confirm these keys are no longer needed (check whether any `.env` or service references them). If unused, delete the folder. If still needed, document what they're for in a comment in `.env.example`.
**Priority:** Low. Not a security risk (gitignored), but mystery key material in a repo root is worth understanding.
**Status:** ✅ Closed S44. Pam searched `.env` for `private.pem`, `public.pem` and `keys/` and found nothing; `git grep` on `caeaede` outside `docs/` finds only `scripts/generate-keys.ts`, which writes the two files (lines 31 and 32); nothing reads them. The folder was gitignored local key material from the early identity setup, deleted by Pam as local housekeeping.

### B44. The rating path changes a reputation row without updating `last_updated`
**What:** `updateReputationFromRating` wrote `score` and `metrics` and left `last_updated` alone. The column exists (confirmed S44) and is set when the row is created (`identity.service.ts:380`, `last_updated: new Date()`) and on every recalculation (`reputation.service.ts:398`). So after a rating the score moved while the `lastUpdated` the API returns (`reputation.service.ts:417`) still reported the creation or last recalculation time. This only became visible now: until B41 was fixed the update reached no row (B41 fixed S44).
**Where:** `src/core/layer4-trust/rating.service.ts` (`updateReputationFromRating`, the update on `reputations` at about line 301).
**Fix:** Set `last_updated` in the same update, or confirm that a database trigger already does it (for example `moddatetime` on `reputations`) and close this as not a bug.
**Priority:** Low.
**Status:** ✅ Fixed S44. The rating's update to `reputations` now sets `last_updated: new Date()` in the same statement that writes `score` and `metrics` (a `Date`, the form `identity.service.ts:380` uses), so `Reputation.lastUpdated` moves with the score. Two tests in `src/core/layer4-trust/__tests__/rating-reputation-cap.test.ts` (13 in that file now): the first fails on the old code (`Expected: > 1795132800000 / Received: 1795132800000`, the seeded creation time), the second checks that a failed update does not stamp the timestamp. Whether a `moddatetime` trigger would also have set it stays unverified — triggers are database state and this branch had no live access — but writing the column is correct either way. Done by the Pollen agent on Buzz, reviewed by Claude, merged by Pam.

### D57. Order status changes are logged as "system", not the person
**What:** `updateStatus` wrote `changedBy: 'system'` on every order status change, whatever route called it, so `order_status_log.changed_by` could never say who marked an order shipped, delivered, completed or cancelled, which is what a dispute needs. The person was already known at every route: `order.routes.ts` computes `userDid` with `getUserDid(req)` before it calls the service.
**Where:** `src/core/layer2-transaction/order.service.ts` (`updateStatus`, the log write at about line 214), `src/core/layer2-transaction/types.ts` (`UpdateOrderStatusRequest`), the six routes in `src/api/routes/order.routes.ts`, the two payment webhooks (`btcpay.routes.ts`, `stripe.routes.ts`), `src/api/scheduler.ts`, and the test scripts that call the wrappers directly (`scripts/test-layer2.ts`, `scripts/test-layer3.ts`).
**Fix:** `UpdateOrderStatusRequest` now requires `changedBy`, and `updateStatus` logs it rather than the literal `'system'`. Each wrapper takes the actor: `markAsPaid(orderId, paymentId, changedBy)`, `markAsShipped(orderId, trackingNumber, logisticsProviderId, changedBy)`, `markAsDelivered(orderId, changedBy)`, `completeOrder(orderId, changedBy)`; `confirmOrder` (the vendor's DID) and `cancelOrder` (the canceller) already took one and now log it. `changedBy` is appended last everywhere, because a tracking number is a string too and inserting it earlier would let `markAsShipped(id, 'TRACK123456')` compile with the tracking number as the DID. Where no person acted (a Stripe or BTCpay webhook, or the scheduler confirming an on-chain payment) the caller passes `'system'` explicitly.
**Priority:** Medium.
**Status:** ✅ Fixed S45. Nine tests in `src/core/layer2-transaction/__tests__/order-status-changed-by.test.ts` drive the same methods the routes call, against a stub that models `orders` and `order_status_log` and rejects a column the table does not have; seven fail on the old code (`Expected: "did:rangkai:buyer-1" / Received: "system"`). `npm test` 5 suites / 42 tests to 6 / 51, root `tsc` 0, `rangkai-marketplace` `tsc` 14. The column list in that stub comes from the queries in the service, not from `information_schema`; `changed_by` itself is not a new column. Side effect outside the item: the marketplace timeline renders the first 30 characters of `changed_by`, so it now shows a truncated DID where it used to show "system" (recorded as D66). Done by the Pollen agent on Buzz, reviewed by Claude, merged by Pam.

### B51. Neither Next app has a test runner
**What:** `rangkai-marketplace` and `logistics-marketplace` have no jest config and no test files, so a frontend fix can only be checked by `tsc`, which does not see behaviour. Found by the S44 triage (`working/triage.md`): the frontend items it names (D28, D30, D34, D35, R22) sit in class B for that reason alone.
**Where:** both app folders (`package.json`, a new `jest.config`, a setup file).
**Fix:** Add jest with `next/jest` and `@testing-library/react` to each app, plus one smoke test per app that renders a real component, so the runner is proven to work. Wire each into that app's `npm test`. Do not change any app behaviour in the same branch. Report the new `tsc` and test baselines.
**Priority:** Medium. It unlocks the frontend items for the agent with real evidence. Approved by Pam, S44; pre-approved for stage 2.

**Status:** ✅ Fixed S45. Both apps now have jest via `next/jest` (the SWC transform Next uses, and the `@/*` alias read from `tsconfig.json`), `jest-environment-jsdom`, `@testing-library/react`, `@testing-library/dom` and `@testing-library/jest-dom`, a `jest.config.js` and a `jest.setup.ts` each, and `npm test` wired to jest. One smoke test per app renders a real component: `__tests__/smoke.test.tsx` renders `OrderStatus` in `rangkai-marketplace`, and `ProviderHeader` inside the app's own `ProviderProvider` with `next/navigation` mocked in `logistics-marketplace`. Both pass; a deliberately wrong assertion fails, so the runner really runs assertions. No app behaviour changed. `tsc` baselines are unchanged: 14 in `rangkai-marketplace` (B23) and 8 in `logistics-marketplace` (pre-existing SDK type drift, now recorded). The root `npm test` stays at 6 suites / 51 tests because the root config's `roots` is `src/` only; each app's own `npm test` is 1 suite / 1 test. Done by the Pollen agent on Buzz, reviewed by Claude, merged by Pam.
**Later (S47):** those counts are as of S45. Since D66, `rangkai-marketplace` `npm test` is 2 suites / 19 tests; `logistics-marketplace` is still 1 / 1.

### D71. Every payment path marks the order paid and creates its escrow in two separate steps
**What:** `/orders/:id/pay`, both Stripe webhook sites, the BTCPay webhook, the scheduler's Bitcoin monitor and the Bitcoin payment-status route (B52) call `markAsPaid` and then `createEscrow`. If the second step fails, the order is `paid` with `escrow_status = held` but has no escrow row, and nothing on our side retries it: the scheduler's repeat `markAsPaid` throws (`paid` to `paid`). Whether a webhook retry would repair it was not checked. This breaks the rule that `paid` means escrow held (B52). Found S45 by reading the code; not observed in data. The 7-days-from-payment versus after-delivery hold conflict is already B33.
**Where:** `src/core/layer2-transaction/order.service.ts` (`markAsPaid`), `src/api/routes/order.routes.ts` (`POST /:id/pay`), `stripe.routes.ts`, `btcpay.routes.ts`, `bitcoin.routes.ts`, `src/api/scheduler.ts`.
**Fix (decided, Pam, S45):** a database function, `mark_order_paid_with_escrow(order id, payment id, changed-by, escrow rules jsonb, release time)`. Inside one transaction it locks the order row; returns "already done" and changes nothing if the order is paid and has an escrow; refuses anything that is not `payment_pending`; sets `status = paid`, `payment_status = completed`, `paid_at`, `escrow_status = held`; writes the `order_status_log` row with the actor; and inserts the escrow with the amount read from the order's `total` inside the function, never from the caller. The caller computes the rules and the release time, so B33 stays out of the SQL. Security, required in every such function: `set search_path = public`; revoke execute from public, anon and authenticated; grant it to `service_role` only. Errors carry SQLSTATEs `RK400` (no valid total), `RK404` (no such order), `RK409` (wrong state, or an escrow already exists for a `payment_pending` order). Draft and manual test: `supabase/migrations/0001_mark_order_paid_with_escrow.sql` and `supabase/tests/0001_mark_order_paid_with_escrow.test.sql`; tested S45 by Claude against a local Postgres rebuilt from Pam's introspection output (12 checks, and the checks fail when the function is broken), **and on the real database by Pam, 3 Dec 2026: all 12 checks PASS inside a deliberate rollback, nothing left behind; the function exists live (commit `95a5b3a`) and only `service_role` can execute it (confirmed in the function-grants output)**. Code (the function now exists and has passed, so this can start): `OrderService.markAsPaid` calls the function with `supabase.rpc`, and every caller stops calling `createEscrow` separately; the D57 tests that exercise `markAsPaid` are rewritten to stub `rpc`. A repeat `markAsPaid` on a paid order no longer throws. Rollout: Pam creates the function first, then merges the code. Built together with B52, under the named exception in `agent_brief.md`: Claude reads every line, Pam approves the patch. The agent never writes to the live database and never uses a service key.
**Priority:** High, before real funds. Related: B52, D70, B28, B32, B33.

**Status:** ✅ Fixed S45. `OrderService.markAsPaid` is now one `supabase.rpc('mark_order_paid_with_escrow', …)` call with `DEFAULT_ESCROW_RULES`, the caller's actor and `p_release_at` = now + `holdDuration` (7 days, unchanged), returning `{ result, order_id, escrow_id }`. `already_done` counts as success; RK400, RK404 and RK409 are thrown as `OrderPaymentError` with the function's own message and mapped to 400/404 by `toPaymentApiError` in `src/api/core/errors.ts`; any other error is rethrown, never swallowed. The five caller groups — `POST /orders/:id/pay`, both Stripe webhook sites, the BTCPay webhook and the scheduler's Bitcoin monitor — no longer call `createEscrow` at all (the test script `scripts/test-layer2.ts` follows), and the pay route returns the function's `escrow_id`. The `createEscrow` call removed from `scripts/test-layer2.ts` is not replaced: the function now creates the escrow, so a second call would hit the unique index. Tests: `src/core/layer2-transaction/__tests__/mark-order-paid.test.ts` (nine tests) stubs `rpc` with a transcription of the function — lock-free but single-threaded, `already_done`, refusal outside `payment_pending`, one escrow per order, one history row per call — and the shared stub in `__fixtures__/fake-supabase.ts` also rejects a column the `escrows` table does not have. Eight of the nine fail when the pre-D71 body is put back (the ninth is the stub's own column guard); the B52 empty-total case fails because the old code marks the order paid. `npm test` 6 suites / 51 to 7 / 60, root `tsc` 0, `rangkai-marketplace` `tsc` 14. Not verified: the real database, real locking between the route and the scheduler, and the routes' runtime behaviour. Done by the Pollen agent on Buzz, for review by Claude and merge by Pam. **Live check (Pam, 4 Dec 2026):** the merged code paid a real sandbox order through `POST /orders/:id/pay`: the order became `paid` with `escrow_status = held`; one escrow `{amount: 10, currency: USD}`, status `held`, release 7 days after the hold; one history row `payment_pending` to `paid` by the buyer's DID with a `paymentId`. Not exercised live: Stripe, BTCPay, the scheduler, the Bitcoin route, and the RK404/RK409 error mapping.

### B52. Bitcoin payment-status route marks the order paid and writes an empty escrow
**What:** When `GET /bitcoin/payment-status/:orderId` finds a confirmed payment, it updates the order with a direct write (`status: 'paid'`, `payment_status`, `paid_at`, but not `escrow_status`) and inserts an escrow row whose amount is built from `order.total_amount` and `order.total_currency`. `orders` has no such columns (it has `total`, jsonb), so the amount is empty. Both writes ignore their errors. The marketplace calls this route (`rangkai-marketplace/app/api/orders/[id]/bitcoin-status/route.ts`).
**Confirmed S45 by Pam's read-only queries:** the `escrows` table has one row, `amount = {}`, status `held`, for order `f0215cb7-3349-40c2-aab8-1631ef0a4e25`, a 10.3 USD test order from 11 June that is `paid` with `escrow_status = none`. Only this route produces that pair, so the route is the proven source. `escrows` columns: id, order_id, amount, status, rules, held_at, release_scheduled_at, released_at, refunded_at, dispute_id. A unique index `escrows_order_id_key` on `order_id` means a second escrow for an order is impossible (the insert fails).
**The race:** if this route marks the order paid before the scheduler's Bitcoin monitor does, the scheduler's `markAsPaid` throws (`paid` to `paid` is not a valid transition) and its correct escrow, built from the real total, is never created. This route's empty row is then the only one.
**What "paid" means (rule, Pam, S45):** for the buyer, paid means the money has left them; for the seller and the ecosystem it means the money is held in escrow until the order is delivered and the hold has passed. So `paid` must always mean "escrow held": every path that sets `paid` must also set `escrow_status = held` and create exactly one escrow with the real amount (see D71 for the other paths).
**Where:** `src/api/routes/bitcoin.routes.ts` (`GET /payment-status/:orderId`, the order update and the escrow insert, about lines 160 to 185).
**Fix (decided, Pam, S45; revised the same day):** after D71's database function exists, the route becomes one call to `OrderService.markAsPaid` with the actor `system:bitcoin-route`, and surfaces every error. The function makes a repeat call safe (it returns "already done" for an order that is paid and has its escrow) and creates the escrow from the order's own total, so the route no longer builds an amount. Built together with D71. Do not repair or delete the existing bad escrow row or its test order: that is a live database write, which Pam decides after this is fixed (D72). Do not change the escrow hold timing (B33). Built by the agent under a named exception (`agent_brief.md`): Claude reads every line, Pam approves the patch.
**Priority:** High, before real funds.

**Status:** ✅ Fixed S45. `GET /bitcoin/payment-status/:orderId` no longer writes the order row or inserts an escrow itself. When the payment is confirmed and the order is still `payment_pending`, it makes one `OrderService.markAsPaid(orderId, txid, 'system:bitcoin-route')` call: the amount is read from the order's own `total` inside the database function, so the `{}` escrow this route produced cannot be produced again, and the unique index cannot be hit by a second row. The `payment_pending` guard stays, the errors are surfaced through `toPaymentApiError`, and the order's `escrow_status` is now set with the escrow, which the old direct write also missed. The live bad escrow row and its test order were left untouched, as instructed (D72). Evidence: the branch's mark-paid suite (nine tests) covers the function's empty-total refusal on the same `markAsPaid` path the route calls, and root `tsc` is 0; the route itself has no test, because it constructs `BitcoinService` and needs an authenticated request, so exercising it needs a refactor or a database. Not verified: the live route, a real payment, polling concurrency between this route and the scheduler. Done by the Pollen agent on Buzz, for review by Claude and merge by Pam. **Live check (Pam, 4 Dec 2026):** the merged code paid a real sandbox order through `POST /orders/:id/pay`: the order became `paid` with `escrow_status = held`; one escrow `{amount: 10, currency: USD}`, status `held`, release 7 days after the hold; one history row `payment_pending` to `paid` by the buyer's DID with a `paymentId`. Not exercised live: Stripe, BTCPay, the scheduler, the Bitcoin route, and the RK404/RK409 error mapping.

### D68. A delivery scan writes the order's status directly
**What:** `TrackingService.handleDelivery` (reached when a shipment is set to `delivered` and from `addProofOfDelivery`) sets `orders.status = 'delivered'` with a direct write. It skips the state machine and writes no `order_status_log` row; an error is only logged. Split from D67, S45 (D67a).
**Where:** `src/core/layer3-logistics/tracking.service.ts` (`handleDelivery`, about lines 365 to 385).
**Fix (decided, Pam, S45):** route it through `OrderService.updateStatus`, enforcing `VALID_STATE_TRANSITIONS`; the table is not widened. A scan on a `confirmed` or `processing` order steps through `shipped`, then `delivered`, with both changes logged, actor `system:tracking`. A scan on a `shipped` order logs one change. If the transition is still invalid (for example the order is `paid`), leave the order unchanged, log a warning and keep the shipment's own delivery record; do not force the status.
**Priority:** Medium-High. Normal stage-2 work now that the decision is made.

**Status:** ✅ Fixed S45. `ShipmentService.handleDelivery` no longer writes `orders` itself: it reads the order and walks it through `OrderService.updateStatus` with the actor `system:tracking`, so each step writes its own `order_status_log` row and its timestamp. A `confirmed` or `processing` order steps to `shipped`, then `delivered`; a `shipped` order logs one change; an order already `delivered` is left alone without its delivery time being rewritten; an order the state machine cannot move (`paid`, `completed`, `cancelled` and so on) keeps its status and logs a warning, and so does a shipment with no order, which the real table allows (`shipments.order_id` is nullable although Layer 3's `Shipment` declares a string). `VALID_STATE_TRANSITIONS` is untouched. The shipment's own record - `shipments.status = 'delivered'` plus its `tracking_events` row - is written by the caller before this runs, so it stays in every case, including the refused ones. Errors other than an invalid transition are not caught, so they surface instead of being logged and dropped. Tests: `src/core/layer3-logistics/__tests__/tracking-delivery.test.ts`, ten tests driving the public `ShipmentService.updateStatus` and `addProofOfDelivery` against the shared stub, which now also holds `shipments` and `tracking_events`; nine of the ten fail against the pre-D68 body (the tenth is the stub's own column guard). Also covered: a stored status outside the union warns instead of making `isValidTransition` throw a TypeError after the shipment was already marked delivered. All four tables' column lists in the stub come from Pam's `information_schema` output of 4 Dec 2026. `npm test` 7 suites / 60 to 8 / 70, root `tsc` 0. Not verified: the live database, the routes that call the service, a real carrier webhook, and a scan racing a vendor's own status change for the same order (the stub has no transactions). Done by the Pollen agent on Buzz, for review by Claude and merge by Pam.

### D69. Automated status changes are all logged as plain 'system'
**What:** D57 made every caller say who acted. The automated callers passed `'system'`: the Stripe webhook (two sites), the BTCPay webhook and the scheduler's Bitcoin monitor, so a reader of the history could not tell which automation acted. Split from D67, S45 (D67b).
**Where:** `src/api/routes/stripe.routes.ts`, `src/api/routes/btcpay.routes.ts`, `src/api/scheduler.ts`, and the D57 test that pinned `'system'` (`src/core/layer2-transaction/__tests__/order-status-changed-by.test.ts`).
**Fix:** the three existing callers now pass a prefixed actor: `system:stripe` at both Stripe sites (`payment_intent.succeeded` and `checkout.session.completed`), `system:btcpay` in the BTCPay webhook, and `system:bitcoin-monitor` in the scheduler's Bitcoin monitor. The other actors in this family belong to their own items (`system:bitcoin-route`, B52; `system:tracking`, D68; `system:dispute`, D70), and `UpdateOrderStatusRequest`'s comment now lists all six. `OrderService` is unchanged: it still records whatever actor string it is given. Old `'system'` rows are not rewritten, and the dispute service's plain `'system'` at `dispute.service.ts:134` is left alone for D70, which owns it.
**Priority:** Medium. Needed before D66. Normal stage-2 work.
**Status:** ✅ Fixed S45. Four literals and their comments changed in three route/scheduler files, plus the type comment; no logic change. The D57 test that pinned `'system'` now pins `system:stripe` and asserts the service stores a prefixed actor verbatim, and that test file's header no longer claims the `orders` and `order_status_log` column lists were unread - they were read back on 4 December 2026 (S45), which is what the shared stub now cites. `docs/architecture/payments_and_fees.md` no longer lists this as a gap. `npm test` 8 suites / 70 tests before and after (no test count change; one test's content changed), root `tsc` 0. Not verified: that each call site passes the right prefix. A test of the callers needs the Stripe and BTCPay signature adapters mocked, and the scheduler's path needs a stub for `bitcoin_payment_addresses` whose columns have not been read back, so those literals were read, not executed; the service path that stores them is tested. Done by the Pollen agent on Buzz, for review by Claude and merge by Pam.

### B56. Anyone logged in can mark any shipment delivered or cancel it
**What:** `PUT /api/v1/logistics/shipments/:id/status` is documented "Private (provider only)" but the handler only ran `requireAuth`: it never checked that the caller was the logistics provider on that shipment, or a logistics provider at all, or that the identity was KYC. `ShipmentService.updateStatus` did not check either. So any logged-in account (a buyer, a seller, an anonymous identity) that knew a shipment id could set it to `delivered`, which since D68 also moves the order to `delivered` (the buyer's dispute window starts) and in future starts the escrow release countdown. `POST /shipments/:id/cancel` (documented "buyer, vendor, or provider") had the same gap: `cancelShipment` was called with no check of who was calling. Found S45 by reading `logistics.routes.ts` lines 1295 to 1380 while discussing who may prove delivery; not observed being used. `ShipmentService.addProofOfDelivery` is not reachable from any route today.
**Where:** `src/api/routes/logistics.routes.ts` (`PUT /shipments/:id/status`, `POST /shipments/:id/cancel`), `src/core/layer3-logistics/tracking.service.ts`.
**Decided (Pam, S45, 4 Dec 2026):** anyone who uses the logistics portal must be KYC, because logistics needs addresses and details for insurance; a Nostr identity that wants the portal registers as KYC, and one that does not opts out. Anonymous and Nostr identities arrange their own logistics (`orders.own_logistics`), and for those orders delivery is closed when the receiver says they received it. "KYC" means identity `type = 'kyc'`, which is what the platform uses today.
**Fix:** for the status route, the caller's DID must equal the `identity_did` of the provider on `shipments.provider_id`, and that identity's `type` must be `kyc`; anything else gets 403 and nothing is written. For the cancel route, the caller must be the order's buyer, the order's vendor, or that provider. Tests: the provider succeeds; another provider, the buyer, the vendor and an anonymous identity each get 403 and the shipment and order are unchanged. A shipment with no provider (`provider_id` is nullable) is refused on the status route. **Own-logistics side (read, not tested):** `POST /orders/:id/deliver` already lets the buyer mark an order delivered and `POST /orders/:id/complete` lets the buyer complete it, which is the "receiver said they received it" path for anonymous identities; its second branch (`order.logisticsProviderId === userDid`) compares a provider id with a DID, so it probably never matches for a provider (BitHaul's provider id and DID differ); the agent confirms this with a test and reports, and does not change it without Pam.
**Priority:** High, before real funds. Related: D68, D74, D70.

**Status:** ✅ Fixed S45. `ShipmentService.updateStatus` and `cancelShipment` now take the caller (`{ did, identityType }`) and authorize inside the service before any write, so the route is not the only guard and no other caller can skip it. Status: the caller's DID must be the `identity_did` behind `shipments.provider_id`, and the identity's type must be `kyc` — the type carried by the signed access token, the same field `catalog.routes.ts`'s publish gate reads. A shipment with no provider, or whose provider row is gone, is refused. Cancel: the order's buyer, its vendor, or that provider, with no KYC requirement (only the status route needed it, per the decision). `ShipmentForbiddenError` becomes a 403 through a small `toShipmentApiError`, the same shape as `toPaymentApiError`; both routes pass the caller from the token. The check runs before the delivered/cancelled guards, so a stranger gets 403 rather than a 500 from them. `VALID_STATE_TRANSITIONS` is untouched, and cancelling or updating a shipment does not move the order. `addProofOfDelivery` still has no caller and no check; if it is ever exposed it needs the same one. `POST /orders/:id/deliver` was not changed: a route-level test (`src/api/__tests__/order-deliver-provider-branch.test.ts`) shows its provider branch matches only when `orders.logistics_provider_id` happens to hold the caller's DID; a provider id (`logistics_providers.id`, a uuid) or null gets 403, and neither shipped app sends the field when shipping (`shipOrder(orderId, trackingNumber)` in `rangkai-marketplace/app/vendor/orders/page.tsx:105` and `components/orders/OrderActions.tsx:69`), so for app-created orders that branch matches nobody. The only code that writes a DID into the column is `scripts/test-order-routes.ts:400` and `scripts/test-trust-routes.ts:224`. Tests: twenty in `src/core/layer3-logistics/__tests__/shipment-authorization.test.ts`, fourteen of which fail with the two authorization calls removed (the other six assert that a permitted caller still succeeds), and five in the route test; D68's suite now passes the provider's KYC identity, which is what the route requires. The shared stub gained `logistics_providers` (16 columns) from Pam's `information_schema` read-back of 4 December 2026, and its `shipments`/`tracking_events` notes still hold. `npm test` 8 suites / 70 to 10 / 95, root `tsc` 0, the throwaway scripts `tsc` the same single pre-existing error (`test-logistics-routes.ts(382)`). Not verified: the live database, a real provider login through the portal (the token's `type` is modelled here, not issued), the real Supabase driver, and concurrency. Done by the Pollen agent on Buzz, for review by Claude and merge by Pam.

### D74. A delivery scan leaves a `paid` order alone, but logistics' proof of delivery should move it to `delivered`
**What:** D68 routes a delivery scan through the state machine, and for an order the machine cannot move to `delivered` it logs a warning and leaves the order alone. For an order that is `paid` (the vendor has not confirmed or shipped it) that is the wrong result: only logistics can prove delivery, so once logistics says delivered the order must say delivered, and the buyer must be able to open a dispute (which needs `delivered`). Pam's decision, S45, 4 Dec 2026.
**Where:** `src/core/layer3-logistics/tracking.service.ts` (`handleDelivery`) and `src/core/layer3-logistics/__tests__/tracking-delivery.test.ts`.
**Fix (decided, Pam, S45):** a `paid` order is walked through `confirmed`, `shipped`, `delivered` with `OrderService.updateStatus`, each step logged with actor `system:tracking` so the history shows that the system, not the vendor, moved it. All three transitions are already valid, so the table is not widened. Orders that have not been paid (`draft`, `payment_pending`, `payment_failed`) and orders already past or outside the path (`cancelled`, `refunded`, `disputed`, `completed`) keep their status with a warning, as now. Tests: `paid` gives three rows, all `system:tracking`; the D68 test that expects a `paid` order to be left alone changes to this; the others stay. **Depends on B56:** a delivery scan now moves money-relevant state (it starts the dispute window and, later, the release countdown), so only the shipment's own KYC logistics provider may trigger it. Anonymous identities do not follow the KYC delivery flow and cannot confirm delivery (Pam, 4 Dec 2026). Agent work, after D69 and B56.
**Priority:** Medium-High.

**Status:** ✅ Fixed S45. `handleDelivery` walks a `paid` order through `confirmed`, `shipped` and `delivered` with `OrderService.updateStatus`, each step logged as `system:tracking` with its own reason (`Delivery scan: order confirmed by logistics`, `... shipment in transit`, `... shipment delivered`). `VALID_STATE_TRANSITIONS` is untouched. The walk changes the status, not the money state: `payment_status` and `escrow_status` are written back with the values that were read. Orders that were never paid and orders outside the path keep their status with a warning, as before. Tests: `tracking-delivery.test.ts` grew from 10 to 17 - a `paid` order gives three log rows, all `system:tracking`, and ends `delivered` with its `paid_at` instant unchanged; the same walk runs from `addProofOfDelivery`; and six cases (`draft`, `payment_pending`, `payment_failed`, `cancelled`, `refunded`, `disputed`) are still left alone with one warning each. The two `paid`-walk tests fail against the pre-D74 body; the six "left alone" ones pass on it too, because that is the behaviour they pin. `npm test` 10 suites / 95 to 10 / 102, root `tsc` 0, throwaway `scripts` tsconfig the same single pre-existing `test-logistics-routes.ts(382)`. **Found, not fixed:** `addProofOfDelivery` reaches `handleDelivery` too and takes no caller at all, so B56's check does not cover it. No route calls it today (only `scripts/test-layer3.ts` and the test), so it is not reachable over HTTP, but it needs the same `{ did, identityType }` argument before a proof-of-delivery route is added. **Not verified:** the live database, a real carrier webhook, and a scan racing a vendor's own status change for the same order (the stub has no transactions). **Known side effect, reasoned from the code and not observed in data:** `updateStatus` reads each timestamp as a JS `Date` and writes it back, so a `paid_at` or `shipped_at` holding microseconds loses them on any status change; pre-existing since D68, but D74 is the first item where a paid order goes through it three times. Done by the Pollen agent on Buzz, for review by Claude and merge by Pam.
### D70. The dispute service writes order status directly
**What:** `DisputeService.pauseEscrow` set `orders.status = 'disputed'`, and `executeResolution` set `refunded` or `completed` together with `escrow_status`, both by direct write: no state-machine check, no `order_status_log` row, and errors only logged. Resolution was several separate writes (order, escrow, `escrow_log`, dispute, dispute event), so a failure part-way left a dispute "resolved" with the order and escrow unmoved.
**Where:** `src/core/layer4-trust/dispute.service.ts` (`pauseEscrow`, `resolveDispute`, `executeResolution`; the automatic path called `resolveDispute(..., 'system')`).
**Fix (decided, Pam, S45):** the two database functions, so that each runs as one transaction and either all its writes happen or none do - `resolve_dispute_with_escrow` (`supabase/migrations/0003`) and `open_dispute_with_escrow` (`0004`), both tested by Pam on the real database on 4 Dec 2026 inside a deliberate rollback.
**Priority:** Medium-High.

**Status:** ? Fixed S45. `openDispute` and `resolveDispute` are now one `supabase.rpc` call each; `pauseEscrow` and `executeResolution` are gone, so nothing on these two paths writes `orders`, `escrows`, `escrow_log`, `disputes` or `dispute_events` directly. A repeat resolve with the same resolution is `already_done` and a success. Failures carry the function's SQLSTATE in a `DisputeError`, and `toDisputeApiError` maps RK400/403/404/409 to 400/403/404/409 on `POST /disputes` and `POST /disputes/:id/vendor-response` (the only two routes that reach a function; there is no resolve or arbitration route). Actors: the buyer's DID on open, the resolver on resolve, `system:dispute` on the automatic path, and `escalateToArbitration` now takes the actor. Timing moved into `DisputeServiceOptions` (72-hour window, 48-hour vendor deadline, both settings); `partial_refund` only records `manual_split_required` in the `resolved` event and never splits a payout. Tests: 34 in `src/core/layer4-trust/__tests__/dispute-escrow.test.ts` and 7 in `src/api/__tests__/dispute-errors.test.ts`, against a stub of the two functions that enforces the unique index on `dispute_number`, the foreign keys on the two child tables, and the check constraints on `dispute_events.event_type`, `disputes.dispute_type`, `disputes.status`, `disputes.resolution` and `escrows.status` (all five transcribed from Pam's `pg_get_constraintdef` output of 5 Dec 2026). **Not verified:** the SQL itself (Pam's real-database runs are that evidence), the live database, a real login token reaching the route, and the 24-hour wait for rulings of USD 5,000 or more, which no code implements and which function 2 cannot host because it settles in the same transaction (D60). **Found and reported, not fixed here:** `identity.routes.ts` signs no `did` claim while `api/core/utils.ts`'s `getUserDid` requires one, so the dispute routes refuse a token exactly as the login route issues it (401).

### D80. No CI (automatic checks on every push)
**What:** nothing on GitHub runs `tsc` or `npm test` when code is pushed. Claude runs them in a scratch copy and Pam runs them locally; a broken push is found only by hand. CI is also a condition for the agent's next level (`agent_brief.md`, stage 3 needs five clean patches in a row and CI). Pam's decision, 8 Dec 2026: Pollen builds it.
**Where:** new file `.github/workflows/ci.yml`; `docs/working/operations.md` (a line saying what CI runs).
**Fix:** one GitHub Actions workflow, on push and pull request. Steps: `npm ci`, build `packages/sdk`, root `tsc --noEmit` (baseline 0), root `npm test` (baseline in `triage.md`), then `tsc --noEmit` and `npm test` in `rangkai-marketplace` and `logistics-marketplace` against their baselines (14 and 8 with the SDK built; the baselines must be checked, not just "no new errors"). Rules for the file: no secrets and no service key (the tests use stubs and the test-only environment from B38), `permissions: contents: read`, actions pinned to a full version, a pinned Node version that matches the repo. A secret-scan step (the brief already asks for one) is added only if it needs no token. The agent cannot run GitHub Actions, so it checks the YAML and runs every step's command locally; the first real run happens after Pam pushes, and Pam reports the result back. Pam then decides whether to make it a required check (branch protection).
**Install order (Claude's review of B58, S46):** `rangkai-marketplace` is a root workspace (`package.json` lists `packages/sdk` and `rangkai-marketplace`), so the root `npm ci` installs it. Running `npm ci` again inside `rangkai-marketplace` after the root install removed root packages (`uuid`) and most root suites then failed to load with "Cannot find module 'uuid'"; in the run Claude measured only 64 of 169 tests ran, and the tests that did run passed, so the totals look healthy unless the suite count is read too. `logistics-marketplace` is not a workspace (own lockfile), so `npm ci` inside it is safe. The workflow must install from the root only, plus `logistics-marketplace`, and must check the suite count (14) as well as the test count (169). Prove the order from a clean clone.
**Priority:** Medium-High. Class A once Pam names it (config only; no application code).

**Status:** ✅ Fixed S46. `.github/workflows/ci.yml` runs on every push and pull request with `permissions: contents: read` and no secret, the two actions pinned to full versions by commit SHA (`actions/checkout` and `actions/setup-node`, both v4.4.0, SHAs taken from `git ls-remote --tags` on 9 Dec 2026), and Node pinned to 22.19.0 because the repo declares no engines or `.nvmrc` and that is the version the baselines were measured on. A secret scan runs first and needs no token: `git grep` for live Stripe keys, GitHub and AWS tokens, private key blocks and JWT literals; it caught a hardcoded dev JWT already in `scripts/test-new-endpoints.ps1` (a KYC identity, issued 2025-12-12, expired on 2026-01-12), which is excluded with the reason written in the workflow, is otherwise quiet on this tree, and fails on an injected `sk_live_` key; the literal itself is D82. Then `npm ci` at the root, `packages/sdk` built, `logistics-marketplace` installed from its own lock, and the baselines asserted exactly rather than "no new errors": root `tsc` 0 and 14 suites / 169 tests, `rangkai-marketplace` `tsc` 14 and 1 suite / 1 test, `logistics-marketplace` `tsc` 8 and 1 suite / 1 test; a mismatch prints the errors and fails the run. The suite count is checked, not just the test count, because a run whose suites fail to load can still show a plausible total. The install-order rule above is what the workflow encodes: `npm ci` at the root only, never inside `rangkai-marketplace`, plus `logistics-marketplace` from its own lock. Reproduced in a clean clone: a root install followed by an app-folder `npm ci` dropped root `node_modules` from 671 to 529 entries, pruned `uuid` and `supertest`, and made the root health test fail with "Cannot find module 'supertest'". `logistics-marketplace` is not a workspace member and its own install leaves the root tree intact (entry count and `uuid` unchanged, root tests still load). Every install runs before every check, so a broken order is itself a red run, and a guard step names the missing package instead of leaving "Cannot find module" three steps later. `operations.md` gained a "Continuous integration" section with the numbers and the install-order rule in it. **Found, not fixed:** the hardcoded JWT in `scripts/test-new-endpoints.ps1`, filed as D82. **Not verified:** GitHub Actions itself - the agent cannot run it, so every step's `run` block was executed locally from a clean clone of this branch with git-bash, the YAML was parsed, and the failure cases were injected locally; the first real run happens after the push, and Pam reports the result back. Done by the Pollen agent on Buzz, reviewed by Claude, merged by Pam.
**Later (S47):** the counts above are as of S46. Since D66, `rangkai-marketplace` `npm test` is 2 suites / 19 tests (the workflow asserts that). The first GitHub run, on `81a4048`, passed.

### D66. The order timeline shows the raw `changed_by` string
**What:** `GET /api/v1/orders/:id/history` returns `changedBy` as stored, and `OrderTimeline` renders the first 30 characters of it (`By: {change.changedBy.slice(0, 30)}...`). Since D57 that is a DID, so a buyer or vendor now sees `By: did:rangkai:buyer-1...` where it used to read `By: system`. The information is correct and more useful, but it is not readable, and every DID truncates at the same point.
**Where:** `rangkai-marketplace/components/orders/OrderTimeline.tsx` (lines 79 to 81), fed by `src/api/routes/order.routes.ts` (`GET /:id/history`). Found while fixing D57, S45.
**Fix (decided, Pam, S45):** role labels (Buyer, Seller, Logistics provider, Automatic), worked out in the marketplace by comparing `changed_by` with the order's `buyerDid`, `vendorDid` and `logisticsProviderId`. Anything starting `system:` shows as "Automatic (payment provider)" and the like; an old plain `system` row shows as "Automatic". The full DID stays visible to arbitrators. No names come from the protocol. D69 is merged (S45), so the `system:` prefixes exist and **D66 is ready for the agent** (class A, Pam to name it).
**Priority:** Low. Cosmetic; the stored value is right.
**Status:** ✅ Fixed S47. The naming lives in `rangkai-marketplace/lib/utils/order-actor.ts`: `describeActor(changedBy, order)` returns `Buyer`, `Seller` or `Logistics provider` when the DID is one of the order's three (`buyerDid`, `vendorDid`, `logisticsProviderId`, checked in that order); `Automatic (Stripe)`, `Automatic (BTCPay)`, `Automatic (Bitcoin monitor)`, `Automatic (Bitcoin payment check)`, `Automatic (delivery tracking)` or `Automatic (dispute)` for the six `system:` prefixes D69 writes; `Automatic` for an old plain `system` row and for a suffix it does not know; and a shortened DID, `did:...<last 8>`, for anyone else. `OrderTimeline` now takes the order (the three DID fields) as a prop and renders `By: Buyer` where it used to render `By: did:rangkai:7c1e2a4b-5d6f-4a7b...`, and the raw `changedBy` stays in the element's `title`, so the full DID is still one hover away. The protocol is untouched: `GET /orders/:id/history` still returns the stored value, which is what the decision asked for. Two judgement calls, both pinned by tests: an actor matching none of the three parties shows as a shortened DID rather than a guessed role, and the buyer wins when the buyer and vendor DIDs are equal. 18 tests in `rangkai-marketplace/__tests__/order-timeline-actor.test.tsx`; 3 of them fail on the pre-D66 component (the named actor, the tooltip and the shortened DID - run against the branch's parent in a clean clone), and the other 15 pin behaviour that holds either way: 13 drive the new mapping directly, 2 re-check that the status, time, reason and the empty-`changedBy` case still render. The app's jest baseline moved from 1 suite / 1 test to 2 suites / 19 tests, so `.github/workflows/ci.yml` and the `operations.md` CI section carry the new numbers in this same patch (the workflow says to change them there); `tsc` is unchanged at 0 root and 14 in the app, and the root suite at 14 / 169. Found and reported D85 (no logistics provider DID reaches the timeline, so that label cannot appear for an app order). Done by the Pollen agent on Buzz, reviewed by Claude, merged by Pam.