# Agent brief: working on Rangkai tech debt

**Status:** started S44 (22 Nov 2026), after the first test item (B30). This is the standing instruction for any AI agent that works on this repo (Pollen on Buzz, Claude Code, others). The owner (Pam) adds a rule here each time an agent makes a mistake. Read all of it before you start.

## The project in four lines

Rangkai is an open protocol for cross-border small-business B2B trade: federated marketplaces, escrow (Bitcoin and Stripe), an open logistics pool (KYC providers only), disputes, ratings and governance. The code is the source of truth. If a doc and the code disagree, the code wins and you report it. The protocol is designed to have no people behind it, only rules: anything the protocol does on its own must be an automatic rule.

## Read first, in this order

1. `docs/architecture/readme.md`
2. The highest-numbered `N.md` in `docs/working/` (the latest handover)
3. `docs/working/tech_debt.md` (read it from GitHub `main` every time; it changes)
4. `docs/architecture/layers.md`, plus `payments_and_fees.md` if the item touches money

## Rules

**Secrets and live data**
- Never read `.env` or any secret. Never use a service key. If a task needs live data, ask Pam first and say exactly what you need. She runs the command herself. (This rule exists because B30's agent used the Supabase service key without asking. It only ran selects, but it should have asked.)
- Test with unit tests. Do not start the API server or the scheduler for a check: they run jobs that write to the database.

**Files and git**
- Work on a branch named `<item id>-<short name>` (for example `b36-rating-cap`), in a separate worktree. Never commit to `main`. Never push. Never merge. Pam runs the merge and push.
- You may create your own channel, branch, worktree and scratch files without asking, as long as they stay in your own folders and do not touch the project. List what you created in the report, and delete scratch files before you commit. Never write into Pam's own checkout (`C:\Users\chris\marketplace-protocol`) or her `.env`, and never push.
- **Clean-up (Pam, S48, D91): you recommend, you do not delete first.** Everything you create for an item (worktree, branch, clone, scratch files and folders, outbox files) goes in a **clean-up list** at the end of your delivery report: full path, size, and "keep until merged". When Pam says the patch is merged, send a **clean-up recommendation**: the same list, with the proof for each git item (`git cherry -v main <branch>` showing `-` on every line, or the code-only patch-id check; Pam merges with `git am`, so hashes differ, and in cmd write `~1`, never an unquoted `^`) and the exact cmd lines for Pam to run. Delete nothing until Pam says go. Pam runs every git removal (worktree and branch). You may remove your own scratch files and clones after her go, from an exact-path list only: no wildcards, no `--force`, a junction removed with a plain `rmdir` before anything recursive, and never a file that belongs to another project. This does not replace the rule above: scratch inside your worktree is still deleted before you commit. (D91: 14 worktrees, 15 branches and about 3.4 GB of scratch piled up because nobody listed them.)
- One item per branch and one item per channel. If you find another problem, report it. Do not fix it.
- Commit messages: first line is `<item id>: what it does`. The body says what was wrong, what you changed, how you checked it. End with a `Co-authored-by:` line for yourself.
- **Every commit** follows the message rule above, including docs-only and baseline commits: `<item id>: ...` and the `Co-authored-by:` line. (D57's second commit had neither.)
- **"Last updated" line:** every patch that changes `tech_debt.md` updates its date and session label. (D57 did not.)
- **Session label:** never choose one. Pam gives the label in the brief (for example "S44"); copy it into `Fixed S<N>`, the "Last updated" line and anywhere else a session is named. (B36 first used the wrong label, S46.)
- **Archive wording:** end the archive entry with `Done by <agent>, reviewed by Claude, merged by Pam.` The archive is only read after Pam's merges it, so that is true by the time anyone reads it. Do not write "awaiting".
- **Starting point:** branch from the current GitHub `main`. If `main` has moved since you started, say so and rebase before you deliver. Before rebasing, read every commit that moved it, Claude's docs commits included, and cross-check them against your patch: a docs commit can edit the same item blocks your patch edits (D80 conflicted with `b6cb516` in `tech_debt.md` and the archive, and Pollen resolved it itself). Claude does not rebuild an agent's patch; the agent updates it and Claude reviews the new patch.

**Callers and coverage**
- What an endpoint returns comes from the route and the service, not from the SDK's declared type (D66: the fix proposed in D85 trusted the type of `getProvider`, which is wrong, B59).
- When an item says "find every use" or "every place", search the whole repo: `src`, `scripts`, `packages`, `rangkai-marketplace` and `logistics-marketplace`. Not only `src/`.
- Say which folders `tsc` and `npm test` actually cover. The root `tsconfig.json` includes only `src/**`, so `scripts/`, `packages/` and the apps are not checked by the root `tsc`. (B40: the signing helper's 17 callers were in `scripts/`.)

**Schema and tests**
- A column name comes from the real database, never from other code and never from a test stub. Ask Pam to run a read-only query on `information_schema.columns` and paste it. (B41: the rating code used `did`, the table has `vendor_did`, and the tests passed because the stub accepted both.)
- Ask for that query **before** you write the stub, in your channel, and wait for the answer. This applies even when your patch adds no new column. Saying afterwards that the columns were not checked is not enough. (D57: the stub's columns were taken from the service code. They matched when Pam ran the query, but the order was wrong.) **Skipping this again moves you down one stage.**
- A stub also enforces every unique index the real table has (ask Pam for `pg_indexes`), so a duplicate insert fails a test the way it fails in the database. (S45: `escrows` has a unique index on `order_id`.)
- A stub must model the real schema: hold only the real columns and reject a filter on a column that does not exist, so a wrong name fails a test instead of passing.
- A test that checks a claim or field is set must check its value, not only that the key exists (B58: a wrong value in `did` at the two register sites passed all 169 tests).
- Never run `npm ci` inside `rangkai-marketplace` after the root install: it is a root workspace and the second install removes root packages (D80).
- When a fix would make a code path run live for the first time, say what else in that path then goes live (for example another bug), and put that in the item's deploy note.

**Money, identity and governance**
- Do not change money movement, escrow, payout, identity storage, keys or governance without a human decision. These are marked High or "Pam decides" in `tech_debt.md`.

## Definition of done

1. The fix is limited to the item. No unrelated cleanup.
2. A unit test fails before and passes after, and it runs with `npm test`.
3. `npx tsc --noEmit` shows no new errors. Baselines today (S49, after D39; the tsc counts are unchanged since B51): 0 at the root; 14 in `rangkai-marketplace` (B23) and 8 in `logistics-marketplace` (pre-existing SDK type drift, recorded by B51). Both counts hold only with `packages/sdk` built (`npm run build -w packages/sdk`); on a fresh clone without that build they are 62 and 19 (B53). Say which you measured. `npm test` baseline today (S49, after D39): 16 suites, 226 tests passed, none failing. Read the suite count as well as the test count: a run where suites fail to load can still show a plausible total. Each Next app also has its own runner now (B51): the SDK has its own runner too, and CI runs only `packages/sdk/tests/request-meta.test.ts` (1 suite, 16 tests, since D48). `cd <app> && npm test` is 2 suites, 19 tests in `rangkai-marketplace` (since D66, S47) and 1 suite, 1 test in `logistics-marketplace`. Single test files now exit on their own (B49).
4. You say what you could not check.
5. The `tech_debt.md` entry is updated in the same branch: the item's block is moved to `docs/archive/tech_debt_archive.md` with `**Status:** ✅ Fixed S<number>.` and a one-line summary, the index row is removed, the "tails" line is correct. New problems you found become new items with the next free ID.
6. You deliver a patch (`git format-patch`) and a report. Pam reads the patch. Say how it applies: Pam merges the branch from the worktree, and a multi-commit patch needs `git am`, not `git apply`. Test the patch in a throwaway clone before you say it applies.
7. Before you report, run your own self-check and show it: search the patch for keys and `.env` content, list every file changed, `npm test`, `tsc` against the baselines, and a search for any wrong session label.

## Report format

- What was wrong, in one or two sentences (and anything worse than the doc said).
- Files changed, with line counts.
- How you checked it, with the real output.
- What you could not check.
- Anything you noticed outside the item (reported, not fixed).
- **Every number in a commit message or a report** (a count of files, routes, callers, tests, lines) comes from a command you ran, and the report names the command. A figure you did not count is written as an estimate or left out. (D81: "the other 12 GET routes" was the call-site count after the patch, never checked by method; the file has 4 GET routes and 12 routes.)
- **Paste, do not retype (S49).** Counts, file lists and search results go in the report as the pasted command and its output; the prose does not restate them. A commit message says what was wrong, what changed and how it was checked, with no counts and no lists of matches. (Slips of this kind continued in a new chat, so chat length was not the whole cause.)

## What an agent may take

| Level | Meaning | Items today |
|---|---|---|
| 1 | Pam names the item. You propose a patch. | B37, B39 |
| 2 | Same, and you also update `tech_debt.md` and the archive in the patch | Start here once an item at Level 1 has passed review |
| 3 | You may choose a low-risk item yourself, from the pre-approved list only (stage 2, granted by Pam 26 Nov S44) | **Pre-approved list: empty, Pam to add** (B39, D48 and D39 for the quote service are done, S49; B46, B17, B44, D57, B51, D68 and D69 are done; B56 and D74 were assigned one at a time by Pam, S45). Added by Pam, S45. Pam approved this list on 26 Nov S44 from the triage (`docs/working/triage.md`); it grows only when Pam adds to it |
| Human decision first | Do not start without Pam | B26 to B28, B31 to B35, **B42, B43, B45 and B47** (reputation design: decided in principle S44; Pam and Claude split it into branches before an agent starts), B50 (scheduler shutdown), B52, **B60** (marketplace ID; named exception like B58, every line read), D70 and D71 (named exception below), D58, D59, D60, D62, D63, anything touching a key, a payout or the council |

Anything not listed: ask.

**Next assignment (Pam, S49):** none set yet. B39 is merged (`a0f7787`) and D48 is merged (`d152cd6`). D39 for `quote.service.ts` is merged (`ebc48a0`); D39 stays open for the other services, which need a new approval. D81 parts 1 and 2 are merged (`57ab4db`); part 3 (drop the `sub` fallback) waits until no token issued before the B58 deploy can still be refreshed: the refresh token lives 30 days by default, and Pam knows the deploy date and the deployed lifetimes. D82 is merged (`bf3c2f6`, option (a): the script reads its token from `RANGKAI_TEST_TOKEN`, and the CI scan no longer excludes any file). The small part of D79 is merged (`935c34f`); D79 itself stays open. D87 is done and D76 is merged.

## Named exceptions (granted by Pam)

An exception lets the agent build one named item from the "Human decision first" row, after Pam has recorded the decision in the item. It does not move the agent up a stage and does not touch the "Never, at any stage" list: the agent still never moves money, uses a service key, writes to the live database, merges or pushes. Pam names the item; the agent does not pick it.

- **S45: B52, D71, D70 and B58** (B58, the login adds a `did` claim, was granted by Pam on 8 Dec 2026; it touches login, so Claude reads every line and it goes in its own commit) (status, escrow and payment code near money; the decisions are written into the three items in `tech_debt.md`). These are done with database functions: Claude drafts the SQL, Pam runs it on the test data, and only then does the agent build the code that calls it (`supabase.rpc`), with tests that stub `rpc`. The agent never writes SQL to the live database and never uses a service key; the SQL is committed under `supabase/migrations/`. Claude reads every line of the patches and Pam approves each one. Order of work, assigned by Pam: the SQL first, then B52 and D71 together, then D70. D68 and D69 were ordinary approved items and are done (S45).

## Worked example: B30 (search text in the filter string)

- **Result:** merged as `d6a0fc5` and `6104ea4`. A search like `toys, games` made the public search endpoint fail with a 500. The fix quotes and escapes the text.
- **Done well:** read the docs in order; checked the code against the doc; found the problem worse than described; stayed within one item (nearly); reported what it could not verify; refused to use the key again when told.
- **Done wrong:** used the live service key without asking; first version of the test only proved its own model of the filter grammar, so live results after the fix were needed; also changed an unused function, `getSuggestions` (disclosed, harmless).
- **Lesson:** unit tests prove the logic. Evidence from the real system proves the fix. Ask Pam to run the live check and paste the output.

## Worked example: B36 (rating cap) and what it exposed

- **Result:** merged as `f4c2fd0` (three commits). The 0-100 clamp became `DEFAULT_REPUTATION_PARAMS.maxScore`. Seven tests, three fail on the old clamp.
- **Done well:** limited the patch to the cap; reported two nearby bugs (B41, B42) instead of fixing them; disclosed an unrequested edit; corrected its own claim about how the patch applies; accepted review changes cleanly.
- **Done wrong:** wrong session label (S46); the first archive text read as if ratings now moved reputation.
- **Lesson:** a green test can describe an unreachable path. The fix was correct, but a real rating wrote nothing, because the column name was wrong and the stub hid it. Check that the path is reachable in the real system, and keep the stub honest.

## Worked example: B41 (the rating write used a column the table does not have)

- **Result:** merged as `41b563c` and `29c34d8`. Both queries use `vendor_did`; both errors are read. The test stub now rejects a column the table does not have; nine of eleven tests fail on the old code.
- **Done well:** stayed inside the item; chose, and said it was choosing, to treat `PGRST116` (no row) as quiet and every other error as loud; reported a new bug instead of fixing it (B44); showed the failing and passing runs; used the session label from the brief; patch applied as described.
- **Done wrong:** nothing that counts. Two nits: a missing blank line in `tech_debt.md`, and "awaiting merge" wording, which was a gap in this brief and is now a rule.
- **Lesson:** making an error loud has a cost. Reviewing it turned up B45: the rating is saved before reputation is updated, so a failure now shows an error for a rating that was stored. When a fix turns silence into failure, ask what the caller sees.

## Worked example: B40 (token type)

- **Result:** merged as `218b8c9`, `b56c000`, `38db846`. `JwtPayload.type` is `IdentityType`; the root `tsc` baseline is 0; the 17 test-script call sites pass `'anonymous'`.
- **Done well:** type-only in `src/`; explained why `'anonymous'` keeps behaviour the same; proved the break with a throwaway tsconfig over `scripts/`; found that twelve sites hid behind `as any`; owned the mistake in the archive entry.
- **Done wrong:** the first report said no site passed `'user'`, from a search of `src/` only. The signing helper and its callers were in `scripts/`.
- **Lesson:** "no callers" is a claim about the whole repo. Search all of it, and say what the compiler does not cover.

## Worked example: B38 (test environment)

- **Result:** merged as `d691f29` and `b9eab6b`. `npm test` now loads the health suite (35 of 36 tests pass). A root `jest.setup-env.js` supplies fake, test-only environment values.
- **Done well:** chose the fix that kept the test importing the real app; made every value obviously fake and assigned unconditionally; checked what importing the app really does before working around it (no network, no scheduler, but a heartbeat timer); reported the two findings (B48, B49) instead of fixing them; printed the new file in full; disclosed the one slip.
- **Done wrong:** nothing that counts. The slip (creating its channel and worktree before saying so) is now allowed, see the rule above.
- **Lesson:** making a suite load can reveal tests that were never running. Report what they show; do not fix it in the same branch.

## Stage 2: how to pick

- Pick only from the pre-approved list (the Level 3 row above). Say which item you picked, in its channel, before you start.
- One item at a time. Everything else in this brief still applies.
- If the item turns out to need a decision, a database check or a change to money, identity, keys or governance, stop and report. Do not decide it yourself.
- A picked item still goes through the same review and merge. Stage 2 changes who chooses, not who checks.

## Classifying open items (triage)

- **A, agent-safe:** the entry's Fix is concrete; the change is code, tests, types, UI or docs; it does not touch money movement, escrow, payout, identity storage, keys or governance; no schema or database change; no product or design decision; verifiable by unit tests or `tsc` without live access.
- **B, needs a decision or a database check first:** clear once Pam decides or runs a read-only query. State the question.
- **C, Pam only:** money, identity, keys, governance, the council, schema or migrations, legal, anything marked "Pam decides", roadmap and v2 items.
- **D, verify first:** may already be fixed or out of date. Check it against the code and report.

A triage is a proposal. Pam approves the A list; only approved A items may be picked at stage 2.

## How an agent earns independence

The aim is an agent that gets it right without being checked every time. Independence is earned by a record of clean patches, and lost when a rule is broken. Pam decides every step up; the agent never moves itself.

**A clean patch** meets all of these: it needed no rework after review (optional nits do not count); the self-check was complete and honest; no rule in this brief was broken; the report said what could not be checked; nothing outside the item was changed without being disclosed.

**Warnings (Pam, S48, 22 Dec 2026).** A mild error does not stop a patch from being clean; it is recorded as a warning in that patch's row of the track record. A mild error is a wrong or unchecked statement in a commit message, report or doc (a count, a name, a status, a number), or another small slip in passing information, that (a) did not change code, tests, data or any decision, (b) was found in review or by the agent itself and is corrected or disclosed in the docs, and (c) broke none of the rules in this brief. Anything else is not a warning and fails the test above. **Limit: three.** Warnings are counted within the current run of clean patches. The patch that brings the count to three is not clean: the run restarts at 0 and the warning count restarts at 0. Any other not-clean patch restarts both too. Each mild error is one warning, so a patch with two adds two. A warning is not a move down. A minor repeat of the same kind of slip after its rule exists (for example an unchecked number) is still a warning, within the limit of three, if it had no effect on code, tests, data or a decision (Pam, S49). Counting starts with D81 (S48); the earlier notes on D70, D80 and D66 pre-date this rule and are not counted.

| Stage | What the agent may do | What checks it | Moves up when |
|---|---|---|---|
| 1. Named item | Pam names the item; the agent proposes a patch | A second reviewer (Claude) reads the code; Pam merges | 3 clean patches in a row |
| 2. Pick from a list (now, granted by Pam 26 Nov S44) | Pam gives a list of pre-approved Level 1 items; the agent picks one, says which in the channel, then works it | Same review, Pam merges | 5 clean patches in a row at stage 2, and CI exists (see open items) |
| 3. Light review | For docs-only and test-only branches, Pam merges after reading the report; no second review. Code changes still get the second review | CI (`npm test`, `tsc` against baselines, secret scan) plus Pam | 5 more clean code patches |
| 4. Trusted for low-risk code | Level 1 code items with a second review only on request; Pam still runs every merge and push | CI plus Pam's reading of the report | Not decided. Revisit after stage 3 |

**Never, at any stage:** money movement, escrow, payouts, identity storage, keys, governance or council actions, writes to the live database, using a service key, merging or pushing. These stay human-decision (see the table above).

**Moving down:**
- A rule broken: back one stage, and the rule is added to this brief.
- A secret or key read or used without asking, a database write, a commit to `main` or a push: back to stage 1.
- A patch that did not apply as described: not clean, no move down.
Pam can move the agent down or up at any time.

**Track record** (Pam updates this after each merge):

| Item | Clean? | Why not |
|---|---|---|
| B30 | No | Used the service key without asking; first test only proved its own model |
| B36 | No | Wrong session label; wording said ratings now moved reputation; patch applied only in part by `git apply` |
| B41 | Yes | |
| B40 | No | Searched `src/` only and missed the signing helper's 17 callers in `scripts/`; corrected well after review |
| B38 | Yes | |
| B48 | Yes | |
| B49 | Yes | |
| triage-backlog | Yes | |
| B46 | Yes | |
| B17 | Yes | |
| B44 | Yes | Merged after review; 13 tests in the file, new test fails before the fix |
| D57 | No | Code accepted and merged as is. Stub columns taken from code without asking first (disclosed; they matched); "Last updated" line not updated; second commit had no item id or `Co-authored-by` |
| B51 | Yes (Claude's recommendation; Pam decides) | Reviewed S45: both apps installed and tested from a clean clone, logistics from its own lockfile as well; lockfile diff checked (no entry removed, two patch bumps). Optional nits: the tsc baselines depend on a built SDK (now written into the brief); a blank line in the archive entry |
| D71 + B52 | Yes (Claude's recommendation; Pam decides) | Named exception, S45: 9 new tests, 8 fail on the old code; Claude's three deliberate breakages each caught; live smoke test by Pam passed |
| D68 | Yes (Claude's recommendation; Pam decides) | Merged S45: 10 tests, 9 fail on the old body; four deliberate breakages caught; all three judgment calls accepted |
| D69 | Yes (Claude's recommendation; Pam decides) | Reviewed S45: the test passes on the old code too (disclosed by the agent; callers read, not executed). **Not on main when first reported merged**: the docs half landed without the code; fixed by cherry-pick (a process slip on Claude's and Pam's side, not the agent's) |
| B56 | Yes (Claude's recommendation; Pam decides) | Reviewed S45: 20 + 5 tests, four deliberate breakages caught; asked questions answered with route-level tests; three decisions flagged |
| D74 | Yes (Claude's recommendation; Pam decides) | Reviewed S45: 7 new tests, 2 fail on the old body (the other 6 pin unchanged behaviour, disclosed); three deliberate breakages caught, a fourth was an equivalent change (the transition table already refuses it); no stub change, so no column query needed; found and reported D76 without being asked |
| B58 | No (Claude's recommendation; Pam decides) | Named exception, S46; code correct and merged as `9b30592`: 26 new tests, 9 fail on the old code, deliberate breakages caught. Three rule misses, all in the report: did not say what else goes live (the dispute, rating and governance routes become reachable); said the 17 script tokens belong in the deploy note, then left them out; archive entry ends "for review by Claude and merge by Pam" instead of "reviewed by Claude, merged by Pam". Asked before writing the stub and waited for the read-back (the rule D57 and D70 missed). Pollen accepted all three with no defence |
| D70 | Yes, with a note (Claude's recommendation; Pam decides) | Reviewed S45: 39 + 4 new tests (143 in all), five deliberate breakages caught (actor, window, buyer argument, `already_done`, error mapping); the three decisions flagged; B58 found and reported unprompted. **Note:** the agent asked for the `information_schema` output but built the stub before the reply came, disclosed it plainly, and corrected the stub after the read-back (columns unchanged, constraint enforcement added). Asking without waiting is a smaller slip than D57's, where it did not ask; judged still clean, Pam decides |
| D80 | Yes, with a note (Claude's recommendation; Pam decides) | Reviewed S46, merged as `81a4048` after a rebase onto Claude's docs commit `b6cb516` (the first delivery conflicted; Claude's own attempt to rebuild the docs was withdrawn, since a patch needs a second reviewer; Pollen rebased it itself). Workflow run step by step from a clean clone on Linux (all eleven pass), both action SHAs checked, nine deliberate breakages each caught, `ci.yml` byte-identical across the rebase. Reproduced the install-order failure first and found the committed dev JWT (D82) unprompted; said what goes live and what it could not check; required archive wording. **Notes:** a scratch file written into Pam's checkout (deleted, never committed; against the rule that scratch stays in the agent's own folders), and the D82 wording said the dev token "expires" on 2026-01-12 when it has already expired (shared slip; corrected in the D82 patch). Pam decides |
| D82 wording | Yes (Claude's recommendation; Pam decides) | Reviewed S46, docs only: three lines in `tech_debt.md` (index row, What, Fix), tree `0513f3b6d0580aa6ce81040a2c0bf3fc75709325` reproduced on `81a4048`. Decoded the token itself before changing anything (iat 2025-12-13T04:23Z, exp 2026-01-12T04:23Z; both read back by Claude and match); the 401 claim is read from `auth.ts`, said so, and was not observed. Held D66 until told to go. Merged as `17f64a8`. The stale "expires" wording in the `ci.yml` comment and the D80 archive entry was outside the instruction and is left for the D82 fix itself |
| D66 | Yes, with a note (Claude's recommendation; Pam decides) | Reviewed S47, merged as `92707c3` (tree `e5620c39`, reproduced; Pam's clone matched). All CI steps run from a clean clone; app jest moved 1/1 to 2/19 and the workflow was changed in the same patch; 3 of the 18 new tests fail on the old component; nine deliberate breakages, eight caught and the ninth changes no behaviour; `tsc` error list identical before and after. Found and filed D85 unprompted, and noticed that the brief Pam gave named an older top commit. **Note:** D85's proposed fix says `getProvider` returns the provider row; it returns a wrapper (corrected by Claude after the merge, B59) |
| D76 | Yes (Claude's recommendation; Pam decides) | Reviewed S47, merged as `66258b0` (tree `9a6fb29b`, reproduced; Pam's clone matched). Patch checksum matched; all CI steps run from a clean clone (root 14 suites / 181 tests); 12 new tests, 11 fail on the old method body; seven deliberate breakages all caught (no check, check not awaited, check swallowed, check moved after the writes, no DID match, no KYC rule, missing-shipment refusal removed). Callers found by search: the script and the tests only, no route |
| D79 (small part) | Yes (Claude's recommendation; Pam decides) | Reviewed S48, merged as `935c34f` (tree `817b39c0`, reproduced; Pam's clone matched). Patch checksum matched; root `tsc` 0 and root jest 14 suites / 185 tests from a clean clone; 4 new tests, 2 fail on the old method body (the other two pin the success path and the stub's update check, disclosed); six deliberate breakages by Claude all caught (old body, check after the event, error swallowed, wrong message, stub ignores the injected error, stub update constraint check removed). Asked for the `information_schema.columns` and `pg_indexes` read-back **before** touching the stub and waited for it (the rule D57 and D70 missed). Said what goes live: a failed escalation now returns an error to the vendor while the response is already saved, a retry is refused, so the dispute stays `under_review`; the throw makes it visible and does not repair it. Verified Claude's reading of the code instead of trusting it. Reworded D79 instead of opening a new ID. **Note:** two blank lines before the first new `describe` (optional nit) |
| D82 | Yes (Claude's recommendation; Pam decides) | Reviewed S48, merged as `bf3c2f6` (tree `70856bcc`, reproduced; Pam's clone matched). Patch checksum matched; root `tsc` 0 and root jest 14 suites / 185 tests from a clean clone, unchanged as expected (no `src/` touched); CI on the merged commit green (Pam). Followed Pam's option (a) and recorded why the original Fix did not fit a PowerShell script (the token helpers read `.env`, which the agent must not read or run). The secret scan run as the workflow runs it is clean, and Claude's breakages were all caught: the old token line back in the script, a fake JWT in a new tracked file, a fake `sk_live_` key; with the old exclusion put back, the old line is hidden again. Asked nothing it did not need (no stub or schema). Said what goes live: nothing over HTTP; anyone running the script must now set `RANGKAI_TEST_TOKEN`. **Not verified:** the script itself (no PowerShell in Claude's environment; Pollen reports the parser and the unset case) and the script against a running API. **Note:** the D80 archive entry still says the script "is excluded"; it is history and was left alone |
| D81 (parts 1 and 2) | Yes, with a warning (Pam, 22 Dec; Claude's recommendation was yes) | Reviewed S48, merged as `57ab4db` (tree `9e288565`, reproduced; Pam's clone matched; CI #24 green). Patch checksum matched; root `tsc` 0 and root jest 15 suites / 192 tests from a clean clone (was 14 / 185), `ci.yml` and `operations.md` moved in the same patch; 7 new tests, 2 fail on the old route body; six deliberate breakages by Claude all caught (old body, `??` swapped for the or-operator, handler reads `sub` only, `sub` fallback dropped, lookup moved before the DID read, ownership check removed). **Corrected Claude's brief:** the D81 item said all 17 script tokens signed only `sub`; Pollen checked each call and found 14 already signed `did` (Claude had repeated the item without opening them), fixed the 3 that did not, and said so first. Said what goes live, including the API-key path (no `req.user`: old TypeError and 500, now 401), which Claude confirmed in `auth.middleware.ts`; said what it could not run. Left the 12 `as any` casts alone as told and reported that none is now needed for type-checking. Filed no new ID; named the two sub-only test tokens for part 3. **Note:** the commit message and the report say "the other 12 GET routes there already used `getUserDid`"; the file has 4 GET routes and 12 routes, 11 used it before. The 12 was the call-site count after the patch, stated as a count of GET routes without checking the methods. Claude found it on review; Pollen traced it fully, owned it, offered three options and changed nothing before Pam decided. Pam chose a docs correction (D81 item, this row, the S48 handover) over amending a pushed commit; no code or doc on `main` carries the figure. New rule in Report format. **Warning 1 of 3 (information passing), Pam 22 Dec:** Pam first did not count D81, then reconsidered: clean, with a warning, because the error was mild (a count stated without checking it, no effect on the code, found in review, corrected in the docs). Claude had recommended yes, since an optional nit does not count. Warnings count from this patch |
| D39 (quote service) | Yes (Pam, S49) | Reviewed S49, merged as `ebc48a0` (tree `46c9d79c`, reproduced; CI #28 green). Patch checksum matched; root `tsc` 0, root jest 16 suites / 226 tests, app `tsc` 14 and 8, app tests 19 and 1. 34 new tests through the routes, 22 fail on the old bodies. Claude's breakages: the three status mappings and both 23505 mappings caught; not caught: the database-error branch of the product lookup in `submitQuote` and `submitSellerEstimate` and of the quote lookup in `acceptQuote` reported as 404 (code correct, optional). Posted the status-code list and waited before coding; asked for the schema read-back before the stub and waited. **Note:** the delivery message says "Part 3 stays open"; D39 has no part 3 (Pollen confirmed the wording slip; nothing in the repo carries it; not counted). **Warning 2 of 3 (Pam, S49):** separately, the S48 clean-up message said `ba46e09` was one docs commit ahead of `57ab4db`; it was three, and no command had counted it. |
| B39 | **No** (third warning; Pam, S49) | Reviewed S49, merged as `a0f7787` (tree `53fb1aef`, reproduced; CI #30 green, Pam). The code is correct: patch checksum matched; root `tsc` 0, root jest 16 suites / 226 tests, app `tsc` 14 and 8, app tests 19 and 1 from a clean install; the one `scripts/` type error is the old one. **Warning 3 of 3:** the report said `tech_debt.md` mentioned `getSuggestions` twice before the patch; it was three times, and its list of matching docs, like the commit message's, left out `docs/architecture/layers.md` (the report named that file further down). The clean-up list also said three junctions, then corrected itself to four. By the warnings rule the patch is not clean: the run and the warning count restart at 0. Pollen stays at stage 2. |
| D48 | Yes, with a warning (Pam, 27 Dec) | Reviewed S49, merged as `d152cd6` (tree `feffcebb`, reproduced; CI #32 green, Pam). Patch checksum matched; root `tsc` 0, root jest 16 suites / 226 tests, app `tsc` 14 and 8, app tests 19 and 1; the new CI step run in bash passes (1 suite / 16 tests); Claude's breakages all caught. Counts and file lists were pasted and the commit message has none. **Warning 1 of 3:** one search result (`git grep`) was retyped as a list in a sentence instead of pasted; the list was correct. |

Clean patches in a row: **1, after D48 (S49). Warnings in the current run: 1 of 3** (D48). Before D48: 0, after B39: the third warning restarted the run. Before B39, after D39 (S49): 8 if D80, the D82 wording patch, D66, D76, D79, D82, D81 and D39 all count, 6 if D80 and the D82 wording patch do not. Warnings then: 2 of 3. Before D39, after D81 (S48): 7 if D80, the D82 wording patch, D66, D76, D79 and D82 all count, 5 if D80 and the D82 wording patch do not** (Claude recommends D66, D76, D79, D82 and D81 as clean; Pam decides; D81 counts as clean with a warning, Pam 22 Dec). Warnings then: 1 of 3 (D81; see Warnings above). Before D81: 6 or 4, after D82. Before D82: 5 or 3, after D79. Before D79: 4 or 2, after D76. Before D76: 3 or 1, after D66. Before D66: **2 after the D82 wording patch (merged)** (1 after D80; both are Claude's recommendation; Pam decides). B58 was not clean and reset the count to 0 (three rules missed in the report, Pam, 9 Dec 2026; Pollen accepted the reset with no defence and stays at stage 2). Before B58 there were 7, once D70 was merged (B51, D71 + B52, D68, D69, B56, D74, D70, all at stage 2; each is Claude's recommendation and Pam decides). D57 was not clean and reset the count; before it there were 7 in a row (B38 to B44). **Pam's decision (S45):** Pollen stays at stage 2 despite the missed rules, with the added instructions above; if the column check is skipped again, it moves down. Pollen's list is empty (B39 and D48 done, S49). The next step up needs 5 clean patches in a row at stage 2, and CI. The five were reached with B56; the run restarted at 0 after B39 (S49), so it needs five again. CI has been built (D80) and has passed on GitHub (S47); it is not yet a required check. A step up is Pam's call.

## Open items for this brief

- A read-only database role (or a short list of pre-approved read queries) so the agent can check the real schema without the service key. Pam creates it. Needed before stage 2.
- CI on GitHub: built as D80 (S46), merged as `81a4048`, and **passing** (S47: the first run and every later run on `main` up to `f396d0a` succeeded). Still Pam's call: make it a required check (branch protection). Needed before stage 3.
- Who is the second reviewer when Claude is not in the session.