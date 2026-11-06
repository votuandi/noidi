from copy import deepcopy
from datetime import datetime, timezone

import pytest
import typer

from noidi_pipeline.lesson.approval import approve, approval_state, gate_or_exit
from noidi_pipeline.lesson.edits import apply_edits
from noidi_pipeline.lesson.workflow import write_json_atomic
from test_lesson_checks import fixture


def test_approval_reset(tmp_path):
    _, script = fixture(tmp_path)
    script = approve(script, "Reviewer", None, datetime.now(timezone.utc))
    edits = {k: deepcopy(script[k]) for k in ("lines", "vocab", "keyPoints")}
    assert approval_state(apply_edits(script, edits)) == "approved"
    edits["lines"][0]["text"] += " Thanks."
    changed = apply_edits(script, edits)
    assert approval_state(changed) == "draft" and "approval" not in changed
    write_json_atomic(tmp_path / "b1-dialogue/script.json", changed)
    with pytest.raises(typer.Exit) as caught:
        gate_or_exit(tmp_path / "b1-dialogue")
    assert caught.value.exit_code == 3
    edits["lines"].append(edits["lines"][0])
    with pytest.raises(ValueError, match="Không được thêm"):
        apply_edits(script, edits)
