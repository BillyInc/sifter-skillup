"""Shared autouse fixture for the migrate tests: the environment must not change a result.

The runner prints counts only (no database error text, no per-entry table) when
``GITHUB_ACTIONS=true``. A test that does not mean to exercise that mode must pass the same
way on a developer machine and in CI, so the CI variables are cleared for every test and a
CI-mode test sets ``GITHUB_ACTIONS`` itself.
"""

import pytest


@pytest.fixture(autouse=True)
def clean_ci_env(monkeypatch):
    for name in ("GITHUB_ACTIONS", "CI"):
        monkeypatch.delenv(name, raising=False)
