# scripts/ci

## post_merge_guard.py

A fast, dependency-free guard (Python 3 standard library and `git`; about a
second to run) against merges that silently drop or mangle work that already
landed (see CLAUDE.md, "Never let a merge silently drop work that already
landed"). It runs as the `Post-merge guard` job in `.github/workflows/ci.yml`
and fails on any of:

- **A. Flattened source.** A tracked `.ts`, `.tsx`, `.toml` or `.py` file over 2 KB
  with 3 or fewer real line breaks, or with 20 or more literal `\n` sequences
  that outnumber real line breaks four to one (the `LearningInterestScreen.tsx`
  incident).
- **B. Trailing newline.** Any tracked `.toml` file, or a JSON manifest
  (`*manifest*.json` outside `data/`, and every `.json` in `scripts/ci/`), that
  does not end with a newline. Generated JSON under `data/` is not checked.
- **C. Survival markers.** Each entry in `survival-markers.json`
  (`{file, contains | regex, minCount, why}`) must still match at least
  `minCount` (default 1) times. Add a marker whenever you land a fix a bulk
  merge could plausibly discard; verify it passes on `main` first, and never
  add a marker that fails today. `regex` uses Python `re` with `MULTILINE`.

Run locally: `python3 scripts/ci/post_merge_guard.py` (exit 0 clean, 1 findings).
Tests: `python3 -m unittest scripts/ci/test_post_merge_guard.py`.
The job does not depend on, and is not blocked by, the other CI jobs.
