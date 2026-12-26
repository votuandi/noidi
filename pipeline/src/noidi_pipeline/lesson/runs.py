"""Khóa dùng chung với web, heartbeat và lịch sử lượt sinh."""

import json
import os
import threading
from contextlib import contextmanager
from datetime import datetime, timezone
from uuid import uuid4
from typing import Literal

from .workflow import write_json_atomic

LOCKED = "Bài đang chạy một lượt khác; chờ xong rồi thử lại."
INTERRUPTED = "Lượt chạy bị gián đoạn (tiến trình dừng giữa chừng)."


class RunLocked(Exception):
    pass


def utcnow():
    return datetime.now(timezone.utc)


def iso(now):
    return now.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")


def read_lock(lesson_dir):
    try:
        data = json.loads((lesson_dir / ".pipeline/lock.json").read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else {}
    except FileNotFoundError:
        return None
    except (ValueError, UnicodeError):
        # File vừa tạo bằng O_EXCL có thể còn rỗng: tuổi của file thay cho heartbeat.
        try:
            mtime = (lesson_dir / ".pipeline/lock.json").stat().st_mtime
        except FileNotFoundError:
            return None
        return {"heartbeatAt": datetime.fromtimestamp(mtime, timezone.utc).isoformat().replace("+00:00", "Z")}


def lock_is_stale(lock, now):
    try:
        stamp = datetime.fromisoformat(lock["heartbeatAt"].replace("Z", "+00:00"))
        return (now - stamp).total_seconds() >= 60
    except (KeyError, TypeError, ValueError, AttributeError):
        return True


def active_lock(lesson_dir, now=None):
    lock = read_lock(lesson_dir)
    return lock if lock is not None and not lock_is_stale(lock, now or utcnow()) else None


def ensure_unlocked(lesson_dir):
    if active_lock(lesson_dir) is not None:
        raise RunLocked(LOCKED)


def append_run(lesson_dir, entry):
    folder = lesson_dir / ".pipeline"
    folder.mkdir(parents=True, exist_ok=True)
    with (folder / "runs.jsonl").open("a", encoding="utf-8", newline="\n") as stream:
        stream.write(json.dumps(entry, ensure_ascii=False) + "\n")


def entry_from_lock(lock, now, result, message, retryable):
    if lock.get("kind") == "tests":
        return dict(runId=lock.get("runId", "unknown"), kind="tests", source=lock.get("source", "cli"),
                    provider=lock.get("provider", ""), model=lock.get("model", ""), effort=lock.get("effort", "medium"),
                    part=lock.get("part"), overwriteManual=lock.get("overwriteManual", False),
                    startedAt=lock.get("startedAt", iso(now)), finishedAt=iso(now), result=result,
                    errors=None, warnings=None, firstPass=None, inputTokens=None, outputTokens=None,
                    message=message, retryable=retryable)
    if lock.get("kind") == "annotate":
        return {"runId": lock.get("runId", "unknown"), "kind": "annotate", "source": lock.get("source", "cli"),
                "provider": lock.get("provider", ""), "model": lock.get("model", ""),
                "effort": lock.get("effort", "medium"), "overwriteManual": lock.get("overwriteManual", False),
                "startedAt": lock.get("startedAt", iso(now)), "finishedAt": iso(now), "result": result,
                "review": None, "inputTokens": None, "outputTokens": None, "message": message, "retryable": retryable}
    if lock.get("kind") == "import":
        return {"runId": lock.get("runId", "unknown"), "kind": "import", "source": lock.get("source", "cli"),
                "provider": lock.get("provider", ""), "hasScript": lock.get("hasScript", False),
                "force": lock.get("force", False), "startedAt": lock.get("startedAt", iso(now)),
                "finishedAt": iso(now), "result": result, "durationMs": None, "wpm": None, "warnings": None,
                "lowConfidenceCount": None, "message": message, "retryable": retryable}
    if lock.get("kind", "script") == "audio":
        return {"runId": lock.get("runId", "unknown"), "kind": "audio", "source": lock.get("source", "cli"),
                "provider": lock.get("provider", ""), "voices": lock.get("voices", {}),
                "ratePct": lock.get("ratePct", 0), "turnPauseMs": lock.get("turnPauseMs", 400),
                "force": lock.get("force", False), "startedAt": lock.get("startedAt", iso(now)), "finishedAt": iso(now),
                "result": result, "durationMs": None, "wpm": None, "warnings": None, "characters": None,
                "message": message, "retryable": retryable}
    return {"runId": lock.get("runId", "unknown"), "kind": "script", "source": lock.get("source", "cli"),
            "provider": lock.get("provider", ""), "model": lock.get("model", ""),
            "effort": lock.get("effort", "medium"), "force": lock.get("force", False),
            "startedAt": lock.get("startedAt", iso(now)), "finishedAt": iso(now),
            "result": result, "errors": None, "warnings": None, "inputTokens": None,
            "outputTokens": None, "message": message, "retryable": retryable}


class RunRecorder:
    def __init__(self, lock, now):
        self.lock, self.now, self.entry = lock, now, None

    def succeed(self, report, usage):
        self.entry = entry_from_lock(self.lock, self.now(), "ok", None, False)
        self.entry.update(errors=len(report.errors), warnings=len(report.warnings),
                          inputTokens=usage.get("input_tokens"), outputTokens=usage.get("output_tokens"))

    def fail(self, message, retryable):
        self.entry = entry_from_lock(self.lock, self.now(), "failed", message, retryable)

    def succeed_annotate(self, review: int, usage: dict):
        self.entry = entry_from_lock(self.lock, self.now(), "ok", None, False)
        self.entry.update(review=review, inputTokens=usage.get("input_tokens"), outputTokens=usage.get("output_tokens"))

    def succeed_tests(self, errors: int, warnings: int, first_pass: bool | None, usage: dict):
        self.entry = entry_from_lock(self.lock, self.now(), "ok", None, False)
        self.entry.update(errors=errors, warnings=warnings, firstPass=first_pass,
                          inputTokens=usage.get("input_tokens"), outputTokens=usage.get("output_tokens"))

    def succeed_audio(self, transcript: dict):
        self.entry = entry_from_lock(self.lock, self.now(), "ok", None, False)
        self.entry.update(durationMs=transcript["durationMs"], wpm=transcript["wpm"],
                          warnings=len(transcript["warnings"]), characters=transcript["characters"])

    def succeed_import(self, transcript: dict):
        self.entry = entry_from_lock(self.lock, self.now(), "ok", None, False)
        self.entry.update(durationMs=transcript["durationMs"], wpm=transcript["wpm"],
                          warnings=len(transcript["warnings"]),
                          lowConfidenceCount=transcript.get("lowConfidenceCount", 0))


@contextmanager
def pipeline_run(lesson_dir, *, kind: Literal["script", "audio", "import", "annotate", "tests"], fields: dict, run_id=None, source="cli",
                 now=utcnow, heartbeat_s=10.0):
    folder = lesson_dir / ".pipeline"
    folder.mkdir(parents=True, exist_ok=True)
    path = folder / "lock.json"
    lock = read_lock(lesson_dir)
    if run_id:
        if lock is None or lock.get("runId") != run_id or lock.get("kind", "script") != kind or lock_is_stale(lock, now()):
            raise RunLocked("Không tìm thấy khóa của lượt chạy này.")
    else:
        if lock is not None:
            if not lock_is_stale(lock, now()):
                raise RunLocked(LOCKED)
            append_run(lesson_dir, entry_from_lock(lock, now(), "interrupted", INTERRUPTED, True))
            path.unlink(missing_ok=True)
        lock = dict(fields, runId=str(uuid4()), kind=kind, source=source, startedAt=iso(now()), heartbeatAt=iso(now()))
        try:
            fd = os.open(path, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
        except FileExistsError:
            raise RunLocked(LOCKED) from None
        with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as stream:
            json.dump(lock, stream, ensure_ascii=False)
    recorder = RunRecorder(lock, now)
    stop = threading.Event()

    def beat():
        while not stop.wait(heartbeat_s):
            try:
                current = read_lock(lesson_dir)
                if current is None or current.get("runId") != lock["runId"]:
                    return
                lock["heartbeatAt"] = iso(now())
                write_json_atomic(path, lock)
            except OSError:
                pass

    thread = threading.Thread(target=beat, daemon=True)
    thread.start()
    try:
        yield recorder
    finally:
        stop.set()
        thread.join()
        if recorder.entry is None:
            recorder.fail("Lượt chạy dừng do lỗi không mong đợi.", True)
        try:
            append_run(lesson_dir, recorder.entry)
        finally:
            current = read_lock(lesson_dir)
            if current is not None and current.get("runId") == lock["runId"]:
                path.unlink(missing_ok=True)


@contextmanager
def script_run(lesson_dir, *, run_id=None, source="cli", provider, model, effort, force,
               now=utcnow, heartbeat_s=10.0):
    with pipeline_run(lesson_dir, kind="script", fields=dict(provider=provider, model=model, effort=effort, force=force),
                      run_id=run_id, source=source, now=now, heartbeat_s=heartbeat_s) as run:
        yield run
