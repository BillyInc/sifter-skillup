"""Temporary profiler wrapper for the local D078 graph integration run."""
from __future__ import annotations

import importlib.util
import time
from pathlib import Path

SCRIPT = Path("data/career-mapping/_audit/integrate_d078_task_family_role_context_2026_10_29.py")
spec = importlib.util.spec_from_file_location("d078_integration", SCRIPT)
if spec is None or spec.loader is None:
    raise RuntimeError(f"Could not load {SCRIPT}")
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)
module.D078_PROFILE_ROUTE_PLANS = True

timed_names = (
    "install_candidate_route_nodes",
    "reconcile_stata_tool_scope",
    "reconcile_r_tool_scope",
    "reconcile_other_reviewed_tool_scopes",
    "apply_method_area_task_family_reconciliations",
    "reconcile_area_task_preparation_context",
    "reconcile_route_relationship_evidence",
    "reconcile_student_display_contracts",
    "apply_area_task_item_link_addenda",
    "reconcile_role_task_item_links",
    "reconcile_area_sequence",
    "annotate_role_sequence_contract",
    "reconcile_role_prerequisites",
    "reconcile_d078_alternative_contracts",
    "build_selection_progression_contract",
)

def instrument(name: str) -> None:
    original = getattr(module, name)

    def measured(*args, **kwargs):
        started = time.perf_counter()
        print(f"[D078 profile] START {name}", flush=True)
        try:
            return original(*args, **kwargs)
        finally:
            print(f"[D078 profile] END {name} {time.perf_counter() - started:.1f}s", flush=True)

    setattr(module, name, measured)

for name in timed_names:
    instrument(name)

module.main()
