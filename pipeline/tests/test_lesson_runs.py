import json
import time
from datetime import datetime, timedelta, timezone

import pytest

from noidi_pipeline.lesson.runs import RunLocked, read_lock, script_run, pipeline_run
from noidi_pipeline.lesson.workflow import write_json_atomic

PARAMS = dict(provider="gemini", model="fake", effort="medium", force=False)


def history(root):
    return [json.loads(line) for line in (root / ".pipeline/runs.jsonl").read_text(encoding="utf-8").splitlines()]


def test_lock_and_failure(tmp_path):
    with pytest.raises(ValueError):
        with script_run(tmp_path, **PARAMS):
            with pytest.raises(RunLocked):
                with script_run(tmp_path, **PARAMS):
                    pass
            raise ValueError("unexpected")
    assert read_lock(tmp_path) is None
    entries = history(tmp_path)
    assert len(entries) == 1 and entries[0]["result"] == "failed"
    assert set(entries[0]) == set("runId kind source provider model effort force startedAt finishedAt result errors warnings inputTokens outputTokens message retryable".split())


def test_stale_and_adoption(tmp_path):
    (tmp_path / ".pipeline").mkdir()
    old = datetime.now(timezone.utc) - timedelta(seconds=61)
    lock = dict(PARAMS, runId="old", source="web", kind="script", startedAt=old.isoformat(), heartbeatAt=old.isoformat())
    write_json_atomic(tmp_path / ".pipeline/lock.json", lock)
    with script_run(tmp_path, **PARAMS):
        assert read_lock(tmp_path)["runId"] != "old"
    assert [r["result"] for r in history(tmp_path)] == ["interrupted", "failed"]
    lock["heartbeatAt"] = datetime.now(timezone.utc).isoformat()
    write_json_atomic(tmp_path / ".pipeline/lock.json", lock)
    with pytest.raises(RunLocked):
        with script_run(tmp_path, run_id="wrong", **PARAMS):
            pass
    assert len(history(tmp_path)) == 2
    with script_run(tmp_path, run_id="old", **PARAMS):
        assert read_lock(tmp_path)["source"] == "web"
    assert len(history(tmp_path)) == 3


def test_heartbeat(tmp_path):
    with script_run(tmp_path, heartbeat_s=0.05, **PARAMS):
        before = read_lock(tmp_path)["heartbeatAt"]
        deadline = time.monotonic() + 2
        while read_lock(tmp_path)["heartbeatAt"] == before and time.monotonic() < deadline:
            time.sleep(0.02)
        assert read_lock(tmp_path)["heartbeatAt"] > before


def test_empty_lock_counts_as_live_until_old(tmp_path):
    import os
    lock = tmp_path / ".pipeline/lock.json"
    lock.parent.mkdir()
    lock.write_text("", encoding="utf-8")
    with pytest.raises(RunLocked):
        with script_run(tmp_path, run_id=None, source="cli", provider="gemini", model="m", effort="low", force=False):
            pass
    old = time.time() - 120
    os.utime(lock, (old, old))
    with script_run(tmp_path, run_id=None, source="cli", provider="gemini", model="m", effort="low", force=False) as run:
        run.fail("x", False)
    assert [row["result"] for row in history(tmp_path)] == ["interrupted", "failed"]


AUDIO = dict(provider="fake", voices={"A": "en-US-AvaNeural"}, ratePct=0, turnPauseMs=400, force=False)


def test_audio_lock_and_history(tmp_path):
    with pipeline_run(tmp_path, kind="audio", fields=AUDIO) as run:
        lock = read_lock(tmp_path)
        assert lock["kind"] == "audio"
        assert all(lock[k] == v for k, v in AUDIO.items())
        with pytest.raises(RunLocked):
            with script_run(tmp_path, **PARAMS):
                pass
        run.succeed_audio(dict(durationMs=1200, wpm=140, warnings=[{}], characters=30))
    entry = history(tmp_path)[0]
    assert entry["durationMs"] == 1200 and entry["warnings"] == 1
    assert entry["kind"] == "audio" and entry["result"] == "ok"
    assert "model" not in entry and "errors" not in entry


def test_script_blocks_audio(tmp_path):
    with script_run(tmp_path, **PARAMS):
        with pytest.raises(RunLocked):
            with pipeline_run(tmp_path, kind="audio", fields=AUDIO):
                pass


def test_stale_audio(tmp_path):
    old = datetime.now(timezone.utc) - timedelta(seconds=61)
    (tmp_path / ".pipeline").mkdir()
    write_json_atomic(tmp_path / ".pipeline/lock.json", dict(AUDIO, kind="audio", runId="old",
                      source="cli", startedAt=old.isoformat(), heartbeatAt=old.isoformat()))
    with script_run(tmp_path, **PARAMS):
        pass
    entry = history(tmp_path)[0]
    assert entry["result"] == "interrupted" and entry["kind"] == "audio" and entry["retryable"]
    assert entry["durationMs"] is None
