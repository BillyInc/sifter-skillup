"""The files the API opens while it runs are the files each deploy sends to the server."""
import json
import os
import re
import subprocess
import sys
from pathlib import Path

import pytest

BACKEND = Path(__file__).resolve().parents[1]
REPO = BACKEND.parent
SCRIPT = REPO / "scripts/copy-server-data.sh"


def _files_opened_by_the_code() -> set[str]:
    found = set()
    for path in BACKEND.rglob("*.py"):
        if {".venv", "tests", "migrate", "scripts"} & set(path.relative_to(BACKEND).parts):
            continue
        # Smoke and seed checks run by hand from a checkout, not by the server.
        if path.parent == BACKEND and path.name.startswith("_"):
            continue
        found |= set(re.findall(r'"((?:data|src/data)/[^"\s]+\.json)"', path.read_text(encoding="utf-8")))
    return found


def _plain(name: str) -> str:
    return name.removesuffix(".gz")


@pytest.fixture(scope="module")
def sent(tmp_path_factory) -> Path:
    server = tmp_path_factory.mktemp("server")
    subprocess.run(["sh", str(SCRIPT), str(server)], check=True, cwd=server, stdout=subprocess.DEVNULL)
    return server


def _names(folder: Path) -> set[str]:
    return {p.relative_to(folder).as_posix() for p in folder.rglob("*") if p.is_file()}


def test_the_deploy_sends_every_file_the_code_opens(sent):
    opened = _files_opened_by_the_code()
    assert len(opened) == 6
    assert {_plain(name) for name in _names(sent)} == opened


def test_the_image_holds_the_same_files(sent):
    copied = set()
    text = (REPO / "Dockerfile").read_text(encoding="utf-8").replace("\\\n", " ")
    for line in text.splitlines():
        if line.startswith(("COPY data/", "COPY src/")):
            *sources, target = line.split()[1:]
            for source in sources:
                assert target == f"./{Path(source).parent.as_posix()}/"
                copied.add(source)
    assert copied == _names(sent)


@pytest.mark.parametrize(
    "workflow", [".github/workflows/deploy-backend.yml", ".github/workflows/deploy-prod.yml", ".woodpecker/deploy-dev.yml"]
)
def test_the_files_are_added_before_the_backend_is_sent(workflow):
    text = (REPO / workflow).read_text(encoding="utf-8")
    assert 0 < text.index("sh scripts/copy-server-data.sh backend") < text.index("rsync -a")


def test_a_missing_source_file_stops_the_copy(tmp_path):
    (tmp_path / "scripts").mkdir()
    script = tmp_path / "scripts" / SCRIPT.name
    script.write_bytes(SCRIPT.read_bytes())
    result = subprocess.run(["sh", str(script), str(tmp_path / "out")], capture_output=True, text=True)
    assert result.returncode == 1
    assert "missing data file" in result.stderr


def test_the_social_sciences_data_loads_from_the_server_folder_alone(sent, tmp_path):
    """Only backend modules and the sent files: nothing from the checkout beside them."""
    server = tmp_path / "app"
    server.mkdir()
    for name in ("data", "src"):
        (server / name).symlink_to(sent / name)
    for path in BACKEND.glob("*.py"):
        (server / path.name).write_bytes(path.read_bytes())
    code = (
        "import json, d078_guided_areas as a, d078_guided_content as c, data_files as f\n"
        "assert f.BACKEND_DIR.name == 'app'\n"
        "print(json.dumps([len(a.d078_guided_area_data()['areas']),"
        " len(c.d078_guided_content()['domainItems']), bool(c._d078_role_tools_by_owner()),"
        " len(f.read_json(f.data_file('src/data/d078MethodAwareUiData.json'))['nodes_by_id'])]))"
    )
    env = {**os.environ, "PYTHONPATH": ""}
    done = subprocess.run([sys.executable, "-c", code], cwd=server, env=env, check=True, capture_output=True, text=True)
    areas, items, tools, nodes = json.loads(done.stdout.splitlines()[-1])
    assert areas == 7
    assert items and tools and nodes


@pytest.mark.parametrize("workflow", ["deploy-frontend.yml", "deploy-prod.yml"])
@pytest.mark.parametrize("name", ["EXPO_PUBLIC_LEGAL_OPERATOR_NAME", "EXPO_PUBLIC_LEGAL_OPERATOR_ADDRESS"])
def test_the_web_build_receives_the_company_details(workflow, name):
    text = (REPO / ".github/workflows" / workflow).read_text(encoding="utf-8")
    assert f"{name}: ${{{{ vars.{name} }}}}" in text
