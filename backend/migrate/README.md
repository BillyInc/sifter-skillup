# migrate - safe, automatic migrations

The order of the `backend/migration_*.sql` and seed files is an explicit manifest
(`manifest.toml`), and a runner can apply the missing ones and record them in a ledger.
`plan`, `lint`, `verify-manifest`, `checksums` and `baseline` never connect to a database;
`status`, `preflight`, `apply`, `import-baseline` and `baseline-record` do (URL from
`MIGRATE_DATABASE_URL` only). `status` and `preflight` are read-only; `apply`/`import-baseline`
are dry runs unless `--apply` is passed; `baseline-record` writes ledger rows only.

## Phases

1. **Plan only (done):** `manifest.toml`, lint, `plan`, `verify-manifest`, `checksums`, tests.
2. **Ledger + runner (done):** `schema_migrations` table, one transaction per entry, advisory
   lock, checksum-drift refusal, dry run by default, stop at the first error, `plan-sha`
   review protocol, approval groups, per-entry row-count checks before COMMIT.
3. **Production job (done, manual):** `.github/workflows/migrations.yml`, dispatch-only,
   `main`-only, behind the `production-db` environment.
4. Not built: `_bak` snapshots before destructive seed replacements (the runner takes **no
   backup**: take one yourself), `down` (undo) scripts, applying the whole chain to a
   throwaway Postgres on every PR.

## Commands

Run from `backend/` as `uv run python -m migrate ...`, or from the repository root as
`python -m backend.migrate ...` (what CI and the workflow use). They are the same code.
Examples below use the `backend/` form.

```bash
uv run python -m migrate verify-manifest        # manifest vs files on disk; exit 1 on any error
uv run python -m migrate lint [--json out.json] # static SQL analysis + findings; exit 1 on any un-waived error
uv run python -m migrate plan                   # what would run (empty ledger)
uv run python -m migrate plan --applied applied.json   # ledger stand-in, flags checksum drift (exit 2)
uv run python -m migrate checksums --json > applied.json   # a file `plan --applied` accepts
uv run python -m migrate plan --dry-run         # same as plan; the flag only documents intent (CI uses it)
uv run python -m migrate plan --allow-rebuild --rebuild-approval REF   # show a rebuild as authorised (still manual)
uv run python -m migrate baseline --preflight preflight.json --entries ID [ID ...] --operator NAME --out applied.json
uv run python -m migrate baseline ... --entries migration_career_v2 --reason "why the database already has it"
```

CI runs the same commands from the repository root as `python -m backend.migrate ...`
(`.github/workflows/migrations.yml`; the static job needs no database and no secrets).
`plan` prints a `plan-sha (offline list only ...)` line; `apply` does not accept it (see "Reviewing a run").

`applied.json` is `{"applied": [{"id": "...", "checksum": "...", "kind": "applied|baseline"}]}`
(or a plain `{id: checksum}` map). Checksums are SHA-256 of the **decompressed** bytes
with a leading UTF-8 BOM stripped and **CRLF normalised to LF** (a lone CR is kept), so a
Windows checkout (autocrlf) hashes the same as the Linux one; a parts group hashes its
`"<part> <sha256>"` lines in numeric order. This changes every checksum compared with the
first phase-1 revision of this package; nothing had been recorded against those yet.

## Entry kinds

| kind | meaning | automatic? |
|---|---|---|
| `schema`, `seed` | additive / idempotent | yes |
| `destructive` | drops structure or replaces a table's contents | no: needs `approval` (or `manual_only`) |
| `data_destructive` | `DELETE`/`TRUNCATE` rows without dropping and recreating that table (e.g. scoped delete-then-reinsert of a generated layer) | no: same approval gate as `destructive` |
| `rebuild` | drops and recreates the taxonomy (`migration_career_v2`) | never; needs `manual_only` **and** `approval`; `plan` shows it as `refused` unless `--allow-rebuild` plus `--rebuild-approval` are both given, and even then it stays manual |

The linter flags a `schema`/`seed` entry whose SQL is destructive or row-deleting
(`KIND_CONFLICT`) unless it carries an `allow_destructive_reason`.

## Duplicate sources (`.sql` vs `.sql.gz`)

Each manifest entry resolves to exactly one file. If both copies exist and are identical
after BOM/CRLF normalisation they are the same file. If they **differ**, `verify-manifest`
and `lint` fail (`DUPLICATE_SOURCE_DIFFERS`) until the entry pins one with
`authoritative = "sql"|"gz"` plus a written `authoritative_reason`; the ignored copy is
then a `STALE_DUPLICATE` warning, and if it would not parse it is also reported as
`STALE_COPY_BACKSLASH_QUOTE`. Pinned today:

| entry | differs how | chosen | evidence |
|---|---|---|---|
| `migration_guidance_ownership_and_sociology_resources_2026-09-11` | line 630: `''` in `.sql`, backslash-apostrophe in `.sql.gz` | `.sql` | the `.gz` line cannot parse with `standard_conforming_strings=on`; `.sql` is also the later commit (2026-10-23 vs 2026-10-22) |
| `seed_subject_catalog` | aliases and a header comment | `.sql` | later commit (2026-10-22 vs 2026-10-17); the local audits read the `.sql` |

`migration_sociology_domain_tool_path_2026-09-18` has two identical copies: its access values are
the ones `career_learning_resources.access_type` allows, with the provider's wording in the
description. `seed_career_pilot`, `seed_subject_options`, `seed_subject_rule_records` and
`seed_jamb_programme_learning_resources_2026-09-23` are committed only as `.sql.gz`, written by
`split_large_artifacts.py pack-sql`. The other pairs
(`migration_career_resources_v1`, `..._contextual_career_items`, `..._guidance_all_programmes`,
`..._guidance_global`, `..._jamb_programme_learning_resources`, `..._programme_domain_review_corrections`,
`..._school_identity`, `..._student_pipeline_live`, `patch_subject_catalog_streams`)
differ only by CRLF in the `.gz`, which normalisation now treats as identical.

## Lint findings (what makes `lint` exit 1)

`DUPLICATE_SOURCE_DIFFERS`, `BACKSLASH_QUOTE` (a backslash-apostrophe inside a normal,
non-`E''` string: the string ends there under Supabase's `standard_conforming_strings=on`),
`DROP_CONSTRAINT_NOT_READDED` (a `DROP CONSTRAINT x` with no `ADD CONSTRAINT x` in the same
file; a re-add inside `EXECUTE '...'` counts), and `KIND_CONFLICT`. A finding can be
acknowledged per entry with `lint_waivers = [{ code, reason }]`; it is still printed as
`WAIVED` and kept in the JSON. A waiver is a record that a human looked, not a fix.
`data_destructive` is counted as `DD` in the table; temp tables and a drop+create of the
same table in one file are not counted.

## Baseline (recording what production already has)

Production has no ledger. `baseline` writes `kind = "baseline"` rows only when the operator
names each entry (`--entries`, no `all`, no wildcard), supplies the saved output of a
read-only preflight (`--preflight`, only its SHA-256 is recorded), and an operator name.
It will not overwrite its output. Nothing is inferred from file presence or table counts.
Two cases need care:

- A `rebuild` entry (`migration_career_v2`) can be recorded as already present **only** with
  `--reason "<why the database is known to have it>"`. The reason is stored in the ledger's
  `operator` text. This declares a fact about the database; it never makes the rebuild runnable,
  and it lets entries that depend on it proceed.
- An `[[unordered]]` file (for example `migration_admission_intelligence.sql`) can be named by its
  path in `--entries`: it is recorded as present (never run by the runner), which satisfies an
  `external_requires` on it. The recorded checksum is the file's checksum at that moment,
so a later edit shows as drift. `plan --applied` shows baseline rows as `applied` with a
"baseline" note.

## Adding a migration

1. Create `backend/migration_<name>.sql` (or a seed). Prefer: one explicit
   `BEGIN; ... COMMIT;`, `IF [NOT] EXISTS` / `CREATE OR REPLACE` / `ON CONFLICT`.
2. Register it in `migrate/manifest.toml` - append an `[[entry]]` at its place in
   the apply order, with `requires` for real dependencies (ids that appear
   **earlier**). If you cannot state its order, add an `[[unordered]]` item with a
   reason instead. Never guess.
3. `kind = "destructive"` (drops, deletes without WHERE, replacement seeds) needs
   `manual_only = true` or an `approval = "..."` marker.
   A `requires` edge must be provable from the SQL (an ALTER/INSERT/REFERENCES on a table
   another **earlier ordered** entry creates); cite the file and line in a comment. If the
   dependency is an `[[unordered]]` file or an entry listed *later*, do not reorder: add
   `external_requires = [{ ref = "...", evidence = "file:line ..." }]`. `verify-manifest` reports
   it as an unresolved dependency (a warning) and `plan` **blocks** the entry (and, because apply
   order is strict, everything after it) until the ledger records `ref` as applied or baselined:
   running it earlier would fail on a fresh database.
   If the linter flags a `schema`/`seed` entry as destructive (e.g. `DROP POLICY IF EXISTS`
   before re-creating it), either mark it `destructive` or add `allow_destructive_reason`.
   Manifest paths must stay inside `backend/` (no `..`, no absolute paths).
4. `uv run pytest tests/test_migrate_repo_manifest.py` - it fails if any
   `migration_*.sql` (or seed/patch file or part directory) is in neither list.

## Where the tests run (CI)

`tests/test_migrate_*.py` run in `.github/workflows/migrations.yml` (job timeout 30 minutes).
`tests/test_migrate_preflight_realpg.py` starts its own throw-away PostgreSQL cluster and takes
about 13 minutes; it runs **only** there. The `Backend Checks` job in `ci.yml` (and the pytest
step of both deploy workflows) pass `--ignore=tests/test_migrate_preflight_realpg.py` so it is
not run twice; every other test still runs. The oracle is meant to pass on PostgreSQL 16 and 18
(`ubuntu-latest` has 18): PostgreSQL 18 also lists `NOT NULL` constraints in `pg_constraint`
(`contype = 'n'`), which the auto-name test excludes.

## What is and is not automatic

- Entries in `[[entry]]` have a defined order. `plan` and `lint` never run anything; `apply --apply`
  runs only `schema` and `seed` entries, plus approved destructive ones, never `manual_only`.
- `destructive` / `data_destructive` entries with `approval` need a human, plus a `_bak`
  snapshot you take yourself (the runner takes none). `migration_career_v2.sql` is kind `rebuild` and `manual_only`
  forever: it drops the taxonomy tables.
- `[[unordered]]` files are never applied automatically until someone documents
  their order.
- `plan` halts at the first blocked entry: apply order is strict.
- Data-loading files named `migration_*` are `kind = "seed"`.

## Phase 2: the runner (status, apply, import-baseline)

These commands connect to a database. The URL is read **only** from the environment
variable `MIGRATE_DATABASE_URL` (never a CLI argument, so it cannot reach logs or shell
history); the driver (`psycopg`) is imported lazily and is installed only in the
workflow's database jobs. Nothing in the test suite touches a real database: tests use a
sqlite-backed fake behind the `Executor` seam (`executor.py`).

| command | what it does |
|---|---|
| `status` | read-only (`BEGIN READ ONLY`): is the ledger there, how many rows, and the plan against it |
| `apply` | dry run by default (reads the ledger read-only, prints what would run). `--apply` executes |
| `preflight [--out FILE] [--summary-only]` | read-only (`BEGIN READ ONLY`, and it refuses unless the server confirms `transaction_read_only = on`): for every manifest entry and single-file unordered file, checks by `pg_catalog` SELECTs and `count(*)` whether its detectable effects exist; prints a verdict table (or, with `--summary-only`, only the verdict counts) and `preflight-sha:` (see "Preflight and baseline") |
| `baseline-record --ids A,B --operator N --approval-ref R --preflight-sha SHA --confirm PHRASE [--ack-unverified A]` | takes the advisory lock first, re-runs the preflight read-only under it, refuses unless its hash equals `--preflight-sha`, every id is `present` and every id with `unverified_data_statements > 0` or `unparsed` is named in `--ack-unverified` (exactly those ids, none twice), then writes `baseline` ledger rows (creating the ledger table if missing) and nothing else |
| `import-baseline FILE` | dry run by default; `--apply` records the `baseline` rows from a `baseline` command file into the ledger. The file is hand-editable, so every row is re-checked against the manifest first: checksum must equal the files now, a `rebuild` entry is accepted **only** if its `operator` text carries the `(rebuild baseline reason: <reason>)` marker that `baseline --reason` writes (it is still never run), an operator and a 64-hex `preflight_sha256` are required |

`apply --apply` rules (each has a test in `tests/test_migrate_apply.py`):

- one runner at a time (`pg_try_advisory_lock`), released at the end;
- refuses on **checksum drift** (an applied entry's file changed), exit 2;
- refuses when the ledger is missing or empty unless `--empty-database` is passed, so a
  populated database with no ledger can never be "migrated from zero": record a baseline first.
  `--empty-database` is **verified, not trusted**: it is refused if the schema already holds any
  table, view or materialised view other than the ledger;
- refuses when the ledger holds ids the manifest does not know (a renamed entry would look pending
  and run a second time), unless `--allow-unknown-ledger-ids` is passed;
- the ledger is looked up with `to_regclass()` (not the information schema, which hides tables the
  role cannot read); after bootstrapping it must be visible and empty, or the run stops;
- the connection must stay the same backend (`pg_backend_pid()` is checked when the lock is
  taken, at the start of each entry and just before `COMMIT`); a change rolls the entry back;
- each entry runs with `SET LOCAL lock_timeout` (default 30 s) and `statement_timeout` (default
  15 min); change with `--lock-timeout-ms` / `--statement-timeout-ms`, `0` = none;
- only `schema` and `seed` entries run by themselves. `destructive` / `data_destructive`
  entries run only if named with `--approve ID ...` **and** `--approval-ref REF`; until then the
  run stops there (strict order) and later entries wait. A `schema`/`seed` entry whose SQL the
  linter flags as destructive (DROP, TRUNCATE, unqualified DELETE ...) is gated the same way and
  can be approved the same way. An `apply --apply` that stops for approval exits 0; a **dry run**
  that stops there exits **3**, so CI cannot read it as clean. `rebuild` and `manual_only`
  entries never run and cannot be approved. Entries that depend on a skipped (refused, manual,
  blocked) entry, or whose `external_requires` names a later ordered entry that is not applied,
  are skipped with the reason; independent entries still run;
- a `plan-sha` from a dry run must be presented with `--plan-sha` (the CLI refuses `--apply`
  without it, and the run refuses if the plan or the approvals changed since: see "Reviewing a run");
- an entry with `must_apply_with` (the two replacement subject seeds) is only run when its partner
  is approved in the same run or already in the ledger;
- an entry with `verify_rows` has each `SELECT count(*)` (optionally scoped with `where`) checked
  before COMMIT; a shortfall rolls the entry back and records nothing;
- one transaction per entry (all parts of a group together) that also inserts the ledger row, so
  an entry is applied-and-recorded or neither; the first failure rolls back, stops the run and
  reports `ExceptionType: first line` (never the SQL);
- the file text is prepared first with one tokenizer shared with `lint` (`sqltx.py`): transaction
  control is recognised only as the first keyword of a top-level statement, so comments, strings and
  `$$` bodies are never touched and `COMMIT; -- done` is found. The file's own plain `BEGIN;` /
  `BEGIN WORK;` / `START TRANSACTION;` ... `COMMIT;` / `COMMIT WORK;` / `END;` pairs are removed (the
  runner owns the transaction; several pairs run inside the single runner transaction),
  session-level `SET x` lines outside the pair become `SET LOCAL`, and `RESET ALL` runs after each
  entry. Every other transaction-control statement (`ROLLBACK`, `ABORT`, `SAVEPOINT`, `RELEASE`,
  `COMMIT AND CHAIN`, `BEGIN ISOLATION LEVEL ...`, a close without an open, ...), statements outside a
  pair other than `SET`, and a backslash-apostrophe in a plain string are **refused** (nothing runs).
  A `BEGIN ATOMIC ... END;` function body has top-level semicolons and is refused too (use a `$$`
  body). If a commit acknowledgement is lost the message says the entry may have **committed**
  and to run `status`, never "rolled back";
- `.sql.gz` is decompressed in memory; nothing is written to disk or uploaded.

The ledger table is `skillup_dev.schema_migrations`; its DDL is `backend/migrate/ledger.sql`
(marked **PROPOSED, NOT APPLIED**, RLS on, `REVOKE ALL ... FROM anon, authenticated`). The runner
creates it itself the first time `apply --apply --empty-database` (or `import-baseline --apply`)
runs against a database without one.

#### Large group entries: the 35 contextual seed parts run as ONE transaction

Decision (measured from the decompressed parts): 35 files, 696,420,888 bytes (about 664 MiB),
largest part 30.5 MB, writing 121,377 distinct `career_context_items` rows and 408,163
`career_item_relationships` rows. Every statement is an upsert (`ON CONFLICT ... DO UPDATE` /
`DO NOTHING`), the parts have no ordering dependency between them, and the entry has one ledger row.
The runner therefore applies all 35 parts in one transaction:

- **Exactness:** the group is applied-and-recorded or neither. Per-part transactions would leave
  a half-loaded table with no ledger row (the ledger records an entry, not a part).
- **Message size:** the runner sends each part as its own statement inside the one transaction, so no
  single message exceeds about 30.5 MB, far below PostgreSQL's 1 GB message limit.
- **Timeouts:** `statement_timeout` (15 minutes by default) applies per statement, that is per part.
  `lock_timeout` stops it waiting forever behind another session.
- **Cost, accepted:** the transaction is long (all parts' writes and WAL are held until COMMIT), and the runner
  holds the SQL in memory (about 1.5 GB peak on the CI runner). If the connection drops, the whole
  group rolls back and can be re-run safely because the parts are idempotent.
- **Verification:** `verify_rows` requires at least 121,377 rows in `career_context_items` before COMMIT
  (the relationship rows are not counted: their conflict key has no target, so duplicates cannot be counted).

If the database ever cannot hold this in one transaction, split the manifest entry into several
group entries (one ledger row each) rather than running parts outside the runner.

### Preflight and baseline (recording what production already has)

Production was partly applied by hand, so `status` shows `ledger: MISSING`. Nothing may be applied
until the ledger records what already exists, and that record must come from evidence, not from
file names or memory. `preflight` produces the evidence; `baseline-record` accepts only what it
proves. **The runner takes no backup; none of these steps makes one.**

**What `preflight` checks.** It reads each entry's SQL (comments, strings, `$$` bodies and `DO`
blocks are blanked first) and derives the objects the entry creates: tables, columns
(`ADD COLUMN`), views, functions, policies, indexes, constraints and triggers. It adds the
manifest's `verify_rows` floors for seeds. Each is looked up in `pg_catalog` (not
`information_schema`, so privileges do not hide objects) or counted with `count(*)`. Only
`SELECT`/`SHOW` run, in one read-only transaction that is always rolled back; each check sits in
its own `SAVEPOINT`, so a check that fails (permission, timeout) reads `unknown` alone instead of
aborting the transaction for every later check.

| verdict | meaning |
|---|---|
| `present` | every detectable effect exists and at least one is *strong* evidence. **Advisory, name-level evidence only** (object names exist; definitions, column types and inline constraints are not compared): see "`present` is advisory" below |
| `absent` | no strong effect exists |
| `partial` | some effects exist, some do not, or a seed table has rows but fewer than its floor |
| `unknown` | nothing detectable (data-only SQL, effects only inside `DO` blocks), a check could not run, or only weak evidence |

Evidence rules, which only ever make a verdict less optimistic: an object created by more than
one entry, a `CREATE OR REPLACE` view and any function are *weak* (they must exist but prove
nothing alone, because the catalogue cannot compare a definition or body; so is a
`CREATE OR REPLACE TRIGGER`). Columns declared inline in an entry's own `CREATE TABLE` are
**checked for existence** (so an older table that lacks a column added later, such as
`pass_required_codes` in `migration_career_pilot`, reads `partial`); a column that another entry
also creates (inline or by `ADD COLUMN IF NOT EXISTS`) is shared and therefore weak in both
(12 such pairs exist today). Inline *constraints* stay creator records only: they make a later
`ADD CONSTRAINT` of the same name weak and are reported per entry as `inline_unchecked`. An object
whose last operation anywhere in the ordered manifest is a `DROP`/`RENAME` is not expected; files
over 8 MiB and part groups are not parsed (only their `verify_rows` count) and are reported
`unparsed: true`.

Three more rules make an object *weak* or its entry never `present`:

* **Re-create idiom.** An object (constraint, policy, index, trigger, column, table) that the
  *same file also drops* (`DROP CONSTRAINT IF EXISTS x; ADD CONSTRAINT x ...`, `DROP POLICY IF
  EXISTS p; CREATE POLICY p ...`) is weak, and so is everything on a table the file drops and
  rebuilds. The catalogue knows the name, not the definition, so the previous generation of the
  object would satisfy the check; an entry left with no strong effect reads `unknown`
  (`migration_career_item_relationships_item_type_widen_2026-10-22`,
  `migration_saved_resource_support.sql`, `migration_ss3_secondary_starting_point_patch.sql`).
* **Renames and list drops are drops.** `ALTER TABLE [IF EXISTS] t RENAME CONSTRAINT c TO x`,
  `ALTER POLICY p ON t RENAME TO ...`, `ALTER INDEX [IF EXISTS] i RENAME TO ...`,
  `ALTER TRIGGER g ON t RENAME TO ...` and `ALTER SCHEMA s RENAME TO ...` count as drops of the
  old name, and `DROP INDEX|FUNCTION|SCHEMA a, b, c` drops every name in the list, so the same
  name created again afterwards is weak. A `DROP SCHEMA` or `ALTER SCHEMA ... RENAME` anywhere in
  the manifest makes every object in that schema weak (and an object whose schema a later entry
  drops, without re-creating it, is not expected).
* **Unnamed constraints have names.** Column-level and table-level unnamed
  `CHECK`/`UNIQUE`/`PRIMARY KEY`/`REFERENCES`/`FOREIGN KEY` inside `CREATE TABLE` (and the
  unnamed ones added by `ALTER TABLE`) are recorded as creators under the name Postgres
  generates, so a later `ADD CONSTRAINT` of the same name is shared and weak. Rules
  (`preflight.make_object_name`, checked against a real server by
  `tests/test_migrate_preflight_realpg.py`): `PRIMARY KEY` is `<table>_pkey`;
  `UNIQUE` is `<table>_<col>_key` (`<table>_<c1>_<c2>_key` for a column list); foreign keys
  end `_fkey`; `CHECK` is `<table>_<col>_check` when its expression mentions exactly one
  distinct column of the table, else `<table>_check`. A taken name gets a number on the label
  (`_check1`). When the parts do not fit in 63 bytes the longer of table/column part loses
  characters first and the suffix is never cut. A name that cannot be derived (a `CHECK`
  added by `ALTER TABLE`, `EXCLUDE`, an expression in `UNIQUE`) is a *wildcard* creator: every
  constraint of that table named by another entry is weak.
* **Blind spots.** A `CREATE`/`ALTER`/`DROP` statement that contains a quoted identifier is
  skipped (the name is blanked by masking, never guessed), and `CREATE TABLE ... (LIKE x
  INCLUDING ...)` copies constraints and indexes that no entry records. An entry with either is
  never `present` (`unknown`, "never baselinable"); a missing effect is still reported as
  `absent`/`partial`. Not covered: DDL inside `DO` blocks (see the `DO` rule below).

Two further refusals of `present`, both reported as `unknown` with the reason in the report:

* **`DO` blocks.** An entry containing a `DO` block has effects the catalogue check cannot see
  (named constraints, policies, backfills). It can be `present` only if at least two strong
  effects were verified; weak-only or a single strong effect reads `unknown`.
* **Replacement and row-deleting entries** (`kind = destructive` or `data_destructive`, for
  example `seed_subject_options`, `seed_subject_rule_records`,
  `seed_sociology_curriculum_contract_2026-09-17`). A `verify_rows` floor is one-sided: an older
  generation of the same seed with more option rows than the current 673 would satisfy it, the
  workflow would baseline it, and the refreshed replacement would never run. So these entries are
  never `present` and cannot be baselined by the workflow. Run the reviewed replacement through
  `apply` (with its approval) or declare it by hand with the offline `baseline` commands.

**`present` is advisory (known limit).** `present` is name-level evidence only: the object
names exist; definitions, column types, defaults and inline constraints are not compared. So an
OLDER generation of the same file reads `present` whenever all its names exist. Definition
drift that the preflight cannot see, from this repository's own history:
`migration_career_resources_v1` (a CHECK value list was widened later), `migration_role_tools`
(a CHECK was rewritten), `migration_student_pipeline_live` (a view gained columns; view and
function bodies are never compared). The residual risk is mitigated, not removed:
inline columns of the entry's own `CREATE TABLE` are checked, and every `preflight`, `baseline-record` and
workflow summary repeats "name-level evidence only". **Before naming an entry in
`baseline_ids`, read its SQL file and confirm by hand that the database holds that file's
current definitions** (CHECK lists, view/function bodies, column types, defaults); a full
definition fingerprint is out of scope.

**`present` means the detectable effects exist. It does not mean every statement ran.** Each entry
reports `unverified_data_statements` and `do_blocks`. The unverified count is an **allow-list**:
a statement is *not* counted only if it is transaction control (`BEGIN`/`COMMIT`/`ROLLBACK`/
`START`), `SET`/`RESET`, or **completely modelled** by the parser (`extract_ops`: `CREATE
TABLE|VIEW|FUNCTION|PROCEDURE|INDEX|POLICY|TRIGGER|SCHEMA`, the `ALTER TABLE` clauses that add,
drop or rename a column or constraint, `RENAME` of a schema/policy/trigger/index/view, and the
`DROP TABLE|VIEW|FUNCTION|PROCEDURE|ROUTINE|INDEX|SCHEMA|POLICY|TRIGGER` forms). **Everything
else counts**, including a form nobody has listed: data (`INSERT`/`UPDATE`/`DELETE`/`DO`/`SELECT`/
`WITH`/`TABLE`/`VALUES`/`EXECUTE`/`NOTIFY`), `GRANT`/`REVOKE`, `COMMENT ON`, `ENABLE|FORCE ROW
LEVEL SECURITY`, `OWNER TO`, `ALTER FUNCTION`, `ALTER PUBLICATION`, `REPLICA IDENTITY`, `SET
SCHEMA`, `CREATE TYPE|EXTENSION|RULE|DOMAIN|SEQUENCE`, `ALTER TYPE|SEQUENCE`, `SECURITY LABEL`,
`REFRESH MATERIALIZED VIEW`, `CREATE TABLE ... AS`, `CREATE SCHEMA ... CREATE ...`, `ALTER POLICY
... USING`, `ALTER VIEW ...` other than `RENAME TO`, any `ALTER COLUMN ...`, `ENABLE|DISABLE
TRIGGER`, `VALIDATE|ALTER CONSTRAINT`, `ALTER TABLE ... SET (...)`, unhandled `DROP` forms and any
DDL with a quoted identifier. Each unmodelled `ALTER TABLE` clause counts once.
The end state of a `DROP` or `RENAME` (the object is absent / the old name is gone) is never
asserted by the catalog check, so each drop or rename counts once **unless the same file creates
the dropped object again** (the `DROP ... ; CREATE ...` idiom). An UNNAMED constraint added by
`ALTER TABLE` (`ADD UNIQUE|PRIMARY KEY|FOREIGN KEY|CHECK`, or `ADD COLUMN x int UNIQUE`) also
counts: only a creator record exists for it. A `SET`/`RESET` that mentions `search_path` or
`SCHEMA` is exempt only as `SET [LOCAL|SESSION] search_path TO|= <bare word>`; the quoted,
`DEFAULT`, `FROM CURRENT`, list and `RESET` forms count. Identifiers may contain `$`. A new statement
form is therefore unverified until the parser is taught to model it (and a test proves it).
`baseline-record` refuses an entry whose `unverified_data_statements`
is above zero, **or that was never parsed** (`unparsed`: a group of parts, a file over 8 MiB, a
missing or unreadable file, so its data statements were never counted; for example
`seed_career_pilot` and `seed_career_context_items_v1_parts`), unless the operator passes
`--ack-unverified` listing exactly those ids (each once: a repeated id is refused). The
workflow has no such input (its ten-input limit is used) and never passes the flag, so **an entry
with unverified statements cannot be baselined from the workflow**; that includes every
ordinary seed and every unparsed entry. Baseline those from a trusted machine with `baseline-record ... --ack-unverified`
or the offline `baseline` commands after checking the data by hand.

**Public logs and artifacts (decision).** This repository is public, so workflow logs and artifacts
are world readable. The per-object present/absent state of the production database is deployment
information that the committed migration files do not reveal. The `preflight` workflow job
therefore uploads **no artifact**, writes no file and prints only verdict counts and
`preflight-sha` (`--summary-only`); its stderr is not captured to a file. To read the per-entry
verdicts, run `python -m backend.migrate preflight --out PREFLIGHT.json` yourself with a
read-only database role. `baseline-record` re-derives the evidence under the advisory lock and
prints, for a refused request, only the requested ids with their verdict and reason.

In CI the `apply` and `status` commands also print no database error text (a failed entry reads
"database error detail is not printed in CI"; `apply failed:` carries no server message). What
they still print are the per-entry status lines (`applied`, `would_run`, `failed`, ...) and the
ledger row/plan state: those are **visible in the public log**. They hold only entry ids, which are
the repository-public migration file names, plus status words; never a URL, host, role, object name
from the database or a secret.

**The report** (`migrate-preflight.json`, canonical JSON, written only by `preflight --out`) holds ids, object names, strength, a yes/no/partial/unknown result and,
for seeds, the manifest's floor with `meets_floor`/`nonempty` booleans. It holds no row data, no
exact row counts, no connection details and no timestamp, so two preflights of an unchanged
database on the same commit hash identically. `preflight-sha` is the SHA-256 of that file.
Each entry also carries `checksum`: the ledger checksum of its file(s) (the value `baseline` and
`baseline-record` write), so `preflight-sha` is bound to the file contents: editing a migration after
the review (even a comment) changes the sha. The checksum covers the normalised, decompressed
content, so a CRLF-only or UTF-8 BOM change (or recompressing the same SQL) leaves it unchanged. `baseline-record` also recomputes each checksum just
before the ledger write and refuses on any difference from the reviewed report; offline `baseline`
refuses when a structured preflight's `checksum` differs from the file now.

**Entries the catalogue can never prove** (no strong effect; as of this change): `migration_subject_catalog`,
`migration_school_faculty_filter_2026-09-09`, `migration_programme_domain_review_corrections_2026-09-18`,
`migration_programme_curriculum_contract_general_2026-09-18`,
`migration_sociology_giddens_ideas_theme_2026-10-22`, `migration_domain_student_orientation_2026-09-18`,
`migration_sociology_theme_resource_repair_2026-10-23`, `migration_guidance_all_programmes_2026-09-12`,
`migration_d078_role_route_visibility_2026-10-15`, `migration_avatars_bucket_2026-11-19`, and the
three 2026-11-27 migrations (`migration_hard_delete_fk`, `migration_hard_delete_fk_validate`,
`migration_dm_messages_service_write_only`). They are always `unknown`, the workflow refuses to
baseline them, and `status` keeps them pending until they are recorded. This says nothing about
whether a database already has them. The owner decides for each: if the file is idempotent, a reviewed
dry-run `apply` re-runs it safely; otherwise verify by hand and use the offline `baseline` +
`import-baseline` commands (below), which are a deliberate human declaration, not workflow evidence.
Sparse checkouts, a changed manifest or a new migration change this list: `preflight` output is
the source of truth.

#### Operator procedure (Actions > Migrations > Run workflow, on `main`)

1. **Preflight.** `mode = preflight`. Approve the `production-db` deployment. Open the run
   summary and copy `preflight-sha`. For the per-entry verdicts run the same command locally
   (`preflight --out PREFLIGHT.json`, read-only role): the workflow shows counts only.
2. **Review the verdicts.** Per entry: `present` entries are baseline candidates; `absent` ones
   must run; `partial` ones need a human decision (do not baseline; finish or repair by hand);
   `unknown` ones cannot be baselined by the workflow (above).
3. **Baseline the named entries.** `mode = baseline` with:
   - `baseline_ids`: the entry ids, comma separated (letters, digits, `_ . -`). No `all`, no
     wildcard. An unordered file is named by its path (e.g. `migration_admission_intelligence.sql`);
     `migration_career_v2` is accepted only if its verdict is `present`, and is recorded with the
     reason "preflight verdict present; approval <approval_ref>". It never becomes runnable.
   - `operator`: who is recording this; `approval_ref`: where it was approved;
   - `confirm_baseline`: exactly `BASELINE LEDGER ONLY`;
   - `preflight_sha`: the value from step 1.
   `operator` and `approval_ref` are one line of 1-200 characters with no control character
   (whitespace around them is trimmed), enforced by the CLI and, identically, by the
   `baseline-validate` shell step. When `GITHUB_ACTIONS=true` a refusal prints **counts only**
   ("N of M requested id(s) are not proven present"), never entry names or verdicts: the log is
   public. Run the preflight locally for the detail; non-CI runs keep the per-entry message.
   The same rule covers every other line that could carry deployment detail: in CI `preflight`
   always prints the summary (never the per-entry table, with or without `--summary-only`),
   `baseline-record` success prints only `recorded N baseline row(s)` (not the ids), connection
   and database failures print a generic line (the exception text can hold up to 200 characters
   of server error), and a rejected request does not echo the operator-supplied ids.
   A first job, `baseline-validate`, checks these inputs with no environment and no secret, so a
   malformed request fails before any reviewer is asked to approve the `production-db` job. That
   job takes the advisory lock **before** it runs the preflight (so the evidence cannot change
   between the check and the write), then re-runs the preflight read-only, **refuses if its hash differs** from `preflight_sha`
   (the database or the checkout changed since you reviewed it) or if **any** named id is not
   `present` (nothing is recorded then), and otherwise writes one `baseline` row per id with the
   operator, `approval_ref` and `preflight_sha256`, in a single transaction. If the ledger table
   does not exist it is created by the runner's own bootstrap (`ledger.sql`) first. No migration
   SQL runs, `--empty-database` is never used, and an id already in the ledger rolls everything back.
   (N5) All database jobs share the `migrations-db` concurrency group: GitHub runs one and keeps
   one *pending* run, so queuing a third cancels the older pending one. Dispatch the next database
   job only after the previous one has been approved or has finished.
4. **Status.** `mode = status`. Baselined entries show as applied (baseline). Rely on this
   output for what is still pending; no fixed list here can replace it. A pending entry is either not
   applied yet or not recorded, for example because the preflight cannot prove it (see the list above).
   Decide which for each one before an apply.
5. **Back up.** Take your own backup (dashboard backup or `pg_dump`). The runner and this workflow take none.
6. **Dry run.** `mode = apply`, `confirm_apply` unticked, with `approve_ids` and `approval_ref` for the
   entries a human reviewed (leave both empty if there are none). Read the whole list and copy
   `plan-sha:`. If it stopped early the job is red and the code is in the job log (see "Reviewing a run").
7. **Apply.** `mode = apply`, `confirm_apply` ticked, `plan_sha` filled in, the same `approve_ids` as
   step 6, and `approval_ref`. It refuses if the plan or the approvals changed since step 6.

The offline commands remain for a trusted machine: `baseline --preflight FILE --entries ID ...
--operator NAME --out baseline.json` then `import-baseline baseline.json` (dry run) and `--apply`.
When `FILE` is a `migrate-preflight/1` report, `baseline` also refuses any id that is not `present`;
a free-form preflight file is still accepted (it has no verdicts to check) and only its hash is recorded.

## Student features and analytics (section D of the manifest)

The six migrations prepared in October and November 2026 are ordered entries in section D of the
manifest, together with later ones. The runner applies them without a per-entry approval once their
prerequisites are recorded.
Each edge below is proven by the SQL (file:line evidence is in `manifest.toml`):

1. `migration_display_name_2026-11-19`: needs `users` (base `supabase-schema.sql`, not a migration).
2. `migration_avatars_bucket_2026-11-19`: needs Supabase Storage (`storage.buckets`); it inserts the
   private bucket and creates no policies.
3. `migration_my_world_collections_2026-11-19`: requires `migration_career_v2` (`saved_items` is created
   only there; baseline it with a reason).
4. `migration_student_subject_grade_sets_2026-11-19`: requires `migration_student_pipeline_live`.
5. `migration_learning_interest_analytics_2026-10-26`: needs the unordered files
   `migration_provisioning.sql` (`student_affiliations`) and `migration_school_identity.sql`
   (`schools.state`, `schools.official_name`); baseline them if production already has them.
   **Enable Supabase Cron (`pg_cron`) first** (Dashboard, Database, Extensions): the file raises an
   exception at its end otherwise.
6. `migration_learning_interest_current_selections_2026-10-28`: requires #5 and the unordered
   `migration_account_lifecycle_patch.sql` (`users.is_deleted`); ship Terms and Privacy `2026-10-29.1`
   with it.

Decision recorded 2026-11-20: `migration_programme_curriculum_contract_general_2026-09-18` drops
`programme_curriculum_outcomes_display_group_check` on purpose and it is **not** re-added. The
Sociology migration's CHECK only allowed three Sociology labels, while the generic default is
`programme_core` (the generic curriculum seed writes 61,196 such rows, which that CHECK would reject).
The manifest entry carries the reason as a lint waiver.

The generic curriculum seed must not be loaded yet (`backend/COMPLETE_DATA_MIGRATION_2026-08-17.md`, "Load check of the
other 236 programmes"). Its files are `[[unordered]]`, so the runner never runs them.

## Reviewing a run (plan-sha)

A dry-run `apply` prints `plan-sha: <64 hex>`. `apply --apply` needs `--plan-sha` with that value and
refuses, before running anything, if any of the following differs from the dry run. The workflow does
the same (`plan_sha` input). The code covers:

- the entries that would run, in order: id, file checksum, and the manifest fields `kind`, `verify`,
  `verify_rows` and `must_apply_with`;
- the entries that would be skipped, and the one where the run stops: id and file checksum;
- every other pending entry behind that stop: id and file checksum;
- the approvals given (`--approve` / `approve_ids`), by name, in any order.

A manifest or ledger change that alters one of these changes the code. It does **not** cover: the
`approval_ref` text; manifest text for people (`note`, `source`, reasons) or any other manifest edit
that leaves the list above the same; the checks of entries that would not run; the command options
(`--schema`, the timeouts, `--empty-database`, `--allow-unknown-ledger-ids`); which database it is, if
two have ledgers that give the same list; or the runner's own code. File checksums ignore a BOM, CRLF
line endings and gzip compression.

A dry run stops at the first entry that needs an approval it was not given, and says
`DRY RUN STOPPED EARLY`: later entries are not listed. To run them, do a new dry run with that entry
(and any entry the message names with it) added to the approvals, read the whole list, and confirm the
new `plan-sha` with the same approvals. In the workflow such a dry run shows as a **failed (red) job
with no run summary**, because it exits 3. Nothing went wrong and nothing ran: open the job log to
read the list and the `plan-sha:` line.

## Approval groups and row checks

- `must_apply_with = ["other_id"]` (symmetric) binds entries that must deploy together.
  `seed_subject_rule_records` and `seed_subject_options` are paired: approving one alone is refused.
- `verify_rows = [{ table = "programme_subject_options", min_rows = N }]` asserts a minimum row
  count inside the entry's transaction. A seed that commits while writing nothing (row-level
  security, empty source) would otherwise be recorded as applied. `verify-manifest` warns
  (`SEED_NO_ROW_CHECK`) for each `seed_` entry without it. Every `seed_` entry now has one. Each
  minimum is a floor derived from the seed SQL itself (distinct conflict keys the file writes), with the
  derivation in a comment next to it; the manifest never invents counts. Counting is table-wide unless
  scoped: `where = [{ column = "context_level", op = "=", value = "role" }, { column = "context_key",
  op = "like", value = "D078|%" }, { column = "item_type", op = "in", values = ["tool"] }]` ANDs
  terms (ops `=`, `like`, `in`; values are bound parameters; columns must be lowercase identifiers).
  Use a scope whenever the table also holds rows from other seeds, otherwise they hide a seed that wrote
  nothing. Floors are lower bounds: re-running an idempotent seed never fails them. Left unchecked on
  purpose (no safe floor can be derived): `programme_subject_option_items` (UNIQUE key plus
  `ON CONFLICT DO NOTHING` can collapse rows), `career_item_relationships` of the contextual parts (no
  conflict target), and `school_programme_subject_option_items`.
- `backend/tests/test_seed_load_integrity.py` compares every floor of the subject, programme and career
  seeds with the committed files, so a regenerated seed and a stale floor cannot be merged together.

## Fresh database or rebuilt taxonomy

For a database that holds nothing yet, follow `backend/MIGRATION_RUNBOOK.md`, section "New, empty
database: complete order": schema files by hand, `baseline`, a first `apply`, the career parts by hand,
`baseline`, a second `apply`. `apply --empty-database` alone cannot build one, because the first files
are outside the ordered list. The rest of this section is about a database that already holds data.

`migration_career_v2` (rebuild) is never run by the runner, but several entries depend on it, and
`migration_student_pipeline_live` also waits on the `[[unordered]]` file
`migration_admission_intelligence.sql`. Onboarding an existing production database, in this order
(all `python -m migrate ...` commands run from `backend/`, e.g. `uv run python -m migrate ...`):

1. Take your own backup and save a read-only preflight result as `PREFLIGHT.json`
   (`python -m backend.migrate preflight --out PREFLIGHT.json`; the workflow no longer uploads it).
2. Record everything the database already has. Name each entry (no wildcard):
   `baseline --preflight PREFLIGHT.json --entries <id> ... --operator NAME --out baseline.json`.
   Include `migration_career_v2` **with** `--reason "<why the database already has it>"`, and
   `--entries migration_admission_intelligence.sql` (an unordered file is named by its path).
   `plan` prints the exact `baseline` command for each unmet dependency.
3. `import-baseline baseline.json` (dry run), then again with `--apply`. A rebuild row is accepted
   only if it came from `baseline --reason` (the marker in its `operator` text); a hand-edited row
   without the marker is refused. The rebuild is recorded as present and never runs.
4. `db-status` (read-only), then a `db-apply` dry run with `approve_ids` / `approval_ref` for the
   entries a human has reviewed: read the whole list and its `plan-sha:` line.
5. A confirmed `db-apply` with that `plan_sha`, the same `approve_ids`, and `approval_ref`. The run
   refuses if the plan or the approvals changed since the dry run.

Until the baselines are recorded `plan` shows the dependants as `blocked`, by design. A baselined
rebuild is not reported as "applied out of order".

## When something goes wrong

- **A failed entry** rolled back completely (SQL and ledger row): the ledger is unchanged. Fix the
  cause and run a dry run again; take the new `plan-sha`. If the error message says the commit
  acknowledgement failed, run `status` first: the entry may be recorded.
- **Checksum drift** (exit 2): a file changed after it was applied. The runner refuses everything
  until a human decides. There is deliberately no flag to accept drift. Either restore the file, or
  record the new content explicitly (an owner decision: delete that ledger row by hand after
  verifying the database really has the new behaviour, then `baseline` it again).
- **A stale advisory lock** after a cancelled run: the lock is session-level and the database
  releases it when the connection ends. If a run reports "another migration run holds the advisory
  lock", check for a live run (`pg_stat_activity`) before doing anything; do not start a second one.
- **The contextual seed group (35 parts)** runs as **one** transaction (all parts, one ledger row),
  not one per part as the runbook's manual instructions describe; see "Large group entries" above for
  the measurements and the reasoning. If a run fails, nothing from the group is committed: fix the cause
  and re-run (the parts are idempotent).
- **`cannot connect`** prints a fixed-vocabulary diagnosis (`migrate/conndiag.py`), never the
  URL or the driver's message: the class name plus a phrase such as `authentication failed (wrong
  password or user)`, `authentication or network access rejected (check password, user, SSL and IP restrictions)`,
  `no pg_hba.conf entry (server access rule rejected the connection; check IP restrictions and SSL)`, `tenant or user not found (check the pooler username, the pooler region/host
  (e.g. aws-0 vs aws-1) and that the project is not paused)`, `host name could not be resolved`,
  `connection timed out`, `network unreachable / no route (direct db.* hosts are typically
  IPv6-only unless the IPv4 add-on is enabled; also check firewalls and IP restrictions)`, `SSL
  required/failed`, `database does not exist`, `role (user) does not exist`, `too many
  connections / pooler saturated`, `connection refused`, `could not establish the connection`,
  `connection failed` or `server is not accepting connections yet`. Messages of the form `database "..."` /
  `role "..."` `does not exist` are classified first, so an identifier that merely contains a
  keyword such as `ssl` is not misreported. Message-text rules apply only to
  `psycopg.OperationalError`; the sqlstate branches (e.g. `28P01`, `3D000`, `53300`) fire only
  when psycopg supplies a sqlstate. Anything else is reported as the class name, plus the sqlstate
  when there is one. It adds `url check:` lines that are only booleans/categories: scheme, port
  present and not 6543, host kind (`pooler` or `direct (db.*.supabase.co, typically IPv6-only
  unless the IPv4 add-on is enabled)`), the `postgres.<ref>` username form on a pooler, password
  present, stray whitespace/newline/quotes, and unencoded reserved characters in the password
  (including a password that starts with digits before a `/`, `?` or `#`; where that shape is
  also a valid credential-less URL with an `@` in the database name, an ambiguous hint is shown instead). On the connect path no
  host, user, password or project ref is ever printed; this guarantee covers the connect
  diagnostics only, not other output of the runner.

## Production setup (owner, one time)

1. GitHub > Settings > Environments > New environment **`production-db`** (not `production`, which
   `deploy-prod.yml` uses). Add **required reviewers**, turn **Prevent self-review** on, and limit
   deployment branches to `main`.
2. Add the environment secret **`DATABASE_URL`**: a Supabase **Session pooler** (port 5432) or
   direct connection string. GitHub runners are IPv4-only, so the direct `db.<ref>.supabase.co`
   host may not be reachable. Never the transaction pooler (port 6543): it can split `BEGIN` and
   `COMMIT` across connections and breaks the advisory lock.
3. Record the baseline (see "Preflight and baseline"): run the workflow in `preflight` mode, review,
   then `baseline` mode. `import-baseline` is still not a workflow job; it is the offline path.
4. Do not upload database dumps or snapshots as GitHub artifacts: this repository is public.
   The runner takes **no** backup; back up the affected tables before approving a replacement seed.
