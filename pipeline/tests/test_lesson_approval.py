from copy import deepcopy
from datetime import datetime, timezone
import json
from pathlib import Path

import pytest
import typer
from typer.testing import CliRunner

from test_lesson_checks import fixture
from noidi_pipeline.lesson.approval import approve, approval_state, content_hash, gate_or_exit
from noidi_pipeline.lesson.workflow import write_json_atomic


def test_hash_fixture_matches_web():
    script = json.loads((Path(__file__).parent / "fixtures" / "approval" / "approved-script.json").read_text(encoding="utf-8"))
    assert content_hash(script) == script["approval"]["sha256"]
    assert approval_state(script) == "approved"


def test_hash(tmp_path):
    _, script = fixture(tmp_path)
    changed = deepcopy(script)
    changed["status"] = "approved"
    changed["approval"] = {"other": "ignored"}
    assert content_hash(script) == content_hash(changed)
    changed["lines"][0]["text"] += "x"
    assert content_hash(script) != content_hash(changed)
    approved = approve(script, "Reviewer", None, datetime.now(timezone.utc))
    assert script["status"] == "draft"
    assert approval_state(approved) == "approved"
    approved["lines"][0]["text"] += "x"
    assert approval_state(approved) == "modified"


@pytest.mark.parametrize("case", ["missing", "json", "schema", "draft", "modified", "manual", "approved"])
def test_gate(tmp_path, case):
    _, script = fixture(tmp_path)
    app = typer.Typer()

    @app.command()
    def next_step():
        gate_or_exit(tmp_path)

    if case in ("modified", "approved"):
        script = approve(script, "Reviewer", None, datetime.now(timezone.utc))
    if case == "modified": script["lines"][0]["text"] += "x"
    if case == "manual": script["status"] = "approved"
    if case == "schema": del script["lines"]
    if case != "missing": write_json_atomic(tmp_path / "script.json", script)
    if case == "json": (tmp_path / "script.json").write_text("{broken", encoding="utf-8")
    result = CliRunner().invoke(app, [])
    assert result.exit_code == (0 if case == "approved" else 3)
    if case != "approved": assert result.stderr
    if case in ("modified", "manual"): assert "đã sửa sau khi duyệt" in result.stderr
