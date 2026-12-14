# supabase/

Everything about the Supabase database that lives in the repo. **The live database is the source of truth.** `baseline/0000_reconstructed_baseline.sql` rebuilds the schema (not the data) on a new, empty database; everything else here is a record and a set of tools.

Rules that hold here: Claude cannot run anything on Supabase. Pam runs every query in the Supabase SQL editor (as the `postgres` role, without RLS) and pastes the result back. Anything that deletes or drops data is marked DO NOT RUN without a backup. Every SQL file starts with the six-line header (Title, Purpose, Origin, In repo, Kind, Verdict).

## Folders

| Folder | What is in it |
|---|---|
| `migrations/` | Changes applied to the live database, numbered `NNNN_name.sql`. Each is run once. |
| `tests/` | One test or check per migration. They roll back, so running them changes nothing. |
| `undo/` | The way back for a migration, where one was written. |
| `introspection/` | Read-only queries that report the live database (columns, constraints, triggers, policies, grants, indexes, row counts). Safe to run, one query at a time. |
| `inventory/` | The 23 old editor snippets worth keeping (schema and migration history, already applied, never to be re-run). |
| `history/` | Two early schema scripts that start with `DROP TABLE ... CASCADE`. Kept as a record only. DO NOT RUN. |
| `cleanup/` | The D72 test-data cleanup, run on 12 Dec 2026: backup, delete, sanctions. The repo copies keep `c_commit = false`; the real run was done on an edited copy in the editor. |
| `baseline/` | `0000_reconstructed_baseline.sql` builds the schema on a new, empty database (never on the live one). `schema_export_2026-12-12.sql` is the dashboard's table export, kept for reference, not runnable. |

## Revisions

**Rev 1, S45 (8 Dec 2026).** Pam exported every snippet she had saved in the Supabase SQL editor: 170 snippets, 7,291 lines, one raw file, `supabase/inventory/sql_snippets_raw.md`, commit `c6783b2`. Formatting was broken and nothing was labelled. The numbers "SQL 1" to "SQL 170" are the names those snippets had in the editor, in the order they were saved.

To read it: `git show c6783b2:supabase/inventory/sql_snippets_raw.md`.

**Rev 2, S46 (11 and 12 Dec 2026), D72.** What changed and why:

1. The raw file was cleaned (escaping and doubled blank lines removed; the SQL text itself is unchanged, checked character by character) and every snippet got the six-line header. Pam saw all 170 labels before anything was run or deleted.
2. Verdicts: 23 kept, 19 moved into the repo, 128 removed. Removed means dev look-ups, one-off test-data edits, deletes, exact duplicates, and copies of files already in `migrations/` and `tests/`. The raw file was then removed from the tree; it stays in git history (`c6783b2`).
3. Why: the raw list mixed schema history with throwaway look-ups and 17 snippets that delete or drop data (one an unscoped `DELETE FROM logistics_providers`, two `TRUNCATE ... CASCADE`). Anyone running the wrong one by accident could wipe the marketplace, and nobody could tell which snippets mattered.
4. The numbering is kept for traceability only. **"SQL n" always means the Rev 1 name.** New scripts are named by file, not by number (`d72_01_backup.sql`, and so on). The table below says where each old number went.
5. The test-data cleanup ran on 12 Dec 2026. A backup of 15 tables went into the schema `backup_2026_12` first, and the counts matched table by table. Then, by the dry run that preceded the real run: 7 old test orders, their 7 status-log rows, 5 rejected or buyer-RFQ shipping quotes, 12 quote requests, 23 governance proposals with their 35 approvals, 12 actions and 6 treasury movements, and the unused SatsFleet Express test account (identity, provider, reputation) were deleted. Two sanctions entries were removed at Pam's request: Islamic State of Iraq and Muammar Gaddafi Estate. Kept: the four working test accounts and all 8 products, the two paid test orders (`f0215cb7`, which the dispute tests copy, and `e1016ba3`) with their escrows, 5 standing shipping quotes, and all setup tables.
6. Not yet done when this was written: the schema baseline (D73, done in Rev 3), tightening policies (B55), and dropping the backup schema (it holds copies of the identity rows, including password hashes, so it must not stay long).

**Rev 3, S47 (13 Dec 2026), D73.** The schema baseline was added. Pam ran nine read-only queries (`introspection/d73_baseline_queries.sql` for Q1 to Q8, `introspection/d73_q9_columns.sql` for Q9) and Claude rebuilt `baseline/0000_reconstructed_baseline.sql` from the results. It was tried on local Postgres 19 and 17.5 (PGlite), and by Pollen on 16.2 (D87), with stand-ins for Supabase's roles and `auth` functions: the nine queries then returned the same as on the live database (functions, triggers, policies, table and function grants, indexes, constraints, columns), and the tests for 0001, 0003 and 0004 and the check for 0002 passed. Expected differences: the newer Postgres also lists not-null constraints, and `supabase_admin`'s default privileges and two Supabase-managed extensions are left to Supabase. It has not been run on a real Supabase project.

To build a new database: run the baseline once, then any migration numbered 0005 or higher, in order. Migrations 0001 to 0004 are already inside it. It holds no data, so settings rows (protocol parameters, tax rates, sanctions list and the like) have to be added separately.

## Where each old snippet went

| # | Title | Where it went |
|---|---|---|
| 1 | Identity and reputation schema | `inventory/sql_snippets_kept.md` (kept; already applied, do not re-run) |
| 2 | Product discovery and catalog schema | `inventory/sql_snippets_kept.md` (kept; already applied, do not re-run) |
| 3 | Transactions and settlement schema | `inventory/sql_snippets_kept.md` (kept; already applied, do not re-run) |
| 4 | Logistics coordination layer schema | `history/schema_4_logistics_coordination_DO_NOT_RUN.sql` (DO NOT RUN) |
| 5 | Governance multisig schema | `inventory/sql_snippets_kept.md` (kept; already applied, do not re-run) |
| 6 | Trust and compliance schema | `inventory/sql_snippets_kept.md` (kept; already applied, do not re-run) |
| 7 | Developer SDK API keys schema | `history/schema_7_developer_sdk_api_keys_DO_NOT_RUN.sql` (DO NOT RUN) |
| 8 | Provider favorites schema | `inventory/sql_snippets_kept.md` (kept; already applied, do not re-run) |
| 9 | Find a product by name | removed (read-only check) |
| 10 | Latest shipping quote check | removed (read-only check) |
| 11 | Shipment tracking events lookup | removed (read-only check) |
| 12 | Shipment by id lookup | removed (read-only check) |
| 13 | Mark one order's quote accepted | removed (one-off) |
| 14 | Latest accepted shipping quote | removed (read-only check) |
| 15 | Bitcoin payments and payouts schema | `inventory/sql_snippets_kept.md` (kept; already applied, do not re-run) |
| 16 | Delete a bitcoin address for one order | removed (destructive) |
| 17 | Delete the escrow of one order | removed (destructive) |
| 18 | Reset one order to payment pending | removed (one-off) |
| 19 | Revert one order's payment state | removed (destructive) |
| 20 | Recent orders overview | removed (read-only check) |
| 21 | Recent bitcoin payment addresses | removed (read-only check) |
| 22 | Delete a bitcoin address for another order | removed (destructive) |
| 23 | Bitcoin addresses by derivation index | removed (read-only check) |
| 24 | Order by order number | removed (read-only check) |
| 25 | Set the vendor on one order | removed (one-off) |
| 26 | Order by order number (detail) | removed (read-only check) |
| 27 | Payment address by order id | removed (read-only check) |
| 28 | Escrow by order id | removed (read-only check) |
| 29 | Order by order number (short) | removed (read-only check) |
| 30 | Identity by DID | removed (read-only check) |
| 31 | Latest products | removed (read-only check) |
| 32 | Latest identities | removed (read-only check) |
| 33 | Identities matching display names | removed (read-only check) |
| 34 | Top products by vendor | removed (read-only check) |
| 35 | Identity by DID (second copy) | removed (read-only check) |
| 36 | Identities table columns | removed (read-only check) |
| 37 | Add login columns to identities | `inventory/sql_snippets_kept.md` (kept; already applied, do not re-run) |
| 38 | Truncate all orders, products and identities | removed (destructive) |
| 39 | Check which identities have a password | removed (read-only check) |
| 40 | Truncate orders, escrows, bitcoin addresses | removed (destructive) |
| 41 | Identity names | removed (read-only check) |
| 42 | Check logistics tables exist | removed (read-only check) |
| 43 | Add product quotes to shipping_quotes | `inventory/sql_snippets_kept.md` (kept; already applied, do not re-run) |
| 44 | Add incoterm to products | `inventory/sql_snippets_kept.md` (kept; already applied, do not re-run) |
| 45 | Create quote_requests | `inventory/sql_snippets_kept.md` (kept; already applied, do not re-run) |
| 46 | Add provider capability columns | `inventory/sql_snippets_kept.md` (kept; already applied, do not re-run) |
| 47 | Row level security for quote_requests | `inventory/sql_snippets_kept.md` (kept; already applied, do not re-run) |
| 48 | Logistics providers sample | removed (read-only check) |
| 49 | Providers with their identity | removed (read-only check) |
| 50 | One product id | removed (read-only check) |
| 51 | Delete all logistics providers | removed (destructive) |
| 52 | Logistics marketplace identities | removed (read-only check) |
| 53 | Latest logistics providers | removed (read-only check) |
| 54 | Set one provider's routes and modes (1) | removed (one-off) |
| 55 | Set one provider's routes and modes (2) | removed (one-off) |
| 56 | Check new logistics columns exist | removed (read-only check) |
| 57 | Check order logistics columns exist (1) | removed (read-only check) |
| 58 | Add logistics columns to orders | `inventory/sql_snippets_kept.md` (kept; already applied, do not re-run) |
| 59 | Check order logistics columns exist (2) | removed (read-only check) |
| 60 | Latest orders' logistics cost | removed (read-only check) |
| 61 | Check order logistics columns exist (3) | removed (read-only check) |
| 62 | Check require_logistics_quote exists | removed (read-only check) |
| 63 | Add require_logistics_quote and own_logistics | `inventory/sql_snippets_kept.md` (kept; already applied, do not re-run) |
| 64 | Products table columns | removed (read-only check) |
| 65 | Product of test account testBit2 | removed (read-only check) |
| 66 | Turn require_logistics_quote on (placeholder id) | removed (one-off) |
| 67 | Turn require_logistics_quote on for the boots | removed (one-off) |
| 68 | Latest order logistics fields (1) | removed (read-only check) |
| 69 | Turn require_logistics_quote off (placeholder id) | removed (one-off) |
| 70 | Turn require_logistics_quote off for the boots | removed (one-off) |
| 71 | Turn require_logistics_quote on again | removed (one-off) |
| 72 | Latest order logistics fields (2) | removed (read-only check) |
| 73 | Turn require_logistics_quote off again | removed (one-off) |
| 74 | Add hs_code to products | `inventory/sql_snippets_kept.md` (kept; already applied, do not re-run) |
| 75 | Latest product incoterm and HS code | removed (read-only check) |
| 76 | Latest quote request (1) | removed (read-only check) |
| 77 | BitHaul routes | removed (read-only check) |
| 78 | Product require_logistics_quote (placeholder id) | removed (read-only check) |
| 79 | Quote requests for one product (1) | removed (read-only check) |
| 80 | Set BitHaul's routes and incoterms (1) | removed (one-off) |
| 81 | Product require_logistics_quote (1) | removed (read-only check) |
| 82 | Quote requests for one product (2) | removed (read-only check) |
| 83 | Account type of testBit2 | removed (read-only check) |
| 84 | Check destination_country nullability | removed (read-only check) |
| 85 | Allow quote_requests without a destination | `inventory/sql_snippets_kept.md` (kept; already applied, do not re-run) |
| 86 | Latest quote request (2) | removed (read-only check) |
| 87 | Set BitHaul's routes and incoterms (2) | removed (one-off) |
| 88 | Product require_logistics_quote (2) | removed (read-only check) |
| 89 | Check buyer_did and vendor_did exist | removed (read-only check) |
| 90 | BitHaul provider id | removed (read-only check) |
| 91 | Insert a test product quote (1) | removed (one-off) |
| 92 | Quotes for one product | removed (read-only check) |
| 93 | Insert a test product quote for the boots (1) | removed (one-off) |
| 94 | Insert a test product quote for the boots (2) | removed (one-off) |
| 95 | Accepted quotes on the boots (1) | removed (read-only check) |
| 96 | Reject older accepted quotes on the boots | removed (one-off) |
| 97 | Accepted quotes on the boots (2) | removed (read-only check) |
| 98 | Insert a test product | removed (one-off) |
| 99 | Insert a test quote on the new test product | removed (one-off) |
| 100 | Copy an image onto the new test product | removed (one-off) |
| 101 | Latest 5 quote requests | removed (read-only check) |
| 102 | Delete recent pending quotes on one product | removed (destructive) |
| 103 | Clean quotes and duplicate requests | removed (destructive) |
| 104 | Delete all pending quotes on one product | removed (destructive) |
| 105 | Delete buyer RFQ accepted quotes (1) | removed (destructive) |
| 106 | Delete buyer RFQ accepted quotes (2) | removed (destructive) |
| 107 | quote_requests columns (1) | removed (read-only check) |
| 108 | quote_requests columns (2) | removed (read-only check) |
| 109 | Add target_provider_id to quote_requests | `inventory/sql_snippets_kept.md` (kept; already applied, do not re-run) |
| 110 | Add target_provider_id (second copy) | removed (migration) |
| 111 | One buyer's quote requests | removed (read-only check) |
| 112 | Latest 5 quote requests with target | removed (read-only check) |
| 113 | Latest order totals (1) | removed (read-only check) |
| 114 | Latest order totals (2) | removed (read-only check) |
| 115 | Close one buyer's open quote requests | removed (one-off) |
| 116 | shipping_quotes columns | removed (read-only check) |
| 117 | Add context to shipping_quotes | `inventory/sql_snippets_kept.md` (kept; already applied, do not re-run) |
| 118 | Latest 10 orders with tracking | removed (read-only check) |
| 119 | Check sanctions tables exist | removed (read-only check) |
| 120 | Seed the sanctions list | `inventory/sql_snippets_kept.md` (kept; already applied, do not re-run) |
| 121 | Delete one identity and its sanctions checks | removed (destructive) |
| 122 | Find duplicate standing quotes | `inventory/sql_snippets_kept.md` (kept; already applied, do not re-run) |
| 123 | Seller self-declared estimates | `inventory/sql_snippets_kept.md` (kept; already applied, do not re-run) |
| 124 | Quotes on the boots (1) | removed (read-only check) |
| 125 | Accepted quotes on the boots (3) | removed (read-only check) |
| 126 | Estimate test quotes | removed (read-only check) |
| 127 | Quotes on one product | removed (read-only check) |
| 128 | Restore BitHaul quote and clean buyer RFQ quotes (1) | removed (destructive) |
| 129 | Restore BitHaul quote and clean buyer RFQ quotes (2) | removed (destructive) |
| 130 | Derive require_logistics_quote from incoterm | `inventory/sql_snippets_kept.md` (kept; already applied, do not re-run) |
| 131 | Check logistics_providers schema | removed (read-only check) |
| 132 | Check product ownership and status | removed (read-only check) |
| 133 | Check for duplicate RFQs (D43 baseline) | removed (read-only check) |
| 134 | Open RFQs before the D43 fix | removed (read-only check) |
| 135 | B24 evidence: product logistics blob | removed (read-only check) |
| 136 | shipping_quotes schema (T21) | removed (read-only check) |
| 137 | product_index columns (T21) | removed (read-only check) |
| 138 | Escrows columns | removed (read-only check) |
| 139 | Orders and order_status_log columns | removed (read-only check) |
| 140 | Latest escrows with amount check | removed (read-only check) |
| 141 | Columns of orders, escrows and disputes | `introspection/introspection_checks.sql` |
| 142 | Constraints and foreign keys | `introspection/introspection_checks.sql` |
| 143 | Triggers | `introspection/introspection_checks.sql` |
| 144 | Row level security on or off per table | `introspection/introspection_checks.sql` |
| 145 | Row level security policies | `introspection/introspection_checks.sql` |
| 146 | Database functions | `introspection/introspection_checks.sql` |
| 147 | Row estimates per table | `introspection/introspection_checks.sql` |
| 148 | Migration 0001: mark order paid with escrow | already in the repo as `migrations/0001_mark_order_paid_with_escrow.sql`; copy dropped |
| 149 | Test for 0001 | already in the repo as `tests/0001_mark_order_paid_with_escrow.test.sql`; copy dropped |
| 150 | Grants on tables | `introspection/introspection_checks.sql` |
| 151 | Indexes | `introspection/introspection_checks.sql` |
| 152 | Exact row counts | `introspection/introspection_checks.sql` |
| 153 | Function grants | `introspection/introspection_checks.sql` |
| 154 | Foreign keys (2b) | `introspection/introspection_checks.sql` |
| 155 | Anon and authenticated grants, one row per table | `introspection/introspection_checks.sql` |
| 156 | Unique indexes only | `introspection/introspection_checks.sql` |
| 157 | Policies in full | `introspection/introspection_checks.sql` |
| 158 | Migration 0002: lock down public schema | already in the repo as `migrations/0002_lock_down_public_schema.sql`; copy dropped |
| 159 | 0002 check (superseded draft) | removed (read-only check) |
| 160 | Default privileges owners | `introspection/introspection_checks.sql` |
| 161 | Check for 0002 | already in the repo as `tests/0002_lock_down_public_schema.check.sql`; copy dropped |
| 162 | Find payment_pending orders | removed (read-only check) |
| 163 | Smoke check: latest order (1) | removed (read-only check) |
| 164 | Smoke check: latest order (2) | removed (read-only check) |
| 165 | Migration 0003 title, smoke check body | removed (read-only check) |
| 166 | Migration 0003: resolve dispute with escrow | already in the repo as `migrations/0003_resolve_dispute_with_escrow.sql`; copy dropped |
| 167 | Test for 0003 | already in the repo as `tests/0003_resolve_dispute_with_escrow.test.sql`; copy dropped |
| 168 | Check constraints | `introspection/introspection_checks.sql` |
| 169 | Migration 0004: open dispute with escrow | already in the repo as `migrations/0004_open_dispute_with_escrow.sql`; copy dropped |
| 170 | Test for 0004 | already in the repo as `tests/0004_open_dispute_with_escrow.test.sql`; copy dropped |
