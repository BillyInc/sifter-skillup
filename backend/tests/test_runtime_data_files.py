"""The data files the API reads while it runs, in either form and either place."""
import gzip
import json
import os
import re
import subprocess
import sys
from pathlib import Path

import pytest

import data_files
import d078_guided_areas as areas
import d078_guided_content as content
from services import report_gen

BACKEND = Path(__file__).resolve().parents[1]
REPO = BACKEND.parent


def _pack(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    with gzip.open(path.with_name(path.name + ".gz"), "wt", encoding="utf-8") as out:
        json.dump(value, out)


@pytest.fixture
def roots(monkeypatch, tmp_path):
    monkeypatch.setattr(data_files, "ROOTS", (tmp_path / "repo", tmp_path / "server"))
    return data_files.ROOTS


@pytest.mark.parametrize("place", [0, 1])
def test_a_packed_file_is_read_from_either_place(roots, place):
    _pack(roots[place] / "data/x.json", {"from": place})
    path = data_files.data_file("data/x.json")
    assert data_files.data_file_exists(path)
    assert data_files.read_json(path) == {"from": place}


def test_the_plain_file_is_used_when_both_are_there(roots):
    _pack(roots[0] / "x.json", {"form": "packed"})
    (roots[0] / "x.json").write_text('{"form": "plain"}')
    assert data_files.read_json(data_files.data_file("x.json")) == {"form": "plain"}


def test_a_missing_file_is_still_an_error(roots):
    path = data_files.data_file("x.json")
    assert not data_files.data_file_exists(path)
    with pytest.raises(FileNotFoundError):
        data_files.read_json(path)


def test_every_social_sciences_file_is_read_when_only_the_packed_one_is_there(monkeypatch, roots):
    for relative in (areas.CATALOG_FILE, areas.GRAPH_FILE):
        packed = roots[1] / f"{relative}.gz"
        packed.parent.mkdir(parents=True, exist_ok=True)
        packed.symlink_to(REPO / f"{relative}.gz")
    data = areas.d078_guided_area_data.__wrapped__()
    assert len(data["roleAreas"]) == 19

    for name in ("MASTER_PATH", "ROLE_GRAPH_PATH", "ROLE_TOOL_PATH"):
        path = roots[1] / getattr(content, name).name
        _pack(path, {"routes": [], "file": name})
        assert content._read(path)["file"] == name
    tools = roots[1] / "tools.json"
    tools.with_name("tools.json.gz").symlink_to(content.ROLE_TOOL_PATH.with_name(content.ROLE_TOOL_PATH.name + ".gz"))
    monkeypatch.setattr(content, "ROLE_TOOL_PATH", tools)
    assert content._d078_role_tools_by_owner.__wrapped__()

    _pack(roots[1] / "src/data/d078MethodAwareUiData.json", {"nodes_by_id": {"a": {"label": "A"}}})
    assert report_gen._d078_nodes.__wrapped__() == {"a": {"label": "A"}}
    assert report_gen._d078_route_data.__wrapped__()["nodes_by_id"] == {"a": {"label": "A"}}


def test_run_time_files_are_opened_through_the_shared_reader():
    names = {"career-mapping", "d078MethodAwareUiData"}
    for path in BACKEND.rglob("*.py"):
        parts = path.relative_to(BACKEND).parts
        if {".venv", "tests", "migrate", "scripts"} & set(parts):
            continue
        for line in path.read_text(encoding="utf-8").splitlines():
            if any(name in line for name in names) and re.search(r"Path\(__file__\)|\bROOT\b|open\(", line):
                raise AssertionError(f"{path.name}: {line.strip()}")


def test_the_social_sciences_modules_also_load_from_the_repository_root():
    code = "import backend.d078_guided_content, backend.d078_guided_areas"
    subprocess.run([sys.executable, "-c", code], cwd=REPO, check=True, env={**os.environ, "PYTHONPATH": ""})
