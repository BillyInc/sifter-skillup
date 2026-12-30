"""Tests for post_merge_guard.py. Run: python3 -m unittest scripts/ci/test_post_merge_guard.py

Each case builds a throwaway git repository, so nothing here touches the real tree.
"""
import io
import json
import os
import shutil
import subprocess
import sys
import tempfile
import unittest
from contextlib import redirect_stdout

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import post_merge_guard as guard  # noqa: E402

REAL_ROOT = os.path.dirname(os.path.dirname(HERE))
REAL_MARKERS = os.path.join(HERE, "survival-markers.json")
GOOD_TS = "export const a = 1;\n" * 200
MARKER = {"file": "src/a.ts", "contains": "export const a", "minCount": 2, "why": "test"}


class TempRepo:
    def __init__(self, files, markers=None):
        self.root = tempfile.mkdtemp(prefix="pmg-test-")
        subprocess.run(["git", "init", "-q", self.root], check=True)
        for rel, content in files.items():
            self.write(rel, content)
        self.markers = os.path.join(self.root, "markers.json")
        with open(self.markers, "w") as fh:
            json.dump(markers if markers is not None else [MARKER], fh)
        subprocess.run(["git", "-C", self.root, "add", "-A"], check=True)

    def write(self, rel, content):
        path = os.path.join(self.root, rel)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "w", newline="") as fh:
            fh.write(content)

    def run(self):
        buf = io.StringIO()
        with redirect_stdout(buf):
            code = guard.main(["--root", self.root, "--markers", self.markers])
        return code, buf.getvalue()

    def cleanup(self):
        shutil.rmtree(self.root, ignore_errors=True)


class GuardTests(unittest.TestCase):
    def repo(self, files, markers=None):
        r = TempRepo(files, markers)
        self.addCleanup(r.cleanup)
        return r

    def test_clean_repo_passes(self):
        code, out = self.repo({"src/a.ts": GOOD_TS, "m.toml": "a = 1\n"}).run()
        self.assertEqual(code, 0, out)

    def test_flattened_file_with_literal_newlines_fails(self):
        flat = GOOD_TS.replace("\n", "\\n")
        code, out = self.repo({"src/a.ts": flat}, markers=[]).run()
        # empty registry is itself an error, so assert on the flatten finding
        self.assertEqual(code, 1)
        self.assertIn("looks flattened", out)

    def test_mutation_flatten_a_good_file(self):
        r = self.repo({"src/a.ts": GOOD_TS})
        self.assertEqual(r.run()[0], 0)
        r.write("src/a.ts", GOOD_TS.replace("\n", "\\n") + "\n")
        code, out = r.run()
        self.assertEqual(code, 1)
        self.assertIn("src/a.ts", out)
        self.assertIn("A. flattened source files: FAIL", out)

    def test_few_newlines_large_file_fails_even_without_literals(self):
        code, out = self.repo({"b.py": "x = 1; " * 600}).run()
        self.assertEqual(code, 1)
        self.assertIn("b.py", out)

    def test_small_or_normal_files_are_not_flagged(self):
        code, out = self.repo({
            "src/a.ts": GOOD_TS,
            "tiny.py": "print('a\\nb')",
            "doc.py": "S = '\\n'\n" + "x = 1\n" * 100,
        }).run()
        self.assertEqual(code, 0, out)

    def test_other_extensions_ignored_by_flatten_check(self):
        code, out = self.repo({"src/a.ts": GOOD_TS, "notes.md": "x" * 5000}).run()
        self.assertEqual(code, 0, out)

    def test_toml_without_trailing_newline_fails(self):
        code, out = self.repo({"src/a.ts": GOOD_TS, "manifest.toml": "a = 1"}).run()
        self.assertEqual(code, 1)
        self.assertIn("manifest.toml: no trailing newline", out)

    def test_json_manifest_without_trailing_newline_fails_but_data_json_is_exempt(self):
        r = self.repo({"src/a.ts": GOOD_TS, "x/seed.manifest.json": "{}", "data/y/manifest.json": "{}"})
        code, out = r.run()
        self.assertEqual(code, 1)
        self.assertIn("x/seed.manifest.json", out)
        self.assertNotIn("data/y/manifest.json", out)

    def test_missing_marker_text_fails(self):
        r = self.repo({"src/a.ts": GOOD_TS})
        self.assertEqual(r.run()[0], 0)
        r.write("src/a.ts", "export const b = 1;\n" * 200)  # marker removed
        code, out = r.run()
        self.assertEqual(code, 1)
        self.assertIn("must survive: test", out)

    def test_min_count_is_enforced(self):
        r = self.repo({"src/a.ts": "export const a = 1;\n" * 100}, [dict(MARKER, minCount=101)])
        code, out = r.run()
        self.assertEqual(code, 1)
        self.assertIn("100 of 101", out)

    def test_deleted_file_fails_marker(self):
        r = self.repo({"src/a.ts": GOOD_TS})
        os.remove(os.path.join(r.root, "src/a.ts"))
        code, out = r.run()
        self.assertEqual(code, 1)
        self.assertIn("is missing", out)

    def test_regex_marker(self):
        m = {"file": ".gitignore", "regex": "^e2e\\*\\.json$", "why": "ignore"}
        r = self.repo({"src/a.ts": GOOD_TS, ".gitignore": "e2e*.json\n"}, [m])
        self.assertEqual(r.run()[0], 0)
        r.write(".gitignore", "node_modules\n")
        self.assertEqual(r.run()[0], 1)

    def test_malformed_registry_entries_fail(self):
        for bad in ([{"file": "src/a.ts", "why": "no matcher"}],
                    [{"file": "src/a.ts", "contains": "a", "regex": "a", "why": "both"}],
                    [{"file": "src/a.ts", "contains": "a"}],
                    {"not": "a list"}):
            code, out = self.repo({"src/a.ts": GOOD_TS}, bad).run()
            self.assertEqual(code, 1, bad)


class RealRepoTests(unittest.TestCase):
    def test_registry_is_well_formed(self):
        with open(REAL_MARKERS, encoding="utf-8") as fh:
            markers = json.load(fh)
        self.assertGreaterEqual(len(markers), 8)
        for m in markers:
            self.assertTrue(m.get("why"), m)
            self.assertEqual(("contains" in m) + ("regex" in m), 1, m)


if __name__ == "__main__":
    unittest.main()
