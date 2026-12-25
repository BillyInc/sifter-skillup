"""``python -m migrate plan|lint|verify-manifest|checksums|baseline`` never touch a database.

``status``, ``preflight``, ``apply``, ``import-baseline`` and ``baseline-record`` do, through
``executor.connect_from_env`` (URL only from the environment). ``preflight`` and ``status``
are read-only (``BEGIN READ ONLY``); ``apply`` and ``import-baseline`` are dry runs unless
``--apply`` is passed; ``baseline-record`` writes ledger rows only (never migration SQL) and
only for entries a fresh preflight proves ``present``.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import sys
from pathlib import Path
from typing import Any, Callable, Sequence

from . import apply as apply_mod
from . import executor as ex_mod
from . import lint as lint_mod
from . import manifest as mf
from . import plan as plan_mod
from . import preflight as pf_mod
from .ledger import (
    BaselineError,
    InMemoryLedger,
    baseline_rows,
    build_baseline,
    load_applied_json,
)

# Typed by the operator in the workflow's `confirm_baseline` input; checked here as well as in
# the workflow shell, so the CLI cannot be driven without it.
BASELINE_CONFIRM_PHRASE = "BASELINE LEDGER ONLY"
_ENTRY_ID = re.compile(r"[A-Za-z0-9_][A-Za-z0-9_.-]*\Z")
_FREE_TEXT = re.compile(r"[^\x00-\x1f\x7f]{1,200}\Z")


def _load(args: argparse.Namespace) -> tuple[mf.Manifest, Path]:
    manifest_path = Path(args.manifest)
    root = Path(args.root) if args.root else manifest_path.resolve().parent.parent
    return mf.load_manifest(manifest_path), root


def cmd_verify_manifest(args: argparse.Namespace) -> int:
    manifest, root = _load(args)
    issues = mf.validate(manifest, root)
    errors = [i for i in issues if i.severity == "error"]
    for issue in issues:
        print(issue)
    ordered = len(manifest.entries)
    unordered = len(manifest.unordered)
    print(
        f"manifest: {ordered} ordered entries, {unordered} unordered, {len(errors)} errors"
    )
    return 1 if errors else 0


def cmd_lint(args: argparse.Namespace) -> int:
    manifest, root = _load(args)
    files = lint_mod.discover(root, manifest)
    cache: lint_mod.ReportCache = {}
    limit = args.max_mib * 1024 * 1024
    report = lint_mod.build_report(files, root, max_bytes=limit, cache=cache)
    print(lint_mod.format_table(report))
    findings = lint_mod.collect_findings(manifest, root, max_bytes=limit, cache=cache)
    if args.json:
        report["findings"] = [f.__dict__ | {"failing": f.failing} for f in findings]
        Path(args.json).write_text(lint_mod.to_json(report), encoding="utf-8")
        print(f"wrote {args.json}", file=sys.stderr)
    failing = [f for f in findings if f.failing]
    print()
    for finding in findings:
        print(finding)
    print(
        f"lint: {len(failing)} error(s), "
        f"{sum(1 for f in findings if f.waived_reason)} waived, "
        f"{sum(1 for f in findings if f.severity == 'warning')} warning(s)"
    )
    return 1 if failing else 0


def cmd_plan(args: argparse.Namespace) -> int:
    manifest, root = _load(args)
    errors = [i for i in mf.validate(manifest, root) if i.severity == "error"]
    if errors:
        for issue in errors:
            print(issue, file=sys.stderr)
        print(
            f"plan refused: the manifest has {len(errors)} error(s); "
            "fix them (see 'verify-manifest') first",
            file=sys.stderr,
        )
        return 1
    try:
        ledger = (
            load_applied_json(Path(args.applied)) if args.applied else InMemoryLedger()
        )
    except (OSError, ValueError, KeyError, TypeError) as exc:
        print(f"cannot read --applied file '{args.applied}': {exc}", file=sys.stderr)
        return 1
    try:
        plan = plan_mod.build_plan(
            manifest,
            ledger,
            plan_mod.default_checksummer(root),
            checksum_pending=True,  # the plan-sha needs every pending file's checksum
            allow_rebuild=args.allow_rebuild,
            rebuild_approval=args.rebuild_approval,
        )
    except FileNotFoundError as exc:
        print(f"plan failed: {exc}", file=sys.stderr)
        return 1
    if args.json:
        print(json.dumps(plan_mod.plan_to_dict(plan), indent=2))
    else:
        print(plan_mod.format_plan(plan))
    return 2 if plan.has_drift else 0


def _require_present_if_structured(
    preflight_file: Path, entry_ids: Sequence[str]
) -> bytes:
    """Read the preflight file ONCE; return its bytes (the ones that get hashed).

    A ``migrate-preflight/1`` file only baselines entries whose verdict is ``present``.
    Older free-form preflight JSON is still accepted (it carries no verdicts to check).
    Undecodable, non-JSON or structurally malformed input raises ``BaselineError``.
    """
    try:
        raw = preflight_file.read_bytes()
        # bytes, not .decode("utf-8"): json detects UTF-8/16/32, so legacy free-form
        # evidence saved as UTF-16 still validates, as it did before structured reports.
        document = json.loads(raw)
    except (OSError, ValueError) as exc:  # UnicodeDecodeError is a ValueError
        raise BaselineError(f"cannot read preflight result {preflight_file}: {exc}")
    if not (isinstance(document, dict) and document.get("format") == pf_mod.FORMAT):
        return raw
    entries = document.get("entries")
    if not isinstance(entries, list) or not all(
        isinstance(e, dict) and isinstance(e.get("id"), str) for e in entries
    ):
        raise BaselineError(
            f"malformed {pf_mod.FORMAT} preflight: 'entries' must be a list of "
            "objects that each have a string 'id'"
        )
    verdicts = {e["id"]: e.get("verdict") for e in entries}
    bad = [
        f"{i} ({verdicts.get(i, 'not in the preflight')})"
        for i in dict.fromkeys(entry_ids)
        if verdicts.get(i) != pf_mod.PRESENT
    ]
    if bad:
        raise BaselineError(
            "the preflight does not prove these entries present: " + ", ".join(bad)
        )
    return raw


def _require_checksums_match(raw: bytes, rows: Sequence[dict[str, Any]]) -> None:
    """A structured preflight records each entry's file checksum: it must equal the row's."""
    document = json.loads(raw)
    if not (isinstance(document, dict) and document.get("format") == pf_mod.FORMAT):
        return
    reviewed = {e["id"]: e.get("checksum") for e in document["entries"]}
    missing = [r["id"] for r in rows if reviewed.get(r["id"]) is None]
    if missing:
        raise BaselineError(
            "the preflight has no file checksum for: " + ", ".join(missing) + " "
            "(a report written before checksums were recorded, or an entry it did not "
            "cover): re-run preflight and review the new report"
        )
    stale = [r["id"] for r in rows if reviewed.get(r["id"]) != r["checksum"]]
    if stale:
        raise BaselineError(
            "the migration file(s) differ from the ones the preflight was run on "
            "(checksum mismatch): " + ", ".join(stale)
        )


def cmd_baseline(args: argparse.Namespace) -> int:
    manifest, root = _load(args)
    out = Path(args.out)
    if out.exists():
        print(f"refusing to overwrite {out}", file=sys.stderr)
        return 1
    try:
        raw = _require_present_if_structured(Path(args.preflight), args.entries)
        rows = build_baseline(
            manifest,
            root,
            args.entries,
            Path(args.preflight),
            args.operator,
            reason=args.reason,
            preflight_bytes=raw,  # hash the bytes that were validated
        )
        _require_checksums_match(raw, rows)
    except BaselineError as exc:
        print(f"baseline refused: {exc}", file=sys.stderr)
        return 1
    out.write_text(json.dumps({"applied": rows}, indent=2), encoding="utf-8")
    print(f"wrote {len(rows)} baseline row(s) to {out}")
    return 0


Connect = Callable[[], ex_mod.Executor]


def _print_outcomes(result: apply_mod.ApplyResult) -> None:
    for outcome in result.outcomes:
        detail = outcome.detail
        if _in_ci() and outcome.status == "failed":  # a public log: no database error text
            detail = "database error detail is not printed in CI"
        extra = f"  - {detail}" if detail else ""
        print(f"{outcome.status:<14} {outcome.id}{extra}")
    for message in result.messages:
        print(message, file=sys.stderr)


def _connect_failure_text(exc: Exception) -> str:
    # a public log in CI: the exception carries up to 200 characters of server error
    if _in_ci():
        return "cannot connect: the connection failed (detail is not printed in CI)"
    text = str(exc)
    return text if text.startswith("cannot connect:") else f"cannot connect: {text}"


def _db_failure_text(label: str, exc: Exception) -> str:
    """``<label>: <error>``; in CI only that a database error stopped the run."""
    if _in_ci():
        return (
            f"{label}: a database error stopped the run (detail is not printed in CI)"
        )
    return f"{label}: {exc}"


def cmd_status(args: argparse.Namespace, connect: Connect) -> int:
    manifest, root = _load(args)
    try:
        executor = connect()
    except ex_mod.ExecutorError as exc:
        print(_connect_failure_text(exc), file=sys.stderr)
        return 1
    try:
        plan, info = apply_mod.run_status(manifest, root, executor, args.schema)
    except ex_mod.ExecutorError as exc:
        print(_db_failure_text("status failed", exc), file=sys.stderr)
        return 1
    finally:
        executor.close()
    print(
        f"ledger: {'present' if info['ledger_exists'] else 'MISSING'}, "
        f"{info['ledger_rows']} row(s)"
    )
    print(plan_mod.format_plan(plan))
    return 2 if plan.has_drift else 0


def _stopped_early_text(result: apply_mod.ApplyResult) -> str:
    text = f"DRY RUN STOPPED EARLY at {result.stopped_at}: it needs approval"
    if result.approve_with:
        text += f", together with {', '.join(result.approve_with)}"
    text += ". "
    if result.not_listed == 1:
        text += "1 later pending entry is NOT listed above. "
    elif result.not_listed:
        text += f"{result.not_listed} later pending entries are NOT listed above. "
    ids = " ".join([result.stopped_at or "", *result.approve_with])
    return text + (
        "The plan-sha below covers only the would_run entries above. To go further, do a "
        f'new dry run with "{ids}" added to the approvals (approve_ids / --approve), '
        "read the whole list, and confirm the new plan-sha with the same approvals."
    )


def cmd_apply(args: argparse.Namespace, connect: Connect) -> int:
    manifest, root = _load(args)
    if args.apply and not (args.plan_sha and args.plan_sha.strip()):
        print(
            "apply refused: --apply needs --plan-sha, the 'plan-sha:' printed by a dry run "
            "of this same plan (review the dry run first)",
            file=sys.stderr,
        )
        return 1
    try:
        executor = connect()
    except ex_mod.ExecutorError as exc:
        print(_connect_failure_text(exc), file=sys.stderr)
        return 1
    try:
        result = apply_mod.run_apply(
            manifest,
            root,
            executor,
            apply=args.apply,
            approve=args.approve or (),
            approval_ref=args.approval_ref,
            empty_database=args.empty_database,
            schema=args.schema,
            expected_plan_sha=args.plan_sha if args.apply else None,
            allow_unknown_ledger_ids=args.allow_unknown_ledger_ids,
            lock_timeout_ms=args.lock_timeout_ms,
            statement_timeout_ms=args.statement_timeout_ms,
        )
    except (ex_mod.ExecutorError, apply_mod.RefusedError) as exc:
        # a RefusedError is about the SQL text (repo-public); an ExecutorError carries up to
        # 200 characters of a server error, which a public CI log must not show
        if _in_ci() and isinstance(exc, ex_mod.ExecutorError):
            print(_db_failure_text("apply failed", exc), file=sys.stderr)
        else:
            print(f"apply failed: {exc}", file=sys.stderr)
        return 1
    finally:
        executor.close()
    mode = "APPLY" if args.apply else "DRY RUN (nothing executed; pass --apply to run)"
    print(f"mode: {mode}")
    _print_outcomes(result)
    if result.stopped_at and not args.apply:
        print(_stopped_early_text(result))
    if result.plan_sha:
        print(f"plan-sha: {result.plan_sha}")
    applied = sum(1 for o in result.outcomes if o.status == "applied")
    print(
        f"summary: {applied} applied, {len(result.outcomes)} considered, exit {result.exit_code}"
    )
    return result.exit_code


# Written by `baseline --reason` (ledger.build_baseline): "<operator> (rebuild baseline reason: <text>)".
REBUILD_REASON_RE = re.compile(r"^\S.* \(rebuild baseline reason: \S[^()]*\)$")


def cmd_import_baseline(args: argparse.Namespace, connect: Connect) -> int:
    manifest, root = _load(args)
    try:
        ledger_file = load_applied_json(Path(args.file))
    except (OSError, ValueError, KeyError, TypeError) as exc:
        print(f"cannot read {args.file}: {exc}", file=sys.stderr)
        return 1
    rows = ledger_file.baselines()
    if not rows:
        print("no baseline rows in file", file=sys.stderr)
        return 1
    ids = {entry.id for entry in manifest.entries} | {
        item.path for item in manifest.unordered
    }
    unknown = sorted(set(rows) - ids)
    if unknown:
        print(
            f"unknown entries in baseline file: {', '.join(unknown)}", file=sys.stderr
        )
        return 1
    # The file is hand-editable: re-verify every row against the manifest as it is now.
    by_id = {entry.id: entry for entry in manifest.entries}
    for item in manifest.unordered:
        by_id.setdefault(
            item.path, mf.Entry(id=item.path, kind="schema", path=item.path)
        )
    applied_by = ledger_file.applied()
    for entry_id, meta in rows.items():
        entry = by_id[entry_id]
        if entry.kind == "rebuild" and not re.search(
            REBUILD_REASON_RE, str(meta.get("operator", ""))
        ):
            print(
                f"baseline import refused: '{entry_id}' is a rebuild entry; it can be "
                "recorded as already present only from a `baseline --reason` row "
                "(operator text must carry 'rebuild baseline reason: <reason>'). "
                "It is never run by the runner.",
                file=sys.stderr,
            )
            return 1
        try:
            current = mf.entry_checksum(entry, root)
        except FileNotFoundError as exc:
            print(f"baseline import refused: {exc}", file=sys.stderr)
            return 1
        if applied_by.get(entry_id) != current:
            print(
                f"baseline import refused: checksum for '{entry_id}' in the file does not "
                "match the manifest's files now (edited file or stale baseline)",
                file=sys.stderr,
            )
            return 1
        sha = str(meta.get("preflight_sha256", ""))
        if (
            not re.fullmatch(r"[0-9a-f]{64}", sha)
            or not str(meta.get("operator", "")).strip()
        ):
            print(
                f"baseline import refused: '{entry_id}' lacks an operator or a "
                "64-hex preflight_sha256",
                file=sys.stderr,
            )
            return 1
    if not args.apply:
        print(f"DRY RUN: would record {len(rows)} baseline row(s): {', '.join(rows)}")
        return 0
    try:
        executor = connect()
    except ex_mod.ExecutorError as exc:
        print(_connect_failure_text(exc), file=sys.stderr)
        return 1
    try:
        _write_baseline_rows(
            executor,
            args.schema,
            [
                {
                    "id": entry_id,
                    "checksum": applied_by[entry_id],
                    "operator": meta.get("operator", ""),
                    "preflight_sha256": meta.get("preflight_sha256", ""),
                }
                for entry_id, meta in rows.items()
            ],
            "baseline import",
        )
    except _WriteFailed as exc:
        print(str(exc), file=sys.stderr)
        return 1
    except ex_mod.ExecutorError as exc:
        print(_db_failure_text("baseline import failed", exc), file=sys.stderr)
        return 1
    finally:
        executor.close()
    print(f"recorded {len(rows)} baseline row(s)")
    return 0


class _WriteFailed(Exception):
    """A ledger write was refused or rolled back (the message is safe to print)."""


def _write_baseline_rows(
    executor: ex_mod.Executor,
    schema: str,
    rows: Sequence[dict],
    label: str,
    *,
    lock_held: bool = False,
) -> None:
    """Record baseline rows (and nothing else) in one transaction.

    The ledger table is created by the runner's own ``bootstrap_ledger`` if it is missing;
    no migration SQL runs and ``--empty-database`` is not involved. An id already in the
    ledger rolls the whole write back.
    """
    from .sqlledger import SqlLedger

    if not lock_held and not executor.try_advisory_lock(ex_mod.ADVISORY_LOCK_KEY):
        raise _WriteFailed("another migration run holds the advisory lock")
    ledger = SqlLedger(executor, schema)
    if not ledger.exists():
        apply_mod.bootstrap_ledger(executor, schema)
    existing = ledger.applied()
    executor.begin()
    try:
        for row in rows:
            if row["id"] in existing:
                raise ValueError(f"{row['id']} is already in the ledger")
            ledger.record_baseline(
                row["id"],
                row["checksum"],
                operator=row["operator"],
                preflight_sha256=row["preflight_sha256"],
                approval_ref=row.get("approval_ref"),
            )
        executor.commit()
    except Exception as exc:  # noqa: BLE001
        executor.rollback()
        if _in_ci():  # a public log: no entry id, no database error text
            raise _WriteFailed(
                f"{label} rolled back; nothing was recorded (detail is not printed in CI)"
            ) from None
        raise _WriteFailed(f"{label} rolled back: {exc}") from None
    if not lock_held:  # the caller that took the lock releases it
        executor.advisory_unlock(ex_mod.ADVISORY_LOCK_KEY)


def cmd_preflight(args: argparse.Namespace, connect: Connect) -> int:
    manifest, root = _load(args)
    out = Path(args.out) if args.out else None
    if out is not None and out.exists():
        print(f"refusing to overwrite {out}", file=sys.stderr)
        return 1
    try:
        executor = connect()
    except ex_mod.ExecutorError as exc:
        print(_connect_failure_text(exc), file=sys.stderr)
        return 1
    try:
        report = pf_mod.run_preflight(manifest, root, executor, args.schema)
    except ex_mod.ExecutorError as exc:
        print(_db_failure_text("preflight failed", exc), file=sys.stderr)
        return 1
    finally:
        executor.close()
    if out is not None:
        # bytes, not text: no newline translation, so the file hashes to the printed SHA
        out.write_bytes(report.text.encode("utf-8"))
        print(f"wrote {out}", file=sys.stderr)
    if args.summary_only or _in_ci():  # CI logs are public: never the per-entry table
        counts = report.document["verdict_counts"]
        print(", ".join(f"{k}: {counts[k]}" for k in pf_mod.VERDICTS))
        print(f"present = {pf_mod.ADVISORY}. {pf_mod.REVIEW_REMINDER}")
    else:
        print(pf_mod.format_table(report))
    print(f"preflight-sha: {report.sha256}")
    return 0


def _in_ci() -> bool:
    """GitHub Actions logs are public: refusal detail names entries and their database state."""
    return os.environ.get("GITHUB_ACTIONS", "").lower() == "true"


def parse_baseline_ids(raw: str, *, allow_duplicates: bool = True) -> list[str]:
    """Comma-separated explicit entry ids. No ``all``, no wildcard, no empty items.

    A repeated id is dropped silently unless ``allow_duplicates`` is false (then it is refused).
    """
    if not raw or not raw.strip():
        raise BaselineError("baseline_ids is required: name each entry explicitly")
    items = [part.strip() for part in raw.split(",")]
    for item in items:
        if not item:
            raise BaselineError("baseline_ids has an empty item")
        if item.lower() in ("all", "*") or any(c in item for c in "*?[]%"):
            raise BaselineError("no 'all' and no wildcard: name each entry explicitly")
        if not _ENTRY_ID.match(item):
            raise BaselineError(
                "baseline_ids may hold only letters, digits, _ . - (comma separated)"
            )
    if not allow_duplicates and len(set(items)) != len(items):
        raise BaselineError("a repeated id is not accepted: list each id once")
    return list(dict.fromkeys(items))


def cmd_baseline_record(args: argparse.Namespace, connect: Connect) -> int:
    manifest, root = _load(args)
    try:
        if args.confirm != BASELINE_CONFIRM_PHRASE:
            raise BaselineError(
                f"confirm_baseline must equal the fixed phrase '{BASELINE_CONFIRM_PHRASE}'"
            )
        ids = parse_baseline_ids(args.ids)
        operator = (args.operator or "").strip()
        approval_ref = (args.approval_ref or "").strip()
        if not _FREE_TEXT.match(operator):
            raise BaselineError(
                "operator is required (one line, at most 200 characters)"
            )
        if not _FREE_TEXT.match(approval_ref):
            raise BaselineError(
                "approval_ref is required (one line, at most 200 characters)"
            )
        if not re.fullmatch(r"[0-9a-f]{64}", args.preflight_sha or ""):
            raise BaselineError("preflight_sha must be 64 lowercase hex characters")
        acked = (
            parse_baseline_ids(args.ack_unverified, allow_duplicates=False)
            if args.ack_unverified
            else []
        )
        if not set(acked) <= set(ids):
            raise BaselineError("ack_unverified may only name ids listed in ids")
    except BaselineError as exc:
        print(f"baseline refused: {exc}", file=sys.stderr)
        return 1
    errors = [i for i in mf.validate(manifest, root) if i.severity == "error"]
    if errors:
        print(
            f"baseline refused: the manifest has {len(errors)} error(s)",
            file=sys.stderr,
        )
        return 1
    try:
        executor = connect()
    except ex_mod.ExecutorError as exc:
        print(_connect_failure_text(exc), file=sys.stderr)
        return 1
    locked = False
    try:
        # Lock first, so nothing can change what the preflight sees between the check and the
        # write (TOCTOU). The lock is held across the preflight and the ledger write.
        if not executor.try_advisory_lock(ex_mod.ADVISORY_LOCK_KEY):
            print(
                "baseline refused: another migration run holds the advisory lock",
                file=sys.stderr,
            )
            return 1
        locked = True
        # The evidence is re-derived now, in a read-only transaction that ends before any write.
        report = pf_mod.run_preflight(manifest, root, executor, args.schema)
        if report.sha256 != args.preflight_sha:
            print(
                "baseline refused: the preflight run now does not hash to the preflight_sha "
                "given (the database or the checkout changed since it was reviewed); "
                "run preflight again, review it and use its new sha",
                file=sys.stderr,
            )
            return 1
        verdicts, reasons = report.verdicts(), report.reasons()
        refused = [
            f"{i}: {verdicts.get(i, 'not covered by the preflight')}"
            + (f" ({reasons[i]})" if i in reasons else "")
            for i in ids
            if verdicts.get(i) != pf_mod.PRESENT
        ]
        if refused:
            if _in_ci():
                # a public log: counts only. Per-entry verdicts would publish which migrations
                # the production database has; run the preflight locally for the detail.
                print(
                    f"baseline refused: {len(refused)} of {len(ids)} requested id(s) are not "
                    "proven 'present' by the preflight; nothing was recorded. Per-entry "
                    "detail is not printed in CI: run the preflight locally.",
                    file=sys.stderr,
                )
            else:
                print(
                    "baseline refused: only entries the preflight proves 'present' can be "
                    "baselined; nothing was recorded.\n  " + "\n  ".join(refused),
                    file=sys.stderr,
                )
            return 1
        # an entry the parser never read (group, oversize, unreadable) has no data-statement
        # count, so it needs the acknowledgement exactly like one that has data statements
        needs_ack = sorted(
            i
            for i, e in ((e["id"], e) for e in report.document["entries"])
            if i in ids
            and (
                int(e.get("unverified_data_statements", 0)) > 0
                or e.get("unparsed", True)
            )
        )
        if needs_ack != sorted(acked):
            detail = (
                f"{len(needs_ack)} entr{'y' if len(needs_ack) == 1 else 'ies'}"
                if _in_ci()
                else (", ".join(needs_ack) or "(none needed)")
            )
            print(
                "baseline refused: some entries contain statements the catalog cannot verify "
                "(data, DO, GRANT, or any DDL form the parser does not fully model) or could "
                "not be parsed (group of parts, oversize or unreadable file); each must "
                "be acknowledged explicitly with --ack-unverified listing exactly them: "
                + detail
                + "; nothing was recorded.",
                file=sys.stderr,
            )
            return 1
        kinds = {e.id: e.kind for e in manifest.entries}
        reviewed = {e["id"]: e.get("checksum") for e in report.document["entries"]}
        rows: list[dict] = []
        for entry_id in ids:
            reason = (
                f"preflight verdict present; approval {approval_ref}"
                if kinds.get(entry_id) == "rebuild"
                else None
            )
            (row,) = baseline_rows(
                manifest, root, [entry_id], args.preflight_sha, operator, reason=reason
            )
            # The reviewed sha covers each entry's file checksum (report "checksum"): refuse
            # if the checksum about to be written is not the one that was reviewed.
            if row["checksum"] != reviewed.get(entry_id):
                raise BaselineError(
                    f"'{entry_id}': the migration file no longer matches the reviewed "
                    "preflight (checksum differs); run preflight again and review it"
                )
            rows.append({**row, "approval_ref": approval_ref})
        _write_baseline_rows(executor, args.schema, rows, "baseline", lock_held=True)
    except BaselineError as exc:
        if _in_ci():  # the message can echo an operator-supplied entry id
            print(
                "baseline refused: the request was rejected; nothing was recorded "
                "(detail is not printed in CI)",
                file=sys.stderr,
            )
        else:
            print(f"baseline refused: {exc}", file=sys.stderr)
        return 1
    except _WriteFailed as exc:
        print(str(exc), file=sys.stderr)
        return 1
    except ex_mod.ExecutorError as exc:
        if _in_ci():  # a public log: database error text can name objects and roles
            print(
                "baseline failed: a database error stopped the run; nothing was "
                "recorded (detail is not printed in CI)",
                file=sys.stderr,
            )
        else:
            print(f"baseline failed: {exc}", file=sys.stderr)
        return 1
    finally:
        if locked:
            try:
                executor.advisory_unlock(ex_mod.ADVISORY_LOCK_KEY)
            except ex_mod.ExecutorError:
                pass  # closing the session releases it
        executor.close()
    if _in_ci():  # a public log: the count only, never which migrations were recorded
        print(f"recorded {len(rows)} baseline row(s)")
    else:
        print(f"recorded {len(rows)} baseline row(s): {', '.join(ids)}")
    print(f"note: {pf_mod.REVIEW_REMINDER}")
    return 0


def cmd_checksums(args: argparse.Namespace) -> int:
    manifest, root = _load(args)
    result = {entry.id: mf.entry_checksum(entry, root) for entry in manifest.entries}
    if args.json:
        print(
            json.dumps(
                {"applied": [{"id": k, "checksum": v} for k, v in result.items()]},
                indent=2,
            )
        )
    else:
        for entry_id, digest in result.items():
            print(f"{digest}  {entry_id}")
    return 0


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="python -m migrate", description=__doc__)
    parser.add_argument(
        "--manifest", default=str(mf.DEFAULT_MANIFEST), help="path to manifest.toml"
    )
    parser.add_argument(
        "--root",
        help="directory holding the SQL files (default: parent of the manifest dir)",
    )
    sub = parser.add_subparsers(dest="command", required=True)

    verify = sub.add_parser(
        "verify-manifest", help="validate the manifest against the files on disk"
    )
    verify.set_defaults(func=cmd_verify_manifest)

    lint = sub.add_parser("lint", help="static analysis of every migration/seed file")
    lint.add_argument(
        "--json", metavar="FILE", help="also write the machine-readable report to FILE"
    )
    lint.add_argument(
        "--max-mib", type=int, default=lint_mod.MAX_ANALYSE_BYTES // (1024 * 1024)
    )
    lint.set_defaults(func=cmd_lint)

    plan = sub.add_parser("plan", help="show what would run (never touches a database)")
    plan.add_argument(
        "--applied",
        metavar="FILE",
        help="JSON of already-applied ids+checksums (ledger stand-in)",
    )
    plan.add_argument(
        "--checksums",
        action="store_true",
        help="also hash entries that are not applied yet",
    )
    plan.add_argument("--json", action="store_true", help="machine-readable output")
    plan.add_argument(
        "--dry-run",
        action="store_true",
        help="accepted for CI clarity: plan never connects to a database or runs SQL",
    )
    plan.add_argument(
        "--allow-rebuild",
        action="store_true",
        help="show rebuild entries as authorised (needs --rebuild-approval; still never automatic)",
    )
    plan.add_argument(
        "--rebuild-approval",
        metavar="REF",
        help="who/what approved the rebuild (recorded, not verified)",
    )
    plan.set_defaults(func=cmd_plan)

    baseline = sub.add_parser(
        "baseline",
        help="write ledger baseline rows for entries the operator names (never inferred)",
    )
    baseline.add_argument(
        "--preflight",
        required=True,
        metavar="FILE",
        help="saved read-only preflight JSON",
    )
    baseline.add_argument("--entries", nargs="+", required=True, metavar="ID")
    baseline.add_argument("--operator", required=True)
    baseline.add_argument(
        "--reason",
        help="required for a rebuild entry such as migration_career_v2: why the database "
        "is known to already have it (recorded; the entry never becomes runnable)",
    )
    baseline.add_argument(
        "--out", required=True, metavar="FILE", help="applied.json to write"
    )
    baseline.set_defaults(func=cmd_baseline)

    db_note = (
        f"reads the database URL from ${ex_mod.URL_ENV} only (never a CLI argument)"
    )
    status = sub.add_parser("status", help=f"read-only ledger + plan; {db_note}")
    status.add_argument("--schema", default="skillup_dev")
    status.set_defaults(func=cmd_status, db=True)

    apply = sub.add_parser(
        "apply", help=f"run pending entries; dry run unless --apply; {db_note}"
    )
    apply.add_argument(
        "--apply", action="store_true", help="actually execute (default: dry run)"
    )
    apply.add_argument(
        "--approve", nargs="+", metavar="ID", help="approve these destructive entries"
    )
    apply.add_argument(
        "--approval-ref",
        metavar="REF",
        help="who approved, and where (required with --approve)",
    )
    apply.add_argument(
        "--empty-database",
        action="store_true",
        help="the database is known to be empty: allow an empty ledger to start from zero",
    )
    apply.add_argument(
        "--plan-sha",
        metavar="SHA",
        help="the plan-sha printed by a dry run with the same --approve ids; required with "
        "--apply and must still match, so a run cannot be approved blind or after the plan "
        "or the approvals changed",
    )
    apply.add_argument(
        "--allow-unknown-ledger-ids",
        action="store_true",
        help="do not refuse when the ledger holds ids the manifest does not know "
        "(normally a renamed entry, which would run twice)",
    )
    apply.add_argument(
        "--lock-timeout-ms",
        type=int,
        default=apply_mod.DEFAULT_LOCK_TIMEOUT_MS,
        help="SET LOCAL lock_timeout per entry (default %(default)s; 0 = wait forever)",
    )
    apply.add_argument(
        "--statement-timeout-ms",
        type=int,
        default=apply_mod.DEFAULT_STATEMENT_TIMEOUT_MS,
        help="SET LOCAL statement_timeout per entry (default %(default)s; 0 = none)",
    )
    apply.add_argument("--schema", default="skillup_dev")
    apply.set_defaults(func=cmd_apply, db=True)

    imp = sub.add_parser(
        "import-baseline",
        help="record baseline rows from a 'baseline' command file into the ledger (--apply to write)",
    )
    imp.add_argument("file", metavar="FILE")
    imp.add_argument("--apply", action="store_true")
    imp.add_argument("--schema", default="skillup_dev")
    imp.set_defaults(func=cmd_import_baseline, db=True)

    pre = sub.add_parser(
        "preflight",
        help=f"read-only: do each entry's effects already exist? {db_note}",
    )
    pre.add_argument("--schema", default="skillup_dev")
    pre.add_argument(
        "--out",
        metavar="FILE",
        help="write the canonical JSON report here (no secrets)",
    )
    pre.add_argument(
        "--summary-only",
        action="store_true",
        help="print verdict counts and the sha only, no per-entry table (public CI logs)",
    )
    pre.set_defaults(func=cmd_preflight, db=True)

    rec = sub.add_parser(
        "baseline-record",
        help="re-run the preflight and record ledger baseline rows (only) for entries it "
        f"proves present; {db_note}",
    )
    rec.add_argument(
        "--ids", required=True, help="comma-separated entry ids (no wildcard)"
    )
    rec.add_argument("--operator", required=True)
    rec.add_argument("--approval-ref", required=True)
    rec.add_argument("--preflight-sha", required=True)
    rec.add_argument("--confirm", required=True)
    rec.add_argument(
        "--ack-unverified",
        default="",
        help="comma-separated ids acknowledged as containing data statements the catalog "
        "cannot verify; must list exactly the requested ids that have any. The "
        "workflow never passes this, so such entries are not baselinable there",
    )
    rec.add_argument("--schema", default="skillup_dev")
    rec.set_defaults(func=cmd_baseline_record, db=True)

    checksums = sub.add_parser(
        "checksums", help="print the checksum of every manifest entry"
    )
    checksums.add_argument(
        "--json", action="store_true", help="emit a file usable with 'plan --applied'"
    )
    checksums.set_defaults(func=cmd_checksums)
    return parser


def main(argv: Sequence[str] | None = None, connect: Connect | None = None) -> int:
    args = build_parser().parse_args(argv)
    try:
        if getattr(args, "db", False):
            return args.func(args, connect or ex_mod.connect_from_env)
        return args.func(args)
    except mf.ManifestError as exc:
        print(f"manifest error: {exc}", file=sys.stderr)
        return 1
